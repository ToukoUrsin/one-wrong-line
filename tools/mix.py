#!/usr/bin/env python3
"""Offline mix of the film from a cue list.
usage: mix.py cues.json OUT.wav
cues.json: {"total": s, "duck_db": -10, "sources": {name: path}, "cues": [ {src, from, dur, at, gain_db, norm_lufs, fin, fout, env:[[t,dB]..], mutes:[[t0,t1]..], bus: "voice"|"bed", loop} | {clicks:[t..], gain_db} ]}
bus "voice": narration; everything else is ducked by duck_db while it speaks. bus "bed": room tone, never ducked. loop: tile the source.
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
mix = np.zeros((N, 2)); vmix = np.zeros((N, 2)); bed = np.zeros((N, 2))
DUCK_DB = cfg.get('duck_db', -10.0)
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
report = []; voiced = []
for c in cfg['cues']:
    if 'clicks' in c:
        rng = np.random.default_rng(7)
        L = int(0.018 * SR); t = np.arange(L) / SR
        for k, tc in enumerate(c['clicks']):
            n = rng.standard_normal(L); n = np.diff(n, prepend=0)  # bright tick
            body = np.sin(2 * np.pi * (1800 + 400 * rng.random()) * t) * 0.4
            env = np.exp(-t / 0.0035)
            s = (n * 0.6 + body) * env * db(c.get('gain_db', -20)) * (0.75 + 0.5 * rng.random())
            i = int(tc * SR); tgt = bed if c.get('bus') == 'bed' else mix; tgt[i:i + L, 0] += s; tgt[i:i + L, 1] += s * 0.9
        report.append(('clicks', len(c['clicks']))); continue
    x = load(c['src'])
    a = int(round(c.get('from', 0) * SR)); d = int(round(c['dur'] * SR))
    if c.get('loop'): a = a % len(x)
    if c.get('loop') and len(x) - a < d:                     # tile with 1.5 s crossfades (room tone)
        xf = int(1.5 * SR); y = x[a:].copy()
        while len(y) < d:
            r = np.linspace(0, 1, xf)[:, None]
            y = np.vstack([y[:-xf], y[-xf:] * (1 - r) + x[:xf] * r, x[xf:]])
        x = y; a = 0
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
    bus = vmix if c.get('bus') == 'voice' else bed if c.get('bus') == 'bed' else mix
    bus[i:i + d] += seg[: max(0, N - i)]
    if c.get('bus') == 'voice': voiced.append((c['at'], c['at'] + c['dur']))
    report.append((c['src'], round(c['at'], 2), round(g, 1)))
# duck music and effects under the narration (0.25 s in, 0.6 s out)
env = np.zeros(N)
for t0, t1 in voiced: env[int(max(0, t0 - 0.2) * SR): int((t1 + 0.15) * SR)] = 1
k = int(0.6 * SR)                                              # moving average (twice: smooth S-shaped ramps)
for _ in range(2):
    cs = np.concatenate([[0], np.cumsum(env)]); h = k // 2
    lo = np.clip(np.arange(N) - h, 0, N); hi = np.clip(np.arange(N) + h, 0, N)
    env = (cs[hi] - cs[lo]) / k
env = np.clip(env, 0, 1)
mix = mix * db(DUCK_DB * env)[:, None] + vmix + bed
mix = mix[: int(round(cfg['total'] * SR))]
# no digital silence anywhere
quiet = [round(s / 10, 1) for s in range(0, int(len(mix) / SR * 10)) if np.max(np.abs(mix[int(s * SR / 10): int((s + 1) * SR / 10)])) < db(-70)]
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
json.dump({'lufs': round(L, 2), 'true_peak_db': round(T, 2), 'seconds': round(len(mix) / SR, 3), 'silent_100ms_blocks_under_-70dB': quiet, 'cues': report}, open(OUT + '.json', 'w'), indent=1)
print(json.dumps({'lufs': round(L, 2), 'true_peak_db': round(T, 2), 'seconds': round(len(mix) / SR, 3), 'silent_blocks': len(quiet)}))
