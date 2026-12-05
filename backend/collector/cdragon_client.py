"""Fetches current patch / unit / trait / item data from Community Dragon.

No rate limiting needed — CDragon is a public CDN.
"""

from __future__ import annotations

import logging
import re
from typing import Any

import aiohttp

from shared.models import ItemModel, PatchData, TraitModel, UnitModel

logger = logging.getLogger(__name__)

CDRAGON_URL = "https://raw.communitydragon.org/latest/cdragon/tft/en_us.json"
# PBE usually carries a new set weeks before launch — the fallback when live
# matches are on a set the `latest` data doesn't have yet.
CDRAGON_PBE_URL = "https://raw.communitydragon.org/pbe/cdragon/tft/en_us.json"


def _strip_prefix(raw: str) -> str:
    """'TFT17_Akali' → 'Akali'."""
    return re.sub(r"^TFT\w+_", "", raw, flags=re.IGNORECASE)


class CDragonClient:
    """Fetches and parses TFT patch data from Community Dragon."""

    def __init__(self, session: aiohttp.ClientSession) -> None:
        self._session = session

    async def fetch_patch_data(
        self, url: str = CDRAGON_URL, want_set: int | None = None
    ) -> PatchData | None:
        """Pull the full CDragon blob and return a PatchData model.

        Args:
            url: CDragon data URL (``latest`` by default, or the PBE one).
            want_set: Parse this set instead of the newest one. Returns None
                if the blob doesn't contain it.

        Returns None if the request fails.
        """
        logger.info("Fetching CDragon patch data from %s …", url)

        try:
            async with self._session.get(
                url,
                timeout=aiohttp.ClientTimeout(total=60),
            ) as resp:
                if resp.status != 200:
                    logger.error("CDragon returned HTTP %d", resp.status)
                    return None
                raw: dict[str, Any] = await resp.json(content_type=None)
        except (aiohttp.ClientError, TimeoutError) as exc:
            logger.error("CDragon fetch failed: %s", exc)
            return None

        return self._parse(raw, want_set)

    # ── Parsing ────────────────────────────────────────────────────────────

    def _parse(self, raw: dict[str, Any], want_set: int | None = None) -> PatchData | None:
        sets = raw.get("sets", {})
        if want_set is not None:
            if str(want_set) not in sets:
                logger.warning("CDragon data has no set %d.", want_set)
                return None
            latest_key = str(want_set)
        else:
            latest_key = max(
                sets.keys(),
                key=lambda k: int(k) if str(k).isdigit() else 0,
            )
        current_set = sets[latest_key]

        patch = (
            raw.get("gameVariants", [{}])[0].get("patchLine", "unknown")
        )

        units, extra_units = self._parse_units(current_set.get("champions", []))
        traits = self._parse_traits(current_set.get("traits", []))
        items  = self._parse_items(raw.get("items", []))

        logger.info(
            "Parsed set %s (patch %s): %d units, %d traits, %d items",
            latest_key, patch, len(units), len(traits), len(items),
        )

        return PatchData.model_validate(
            {
                "set":    int(latest_key),
                "patch":  patch,
                "units":  [u.model_dump() for u in units],
                "extra_units": [u.model_dump() for u in extra_units],
                "traits": [t.model_dump() for t in traits],
                "items":  [i.model_dump() for i in items],
            }
        )

    @staticmethod
    def _is_playable_unit(api_name: str, champion: dict) -> bool:
        """Return True if a CDragon champion entry is a draftable unit.

        The rule is "has at least one trait". Across Sets 16-18 every real
        champion has traits, while every prop CDragon also lists (anvils,
        tomes, chests, trackers, PvE monsters, training dummies) has none.

        Cost is deliberately NOT checked: new sets add new cost tiers (Set 19
        has 7-cost units), and any cost window would silently drop them.

        Traitless units that still reach boards (summons like Bia & Bayin) are
        kept in ``PatchData.extra_units`` and promoted into the roster by the
        aggregator once they are actually seen in matches.
        """
        if not api_name:
            return False
        return any(t for t in (champion.get("traits") or []))

    @staticmethod
    def _to_unit(c: dict) -> UnitModel:
        api_name = c.get("apiName") or ""
        return UnitModel(
            id=api_name,
            name=c.get("name") or _strip_prefix(api_name),
            cost=c.get("cost") or 0,
            traits=[t for t in (c.get("traits") or []) if t],
            icon=c.get("squareIcon") or "",
        )

    @staticmethod
    def _parse_units(champions: list[dict]) -> tuple[list[UnitModel], list[UnitModel]]:
        """Split a set's champions into (playable roster, traitless extras)."""
        units: list[UnitModel] = []
        extras: list[UnitModel] = []
        for c in champions:
            api_name = c.get("apiName") or ""
            if not api_name or not c.get("name"):
                continue
            target = units if CDragonClient._is_playable_unit(api_name, c) else extras
            target.append(CDragonClient._to_unit(c))
        return units, extras

    @staticmethod
    def _parse_traits(traits: list[dict]) -> list[TraitModel]:
        return [
            TraitModel(
                id=t.get("apiName") or "",
                name=t.get("name") or _strip_prefix(t.get("apiName") or ""),
                icon=t.get("icon") or "",  # None → ""
            )
            for t in traits
        ]

    @staticmethod
    def _is_equippable(item: dict) -> bool:
        """Return True if a CDragon entry is a real, unit-equippable item.

        CDragon ships ~3600 entries: augments, consumables, eggs, tactician
        gear, champion tokens, trait effects, market offerings, and internal
        placeholders. Only the real, unit-equippable items are kept.

        Denylist-primary by design. We accept anything that looks like an item
        — apiName contains ``_item_``, is a trait ``SquadItem`` / ``AnomalyItem``,
        or carries an equippable flag / composition / component id — UNLESS its
        apiName matches a known non-equippable keyword. Erring toward inclusion
        matters: the current set reuses legacy-named items from older sets
        (e.g. Ornn artifacts ``TFT4_Item_Ornn*``, Shimmerscale ``TFT7_Item_*``,
        old radiants ``TFT5_Item_*Radiant``), and those must still resolve to an
        icon. Harmless old-set bloat is the acceptable cost of full coverage.
        """
        api_name: str = (item.get("apiName") or "").lower()
        name: str     = (item.get("name") or "").strip()

        if not api_name or not name or not item.get("icon"):
            return False

        # Drop known non-equippable categories by keyword. Notes:
        #   - NOT "ornn": Ornn-named entries are real artifacts reused in the
        #     current set; their anvils/grants are excluded by "anvil"/"grant".
        #   - NOT "tactician": TFT_Item_Tacticians{Ring,Scepter} are real items;
        #     the Tactician's Crown/Cape/Shield are "_assist_" and excluded.
        skip = (
            "augment", "consumable", "elixir", "placeholder",
            "template", "debug", "_test", "tutorial", "blessing", "egg",
            "event", "anvil", "grant", "marketoffering", "_assist_",
        )
        if any(s in api_name for s in skip):
            return False

        # Equippable signals.
        if item.get("inDefaultItemList") or item.get("composition"):
            return True
        try:
            item_id = item.get("id")
            if item_id is not None and 1 <= int(item_id) <= 9:
                return True
        except (TypeError, ValueError):
            pass

        # Any standard / artifact / radiant / emblem / legacy item.
        if "_item_" in api_name:
            return True

        # Trait items (e.g. Anima Squad) and the Anomaly carry no "_item_".
        if "squaditem" in api_name or "anomalyitem" in api_name:
            return True

        return False

    @staticmethod
    def _parse_items(items: list[dict]) -> list[ItemModel]:
        """Filter CDragon's ~3600 entries down to unit-equippable items.

        Includes the current set's artifacts, radiants, mechanic items, and any
        legacy-named items the set reuses. Errs toward inclusion (see
        _is_equippable).
        """
        parsed = []
        for i in items:
            if not CDragonClient._is_equippable(i):
                continue
            api_name = i.get("apiName") or ""
            parsed.append(
                ItemModel(
                    id=api_name,
                    name=i.get("name") or _strip_prefix(api_name),
                    icon=i.get("icon") or "",
                )
            )
        return parsed
