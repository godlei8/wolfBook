"""Remove the semi-transparent "AI生成" watermark that 天禧AI puts in the bottom-right corner.

The watermark is modelled per pixel as O = K + t*B (B = clean pixel), solved from two images whose
corner is a flat colour. Only valid for 1776x2368 outputs; other sizes put the mark elsewhere.

usage (from repo root, with python -I):
  remove_watermark.py fit design/prompts/watermark_model.npz flatA.jpg flatB.jpg
  remove_watermark.py apply design/prompts/watermark_model.npz src.jpg dst.png [src dst ...]
"""
import sys
import numpy as np
from PIL import Image, ImageFilter

MED = 7  # median size used to clean JPEG ringing left on dark areas
PASSES = 3
X0, Y0, X1, Y1 = 1570, 2275, 1776, 2365
TX0, TY0, TX1, TY1 = 1585, 2284, 1768, 2352  # text + shadow area, excluded from bg fit


def load(p):
    return np.asarray(Image.open(p).convert("RGB"), float)


def plane_bg(a):
    h, w, _ = a.shape
    yy, xx = np.mgrid[0:h, 0:w]
    inner = np.zeros((h, w), bool)
    inner[TY0 - Y0:TY1 - Y0, TX0 - X0:TX1 - X0] = True
    sel = ~inner
    A = np.stack([xx[sel], yy[sel], np.ones(sel.sum())], 1)
    out = np.empty_like(a)
    for c in range(3):
        coef, *_ = np.linalg.lstsq(A, a[..., c][sel], rcond=None)
        out[..., c] = coef[0] * xx + coef[1] * yy + coef[2]
    return out


def fit(model, pa, pb):
    oa, ob = load(pa)[Y0:Y1, X0:X1], load(pb)[Y0:Y1, X0:X1]
    ba, bb = plane_bg(oa), plane_bg(ob)
    db = ba - bb
    t = ((oa - ob) * db).sum(2) / (db * db).sum(2)
    t = np.clip(t, 0.2, 1.0)
    k = ((oa - t[..., None] * ba) + (ob - t[..., None] * bb)) / 2
    # outside the text box the model must be identity
    out = np.ones(t.shape, bool)
    out[TY0 - Y0:TY1 - Y0, TX0 - X0:TX1 - X0] = False
    t[out] = 1.0
    k[out] = 0.0
    # treat tiny deviations as noise
    small = (np.abs(1 - t) < 0.02) & (np.abs(k).max(2) < 4)
    t[small] = 1.0
    k[small] = 0.0
    np.savez(model, t=t, k=k)
    print("t min", t.min(), "k range", k.min(), k.max())
    Image.fromarray(((1 - t) / (1 - t).max() * 255).astype(np.uint8)).resize((t.shape[1] * 3, t.shape[0] * 3)).save(model.replace(".npz", "_t.png"))


def apply(model, pairs):
    m = np.load(model)
    t, k = m["t"], m["k"]
    touched = (t < 1.0) | (np.abs(k).max(2) > 0)
    for src, dst in pairs:
        img = load(src)
        o = img[Y0:Y1, X0:X1]
        fixed = (o - k) / t[..., None]
        fixed = np.clip(fixed, 0, 255)
        # soften JPEG ringing only where the watermark was
        patch = Image.fromarray(fixed.round().astype(np.uint8))
        for _ in range(PASSES):
            patch = patch.filter(ImageFilter.MedianFilter(MED))
        med = np.asarray(patch, float)
        mask = np.asarray(Image.fromarray((touched * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(3)), float)[..., None] / 255
        img[Y0:Y1, X0:X1] = med * mask + fixed * (1 - mask)
        Image.fromarray(img.round().astype(np.uint8)).save(dst, optimize=True)
        print(src, "->", dst)


if __name__ == "__main__":
    if sys.argv[1] == "fit":
        fit(sys.argv[2], sys.argv[3], sys.argv[4])
    else:
        rest = sys.argv[3:]
        apply(sys.argv[2], list(zip(rest[::2], rest[1::2])))
