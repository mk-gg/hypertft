"""PostgreSQL read/write operations used by the collector."""

from __future__ import annotations

import logging

from psycopg.types.json import Json
from psycopg_pool import ConnectionPool

from shared.constants import is_ranked
from shared.patch_map import resolve_tft_patch
from shared.slim import extract_slim_participants

logger = logging.getLogger(__name__)
_SEEN_VERSIONS: set[str] = set()

def _resolve_patch(match_data: dict) -> str:
    """Extract the game version from a raw match and map it to a TFT patch.

    New-engine (Unreal) matches carry a placeholder game_version
    ('TFT Unreal Version ?.?.?.?') with no real number in it, so fall back
    to the match's own tft_set_number, which Riot populates natively and
    reliably regardless of engine. This loses minor-patch granularity for
    those matches (bucketed as e.g. "18.0") until Riot ships real versioning.
    """
    info = match_data.get("info", {})
    game_version = info.get("game_version", "") or match_data.get("game_version", "")
    patch = resolve_tft_patch(game_version)
    if game_version not in _SEEN_VERSIONS:
        _SEEN_VERSIONS.add(game_version)
        logger.warning("New distinct game_version seen: %r", game_version)
    if patch == "unknown":
        set_number = info.get("tft_set_number")
        if set_number:
            return f"{set_number}.0"

    return patch


class CollectorStorage:
    """Handles all PostgreSQL operations for the collector.

    - Check which match IDs were already processed (to skip re-downloading).
    - Write slim match extracts plus the permanent dedup ledger.
    - Write/update patch and run metadata.

    Raw match payloads are not stored: the slim extract (see shared/slim.py)
    is written at ingest and the ~20 KB raw JSON is discarded, keeping storage
    and egress flat as the dataset grows.
    """

    def __init__(self, pool: ConnectionPool) -> None:
        self._pool = pool
        # Highest tft_set_number written this run — lets the collector notice
        # a set CDragon's live data doesn't cover yet.
        self.max_set_seen: int = 0

    # ── Matches ──────────────────────────────────────────────────────────────

    async def get_existing_match_ids(self) -> set[str]:
        """Return the set of all match IDs already processed.

        Kept ``async`` to preserve the collector's call site. The query itself
        is a blocking round-trip, which is acceptable for a batch job; the
        primary key index makes it an index-only scan.
        """
        with self._pool.connection() as conn:
            rows = conn.execute(
                "SELECT match_id FROM processed_matches"
            ).fetchall()
        return {row[0] for row in rows}

    def write_matches_batch(self, matches: dict[str, dict], region: str) -> int:
        """Slim and insert many matches in a single transaction.

        Each match lands in two tables atomically: its slim extract in
        ``match_slim`` and its id in the permanent ``processed_matches``
        dedup ledger. Already-processed matches are skipped via
        ``ON CONFLICT DO NOTHING``.

        Returns:
            The number of new matches recorded.
        """
        if not matches:
            return 0

        # Only Ranked games — the Riot endpoint can't filter by queue, so drop
        # Normal / Hyper Roll / Double Up matches here before they ever land.
        slim_params: list[tuple] = []
        for match_id, match_data in matches.items():
            if not is_ranked(match_data):
                continue
            participants = extract_slim_participants(match_data)
            if not participants:
                continue
            set_number = match_data.get("info", {}).get("tft_set_number")
            set_number = int(set_number) if set_number else None
            if set_number:
                self.max_set_seen = max(self.max_set_seen, set_number)
            slim_params.append(
                (match_id, region, _resolve_patch(match_data), set_number,
                 Json(participants))
            )
        if not slim_params:
            return 0

        ledger_params = [(m, r, p) for m, r, p, _, _ in slim_params]
        with self._pool.connection() as conn:
            cur = conn.cursor()
            cur.executemany(
                """
                INSERT INTO match_slim
                    (match_id, region, tft_patch, set_number, participants)
                VALUES (%s, %s, %s, %s, %s)
                ON CONFLICT (match_id) DO NOTHING
                """,
                slim_params,
            )
            written = cur.rowcount if cur.rowcount and cur.rowcount > 0 else 0
            cur.executemany(
                """
                INSERT INTO processed_matches (match_id, region, tft_patch)
                VALUES (%s, %s, %s)
                ON CONFLICT (match_id) DO NOTHING
                """,
                ledger_params,
            )
            return written

    # ── Metadata ───────────────────────────────────────────────────────────────

    def upsert_meta(self, key: str, value: dict) -> None:
        """Insert or overwrite a metadata record stored as JSONB."""
        with self._pool.connection() as conn:
            conn.execute(
                """
                INSERT INTO meta (meta_key, value)
                VALUES (%s, %s)
                ON CONFLICT (meta_key) DO UPDATE SET value = EXCLUDED.value
                """,
                (key, Json(value)),
            )

    def upsert_patch_data(self, patch_data) -> None:
        """Store the full patch roster under the ``patch_data`` metadata key.

        Unlike DynamoDB, JSONB has no practical item-size limit, so units,
        traits, and items are stored together in a single record rather than
        split across four rows.
        """
        dump = patch_data.model_dump(by_alias=True)
        units = list(dump.get("units", []))
        extras = list(dump.get("extra_units", []))
        # Re-apply units the aggregator has already seen on real boards, so a
        # collector refresh doesn't drop them from the roster again.
        seen_ids = set((self.read_meta("board_units") or {}).get("ids", []))
        units += [u for u in extras if u.get("id") in seen_ids]
        extras = [u for u in extras if u.get("id") not in seen_ids]
        self.upsert_meta(
            "patch_data",
            {
                "set_number": dump.get("set", 0),
                "patch":      dump.get("patch", "unknown"),
                "units":      units,
                "extra_units": extras,
                "traits":     dump.get("traits", []),
                "items":      dump.get("items", []),
            },
        )
        logger.info("Patch data stored (set %s, patch %s).",
                    dump.get("set", 0), dump.get("patch", "unknown"))

    def read_meta(self, key: str) -> dict | None:
        """Read a metadata record by key, or ``None`` if it does not exist."""
        with self._pool.connection() as conn:
            row = conn.execute(
                "SELECT value FROM meta WHERE meta_key = %s", (key,)
            ).fetchone()
        return row[0] if row else None
