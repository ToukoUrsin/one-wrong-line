"""wave.py: draw a waveform strip (PNG, transparent) of one audio file, for the film.
usage: wave.py AUDIO OUT.png FROM_S DUR_S WIDTH HEIGHT COLOR [HL_FROM HL_TO HL_COLOR]
The highlight paints the samples between HL_FROM and HL_TO (seconds, same clock as FROM_S) in HL_COLOR."""
import sys
import numpy as np, soundfile as sf
from PIL import Image, ImageDraw
a = sys.argv[1:]
src, out, t0, dur, W, H, col = a[0], a[1], float(a[2]), float(a[3]), int(a[4]), int(a[5]), a[6]
hl = (float(a[7]), float(a[8]), a[9]) if len(a) > 9 else None
x, sr = sf.read(src, dtype='float32', always_2d=True)
x = x.mean(1)[int(t0 * sr): int((t0 + dur) * sr)]
x = np.pad(x, (0, max(0, int(dur * sr) - len(x))))
peak = np.max(np.abs(x)) or 1.0
cols = np.array_split(x, W)
img = Image.new('RGBA', (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(img)
mid = H / 2
for i, c in enumerate(cols):
    lo, hi = float(c.min()) / peak, float(c.max()) / peak
    t = t0 + (i + 0.5) / W * dur
    cc = hl[2] if hl and hl[0] <= t < hl[1] else col
    d.line([(i, mid - hi * mid * 0.95), (i, mid - lo * mid * 0.95)], fill=cc)
img.save(out)
print(out, W, H, round(float(peak), 3))
