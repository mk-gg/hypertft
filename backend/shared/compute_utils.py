"""Small pure helpers shared by the pipeline and the slim extraction layer."""

from __future__ import annotations

import logging
import re
from collections.abc import Iterable, Mapping
from typing import Any

logger = logging.getLogger(__name__)

# Legacy engine ids: 'TFT17_Akali', 'TFT_Krug'. The normalisation of these is
# frozen — stored comp keys for Set 17 and earlier depend on it.
_UNIT_PREFIX_RE = re.compile(r"^TFT\w+_", re.IGNORECASE)

_LEGACY_SET_RE = re.compile(r"^TFT(\d+)_", re.IGNORECASE)
_DA_DIGIT_RE = re.compile(r"(\d+)")

# CDragon icon paths carry a clean per-set folder name for every unit, whatever
# the apiName looks like: '.../characters/tft18_kogmaw/...' -> 'kogmaw'.
_ICON_KEY_RE = re.compile(r"characters/tft\d+_([a-z0-9]+)/", re.IGNORECASE)

# Fallback for engine ids missing from the registry: drop the engine prefix
# ('DA_'), an optional set segment ('18_'), then take the leading name.
#   'DA_18_Akali_AD' -> 'akali', 'DA_KogMaw18_AD' -> 'kogmaw'
_ENGINE_ID_RE = re.compile(r"^[A-Za-z]+_(?:\d+_)?([A-Za-z]+)")

# raw apiName -> normalised key, filled from the CDragon roster at startup.
_UNIT_KEYS: dict[str, str] = {}
_UNKNOWN_SEEN: set[str] = set()


def unit_key_from_icon(icon: str) -> str | None:
    """Extract the clean unit key from a CDragon icon path, if present."""
    m = _ICON_KEY_RE.search(icon or "")
    return m.group(1).lower() if m else None


def register_units(units: Iterable[Mapping[str, Any] | Any]) -> int:
    """Teach :func:`norm_unit` the roster's apiName -> key mapping.

    Accepts dicts or models with ``id`` and ``icon``. Only non-legacy ids are
    registered, so pre-Set-18 keys stay byte-identical to what's stored.

    Returns:
        The number of ids registered.
    """
    added = 0
    for u in units:
        get = u.get if isinstance(u, Mapping) else lambda k, _u=u: getattr(_u, k, "")
        api_name = get("id") or ""
        if not api_name or api_name[:3].upper() == "TFT":
            continue
        key = unit_key_from_icon(get("icon") or "")
        if key:
            _UNIT_KEYS[api_name] = key
            added += 1
    return added


def unit_set_number(raw: str) -> int | None:
    """Extract the set number from a character id.

    Only used for slim rows written before ``match_slim.set_number`` existed;
    new rows carry the match's own ``tft_set_number``.

    Legacy ids (pre-Set 18): 'TFT17_Akali' -> 17.
    New-engine ids (Set 18+, 'DA_' prefix): 'DA_18_Xayah' -> 18,
    'DA_Vi18' -> 18, 'DA_KogMaw18_AD' -> 18.
    Generic neutral-monster ids with no set marker ('TFT_Krug') -> None.
    """
    m = _LEGACY_SET_RE.match(raw)
    if m:
        return int(m.group(1))
    if raw.upper().startswith("DA_"):
        m2 = _DA_DIGIT_RE.search(raw)
        if m2:
            return int(m2.group(1))
    return None


def norm_unit(raw: str) -> str:
    """Normalise a unit id to its stable key.

    ``'TFT17_Akali'`` / ``'TFT_Unit_Akali'`` → ``'akali'`` (legacy regex);
    ``'DA_18_Akali_AD'`` → ``'akali'`` (CDragon registry, regex fallback).
    """
    if not raw:
        return ""
    key = _UNIT_KEYS.get(raw)
    if key:
        return key
    if raw[:3].upper() == "TFT":
        # Frozen legacy behaviour, incl. 'TFT_Krug' -> 'tft_krug'.
        return _UNIT_PREFIX_RE.sub("", raw).lower()
    m = _ENGINE_ID_RE.match(raw)
    if m:
        if _UNIT_KEYS and raw not in _UNKNOWN_SEEN:
            _UNKNOWN_SEEN.add(raw)
            logger.warning("Unit id %r not in CDragon roster — using fallback key %r",
                           raw, m.group(1).lower())
        return m.group(1).lower()
    return raw.lower()


def comp_key(units: list[str]) -> str:
    """Build the stable sorted comp key: ``'ahri|akali|amumu'``."""
    return "|".join(sorted(units))
