"""GET /img — CDragon icons converted to WebP (and resized) on the fly.

CDragon serves large PNGs. This endpoint fetches one once, converts it to
WebP at the requested width, caches the result on disk, and serves it with
an immutable cache header so browsers and any CDN keep it.

Only paths under CDragon's ``assets/`` tree with an image extension are
accepted, and widths are snapped to a small set, so the cache can't be
blown up by arbitrary requests.
"""

from __future__ import annotations

import hashlib
import io
import logging
import os
import re
import threading
import urllib.error
import urllib.request
from collections import OrderedDict
from pathlib import Path

from fastapi import APIRouter, HTTPException, Query
from fastapi.responses import Response
from PIL import Image

router = APIRouter(tags=["img"])
logger = logging.getLogger(__name__)

CDRAGON_BASE = "https://raw.communitydragon.org/latest/game/"
CACHE_DIR = Path(os.getenv("IMG_CACHE_DIR", ".img-cache"))
WIDTHS = (32, 48, 64, 96, 128, 256)
QUALITY = 82
MAX_SOURCE_BYTES = 8 * 1024 * 1024
MEMORY_ITEMS = 512

_PATH_RE = re.compile(r"^assets/[a-z0-9_\-./]+\.(png|tex|jpg|jpeg|webp)$")
_HEADERS = {"Cache-Control": "public, max-age=31536000, immutable"}

_mem: OrderedDict[str, bytes] = OrderedDict()
_mem_lock = threading.Lock()


def _normalise(path: str) -> str:
    """Lowercase, strip, and map ``.tex`` to the ``.png`` CDragon serves."""
    p = path.strip().lstrip("/").lower()
    p = re.sub(r"\.tex$", ".png", p)
    if ".." in p or not _PATH_RE.match(p):
        raise HTTPException(status_code=400, detail="Unsupported icon path")
    return p


def _snap(width: int) -> int:
    """Round a requested width up to the nearest allowed size."""
    return next((w for w in WIDTHS if w >= width), WIDTHS[-1])


def _mem_get(key: str) -> bytes | None:
    with _mem_lock:
        data = _mem.get(key)
        if data is not None:
            _mem.move_to_end(key)
        return data


def _mem_put(key: str, data: bytes) -> None:
    with _mem_lock:
        _mem[key] = data
        _mem.move_to_end(key)
        while len(_mem) > MEMORY_ITEMS:
            _mem.popitem(last=False)


def _fetch(path: str) -> bytes:
    req = urllib.request.Request(CDRAGON_BASE + path, headers={"User-Agent": "hypertft-img/1.0"})
    try:
        with urllib.request.urlopen(req, timeout=10) as res:
            data = res.read(MAX_SOURCE_BYTES + 1)
    except urllib.error.HTTPError as exc:
        status = 404 if exc.code == 404 else 502
        raise HTTPException(status_code=status, detail="Icon not found upstream") from exc
    except (urllib.error.URLError, TimeoutError) as exc:
        raise HTTPException(status_code=502, detail="Icon source unavailable") from exc
    if len(data) > MAX_SOURCE_BYTES:
        raise HTTPException(status_code=502, detail="Icon too large")
    return data


def _to_webp(data: bytes, width: int) -> bytes:
    try:
        img = Image.open(io.BytesIO(data))
        img.load()
    except Exception as exc:  # Pillow raises many types for bad input
        raise HTTPException(status_code=502, detail="Icon is not a valid image") from exc
    img = img.convert("RGBA")
    if img.width > width:
        img.thumbnail((width, width * img.height // img.width or 1), Image.LANCZOS)
    out = io.BytesIO()
    img.save(out, "WEBP", quality=QUALITY, method=4)
    return out.getvalue()


@router.get("/img", response_class=Response)
def get_icon(
    path: str = Query(..., description="CDragon game path, e.g. assets/.../icon.tex"),
    w: int = Query(default=64, ge=1, le=1024, description="Target width in px"),
):
    """Return a CDragon icon as WebP at (about) the requested width."""
    p = _normalise(path)
    width = _snap(w)
    key = hashlib.sha1(f"{p}|{width}|{QUALITY}".encode()).hexdigest()

    data = _mem_get(key)
    if data is None:
        file = CACHE_DIR / key[:2] / f"{key}.webp"
        if file.is_file():
            data = file.read_bytes()
        else:
            data = _to_webp(_fetch(p), width)
            try:
                file.parent.mkdir(parents=True, exist_ok=True)
                tmp = file.with_suffix(".tmp")
                tmp.write_bytes(data)
                tmp.replace(file)
            except OSError as exc:  # a read-only disk shouldn't break serving
                logger.warning("Could not cache icon %s: %s", p, exc)
        _mem_put(key, data)

    return Response(content=data, media_type="image/webp", headers=_HEADERS)
