"""Reel palettes for the Python side (same rules as scripts/ru/lib/brand.mjs).

brand/brand.md holds the neutral base, `palettes` (one per reel: the second colour of the reel) and `palette_default`.
A reel's palette, first match wins:
  env REEL_PALETTE  >  <project>/palette.json {"palette"}  >  PLAN.json "palette"  >  fx/fx.json "palette"  >  palette_default.
The violet brand signature (`signature`, `signature_light`) is never overridden by a palette.

    from palette import brand_for, rgb
    B = brand_for(project_dir)          # merged tokens; B["palette"] is the key in use
"""
import json, os, pathlib, re

ROOT = pathlib.Path(__file__).resolve().parents[3]
OVERLAY = ("accent", "accent_light", "accent_soft", "background", "canvas", "ink", "glow", "surface", "giant")


def load_brand():
    """JSON block of brand/brand.md (or the shipped example); {} when neither exists."""
    for name in ("brand.md", "brand.example.md"):
        p = ROOT / "brand" / name
        if p.exists():
            m = re.search(r"```json\s*\n(.*?)\n```", p.read_text(encoding="utf-8"), re.S)
            if m: return json.loads(m.group(1))
    return {}


def _read(p):
    try: return json.loads(pathlib.Path(p).read_text(encoding="utf-8"))
    except (OSError, ValueError): return None


MARKERS = ("palette.json", "PLAN.json", "meta.json", "STATUS.json")


def project_of(path):
    """The reel project that holds `path`: the nearest folder with one of MARKERS (broll/ has an assets/ of its own,
    so assets/ alone is not a marker, and broll/plan.json must not pass for PLAN.json), else the nearest with assets/, else None."""
    p = pathlib.Path(path).resolve()
    chain = [p] + list(p.parents)
    for d in chain:
        try: names = set(os.listdir(d))                      # exact names: macOS paths ignore case (broll/plan.json)
        except OSError: continue
        if names.intersection(MARKERS): return d
    for d in chain:
        if (d / "assets").is_dir(): return d
    return None


def project_palette(project):
    if os.environ.get("REEL_PALETTE"): return os.environ["REEL_PALETTE"]
    if not project: return None
    P = pathlib.Path(project)
    for f in ("palette.json", "PLAN.json", "fx/fx.json"):
        j = _read(P / f)
        if isinstance(j, dict) and j.get("palette"): return j["palette"]
    return None


def apply_palette(b, key=None):
    pals = b.get("palettes") or {}
    explicit = key is not None
    key = key or b.get("palette_default")
    if not key or key not in pals:
        if explicit: raise SystemExit(f"палитра «{key}» не найдена в brand.md; есть: {', '.join(pals) or '—'}")
        return dict(b)
    pal = pals[key]
    out = dict(b)
    for k in OVERLAY:
        if k in pal: out[k] = pal[k]
    out["captions"] = {**(b.get("captions") or {}), **(pal.get("captions") or {})}
    out["palette"], out["palette_name"] = key, pal.get("name", key)
    return out


def brand_for(project=None, palette=None):
    return apply_palette(load_brand(), palette or project_palette(project))


def rgb(h):
    h = h.lstrip("#"); return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))
