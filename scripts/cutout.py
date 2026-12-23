"""Détourage local avec Vision (macOS 14+) → PNG RGBA, fond transparent, recadré sur le sujet.
Usage: python3 -I scripts/cutout.py in.png out.png [marge_px]
Dépendances (venv) : pyobjc-framework-Vision pyobjc-framework-Quartz pillow numpy
"""
import sys
import numpy as np
import Vision, Quartz
from PIL import Image
from Foundation import NSURL

src, dst = sys.argv[1], sys.argv[2]
pad = int(sys.argv[3]) if len(sys.argv) > 3 else 12

url = NSURL.fileURLWithPath_(src)
handler = Vision.VNImageRequestHandler.alloc().initWithURL_options_(url, None)
req = Vision.VNGenerateForegroundInstanceMaskRequest.alloc().init()
ok, err = handler.performRequests_error_([req], None)
if not ok or not req.results():
    sys.exit(f"échec détourage: {err}")
obs = req.results()[0]

def mask_for(idx_set):
    buf, e = obs.generateScaledMaskForImageForInstances_fromRequestHandler_error_(idx_set, handler, None)
    Quartz.CVPixelBufferLockBaseAddress(buf, 1)
    w, h = Quartz.CVPixelBufferGetWidth(buf), Quartz.CVPixelBufferGetHeight(buf)
    bpr = Quartz.CVPixelBufferGetBytesPerRow(buf)
    base = Quartz.CVPixelBufferGetBaseAddress(buf)
    arr = np.frombuffer(base.as_buffer(bpr * h), dtype=np.float32).reshape(h, bpr // 4)[:, :w].copy()
    Quartz.CVPixelBufferUnlockBaseAddress(buf, 1)
    return arr

insts = list(obs.allInstances())
best, best_n = None, -1
for i in insts:
    m = mask_for(__import__("Foundation").NSIndexSet.indexSetWithIndex_(i))
    n = int((m > 0.5).sum())
    print(f"instance {i}: {n} px")
    if n > best_n: best, best_n = m, n

img = Image.open(src).convert("RGB")
alpha = Image.fromarray((np.clip(best, 0, 1) * 255).astype(np.uint8), "L")
if alpha.size != img.size: alpha = alpha.resize(img.size, Image.LANCZOS)
rgba = img.copy(); rgba.putalpha(alpha)
bbox = alpha.point(lambda v: 255 if v > 8 else 0).getbbox()
x0, y0, x1, y1 = bbox
rgba = rgba.crop((max(0, x0 - pad), max(0, y0 - pad), min(img.width, x1 + pad), min(img.height, y1 + pad)))
rgba.save(dst)
print("ok", rgba.size)
