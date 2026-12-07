#!/usr/bin/env python3
"""Offline mix of the film from a cue list.
usage: mix.py cues.json OUT.wav
cues.json: {"total": s, "sources": {name: path}, "cues": [ {src, from, dur, at, gain_db, norm_lufs, fin, fout, env:[[t,dB]..], mutes:[[t0,t1]..]} | {clicks:[t..], gain_db} ]}
Every time is film seconds except "from" (seconds into the source) and env times (seconds into the cue).
Master: integrated loudness to -14 LUFS, true peak under -1 dBTP (4x oversampled peak, look-ahead limiter)."""
import json, sys
import numpy as np, soundfile as sf, pyloudnorm as pyln
from scipy.signal import resample_poly
from scipy.ndimage import maximum_filter1d
from scipy.signal import lfilter
SR = 48000
cfg = json.load(open(sys.argv[1])); OUT = sys.argv[2]
N = int(round(cfg['total'] * SR)) + SR
mix = np.zeros((N, 2))
meter = pyln.Meter(SR)
cache = {}
def load(name):
    if name in cache: return cache[name]
    x, sr = sf.read(cfg['sources'][name], always_2d=True, dtype='float64')
    if x.shape[1] == 1: x = np.repeat(x, 2, axis=1)
    x = x[:, :2]
    if sr != SR:
        from math import gcd
        g = gcd(SR, sr); x = resample_poly(x, SR // g, sr // g, axis=0)
    cache[name] = x; return x
def db(v): return 10 ** (v / 20)
report = []
for c in cfg['cues']:
    if 'clicks' in c:
        rng = np.random.default_rng(7)
        L = int(0.018 * SR); t = np.arange(L) / SR
        for k, tc in enumerate(c['clicks']):
            n = rng.standard_normal(L); n = np.diff(n, prepend=0)  # bright tick
            body = np.sin(2 * np.pi * (1800 + 400 * rng.random()) * t) * 0.4
            env = np.exp(-t / 0.0035)
            s = (n * 0.6 + body) * env * db(c.get('gain_db', -20)) * (0.75 + 0.5 * rng.random())
            i = int(tc * SR); mix[i:i + L, 0] += s; mix[i:i + L, 1] += s * 0.9
        report.append(('clicks', len(c['clicks']))); continue
    x = load(c['src'])
    a = int(round(c.get('from', 0) * SR)); d = int(round(c['dur'] * SR))
    seg = x[a:a + d].copy()
    if len(seg) < d: seg = np.vstack([seg, np.zeros((d - len(seg), 2))])
    g = 0.0
    if c.get('norm_lufs') is not None:
        L = meter.integrated_loudness(seg) if len(seg) > SR * 0.5 else -70
        if L > -70: g = c['norm_lufs'] - L
    g += c.get('gain_db', 0)
    seg *= db(g)
    t = np.arange(d) / SR
    if c.get('env'):
        e = np.array(c['env'], dtype=float)
        seg *= db(np.interp(t, e[:, 0], e[:, 1]))[:, None]
    for m0, m1 in c.get('mutes', []):
        r = 0.012
        w = np.clip(np.maximum((m0 - c['at']) - t, t - (m1 - c['at'])) / r, 0, 1)
        seg *= w[:, None]
    fi = c.get('fin', 0.01); fo = c.get('fout', 0.02)
    if fi > 0: seg[: int(fi * SR)] *= np.linspace(0, 1, int(fi * SR))[:, None]
    if fo > 0: seg[d - int(fo * SR):] *= np.linspace(1, 0, int(fo * SR))[:, None]
    i = int(round(c['at'] * SR))
    mix[i:i + d] += seg[: max(0, N - i)]
    report.append((c['src'], round(c['at'], 2), round(g, 1)))
mix = mix[: int(round(cfg['total'] * SR))]
def tp(x):
    return 20 * np.log10(np.max(np.abs(resample_poly(x, 4, 1, axis=0))) + 1e-12)
def limit(x, thr_db=-2.4):
    thr = db(thr_db)
    pk = np.max(np.abs(x), axis=1)
    gr = np.maximum(0, 1 - thr / np.maximum(pk, 1e-9))           # needed reduction per sample
    la = int(0.004 * SR)
    gr = maximum_filter1d(gr, size=2 * la + 1)                    # look-ahead hold
    a = np.exp(-1 / (0.08 * SR))
    gr = np.maximum(gr, lfilter([1 - a], [1, -a], gr))            # smooth release
    gr = maximum_filter1d(gr, size=2 * la + 1)
    return x * (1 - gr)[:, None]
for it in range(4):
    L = meter.integrated_loudness(mix)
    mix *= db(-14.0 - L)
    mix = limit(mix)
L = meter.integrated_loudness(mix); T = tp(mix)
sf.write(OUT, mix.astype(np.float32), SR, subtype='PCM_24')
json.dump({'lufs': round(L, 2), 'true_peak_db': round(T, 2), 'seconds': round(len(mix) / SR, 3), 'cues': report}, open(OUT + '.json', 'w'), indent=1)
print(json.dumps({'lufs': round(L, 2), 'true_peak_db': round(T, 2), 'seconds': round(len(mix) / SR, 3)}))
