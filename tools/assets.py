#!/usr/bin/env python3
"""Film assets computed from real audio: the listening-test spectrogram and the memo waveform.
usage: assets.py SCOGLIO.wav MEMO.wav OUT_DIR"""
import sys, json, numpy as np, soundfile as sf
from PIL import Image
sc, memo, out = sys.argv[1:4]
x, sr = sf.read(sc, always_2d=True); x = x.mean(1)
n, hop = 4096, 256
w = np.hanning(n)
frames = np.lib.stride_tricks.sliding_window_view(np.pad(x, (n//2, n//2)), n)[::hop] * w
S = np.abs(np.fft.rfft(frames, axis=1)).T
f = np.fft.rfftfreq(n, 1/sr); S = S[f <= 4500]
D = 20*np.log10(S + 1e-9); D = np.clip((D - (D.max() - 70)) / 70, 0, 1) ** 1.4
D = D[::-1]
W, H = 1600, 360
img = np.array(Image.fromarray((D*255).astype(np.uint8)).resize((W, H), Image.BILINEAR)) / 255.0
paper = np.array([242, 234, 219]); ink = np.array([110, 18, 32])
rgb = (paper[None, None, :] * (1 - img[..., None]) + ink[None, None, :] * img[..., None]).astype(np.uint8)
Image.fromarray(rgb).save(f'{out}/spec.png')
y, sr2 = sf.read(memo, always_2d=True); y = y.mean(1)
def peaks(a, b, bins):
    s = y[int(a*sr2):int(b*sr2)]; k = len(s)//bins
    p = np.sqrt((s[:k*bins].reshape(bins, k)**2).mean(1)); return [round(float(v), 4) for v in p / (p.max() + 1e-9)]
json.dump({'all': peaks(0, len(y)/sr2, 360), 'dur': round(len(y)/sr2, 3), 'c1': peaks(46.98, 52.30, 120), 'c2': peaks(61.96, 64.38, 60)}, open(f'{out}/memo_peaks.json', 'w'))
print('ok', len(x)/sr)
