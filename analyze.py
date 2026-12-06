"""Analysis for the Prompter baseline. Run: drun --setup "pip install -q numpy scipy soundfile librosa" -- python3 analyze.py audio|stats"""
import os, sys, json, re, unicodedata
import numpy as np
D = os.path.dirname(os.path.abspath(__file__)); R = os.path.join(D, 'renders')
SR = 44100
def P(*a): return os.path.join(D, *a)
cases = [json.loads(l) for l in open(P('cases.jsonl')) if l.strip()]

def audio():
    import soundfile as sf, librosa
    from scipy.signal import correlate
    os.makedirs(P('clips'), exist_ok=True); os.makedirs(P('gamepath'), exist_ok=True)
    cache = {}
    def load(n):
        if n not in cache:
            x, sr = sf.read(os.path.join(R, n + '.mp3'), always_2d=True); assert sr == SR, sr
            cache[n] = x.astype(np.float32)
        return cache[n]
    def logmel(x):
        M = librosa.feature.melspectrogram(y=x, sr=SR, n_fft=2048, hop_length=512, n_mels=128, center=False)
        return 10 * np.log10(M + 1e-10)
    def frames_in(a, b, n_frames):  # frames whose whole 2048 window lies inside [a,b) seconds
        st = np.arange(n_frames) * 512
        return (st >= a * SR) & (st + 2048 <= b * SR)
    def corr(x, y):
        x = x.ravel() - x.mean(); y = y.ravel() - y.mean(); return float(np.dot(x, y) / (np.linalg.norm(x) * np.linalg.norm(y) + 1e-12))
    def onset_env(x):
        return librosa.onset.onset_strength(y=x, sr=SR, hop_length=220, n_fft=2048, center=False)  # ~5 ms hop
    def lag_ms(eo, ea, a, b, maxlag_ms=250):
        h = 220 / SR; i0, i1 = int(np.ceil(a / h)), int(b / h) - 10
        i1 = min(i1, len(eo), len(ea)); x = eo[i0:i1] - eo[i0:i1].mean(); y = ea[i0:i1] - ea[i0:i1].mean()
        c = correlate(y, x, mode='full'); L = np.arange(-len(x) + 1, len(x)); m = np.abs(L * h * 1000) <= maxlag_ms
        k = np.argmax(c[m]); return float(L[m][k] * h * 1000), float(c[m][k] / (np.linalg.norm(x) * np.linalg.norm(y) + 1e-12))
    def db(x): return float(20 * np.log10(np.sqrt(np.mean(np.square(x, dtype=np.float64))) + 1e-9))
    def xfade(x, y, t, ms=40):
        i = int(round(t * SR)); k = int(round(ms / 1000 * SR)); g = np.linspace(0, 1, k, dtype=np.float32)[:, None]
        o = x.copy(); o[i:i + k] = x[i:i + k] * np.cos(g * np.pi / 2) + y[i:i + k] * np.sin(g * np.pi / 2); o[i + k:] = y[i + k:]; return o
    def step(z, t):  # level change across a switch at t (40 ms crossfade), 50 ms windows
        i = int(round(t * SR)); w = int(0.05 * SR); k = int(0.04 * SR)
        return db(z[i + k:i + k + w]) - db(z[i - w:i])
    rows = []
    for c in cases:
        O = load(f"orig_{c['aria_no']:02d}"); s, e = c['edit_start_ms'] / 1000, c['edit_end_ms'] / 1000
        row = {'case_id': c['case_id'], 'line_idx': c['line_idx']}
        for arm, pre in (('inp', 'inp_'), ('rr', 'rr_')):
            A = load(pre + c['case_id']); row[arm + '_len_diff_ms'] = round((len(A) - len(O)) / SR * 1000, 1)
            n = min(len(O), len(A)); o = O[:n]; a = A[:n]; T = n / SR
            om, am = o.mean(1), a.mean(1)
            Mo, Ma = logmel(om), logmel(am); nf = min(Mo.shape[1], Ma.shape[1]); Mo, Ma = Mo[:, :nf], Ma[:, :nf]
            fpre, fpost = frames_in(0, s, nf), frames_in(e, T, nf); fkept = fpre | fpost; fedit = frames_in(s, e, nf)
            row[arm + '_mel_kept'] = corr(Mo[:, fkept], Ma[:, fkept])
            row[arm + '_mel_pre'] = corr(Mo[:, fpre], Ma[:, fpre]); row[arm + '_mel_post'] = corr(Mo[:, fpost], Ma[:, fpost])
            row[arm + '_mel_edit'] = corr(Mo[:, fedit], Ma[:, fedit])
            fsn = frames_in(max(0, s - 1), s, nf) | frames_in(e, min(T, e + 1), nf)
            row[arm + '_mel_near_seams'] = corr(Mo[:, fsn], Ma[:, fsn])
            row[arm + '_mel_dist_kept_dB'] = float(np.mean(np.abs(Mo[:, fkept] - Ma[:, fkept])))
            eo, ea = onset_env(om), onset_env(am)
            lp, rp = lag_ms(eo, ea, 0.2, s); lq, rq = lag_ms(eo, ea, e, T)
            row.update({arm + '_lag_pre_ms': lp, arm + '_lag_post_ms': lq, arm + '_onset_r_pre': rp, arm + '_onset_r_post': rq,
                        arm + '_abs_lag_max_ms': max(abs(lp), abs(lq))})
            G = xfade(xfade(o, a, s), o, e)
            gm = G.mean(1)
            for nm, t in (('in', s), ('out', e)):
                row[f'{arm}_step_{nm}_dB'] = step(gm, t); row[f'orig_step_{nm}_dB'] = step(om, t)
                row[f'{arm}_excess_step_{nm}_dB'] = abs(step(gm, t) - step(om, t))
            row[arm + '_level_kept_dB'] = db(np.concatenate([a[:int(s * SR)], a[int(e * SR):]]).mean(1)) - db(np.concatenate([o[:int(s * SR)], o[int(e * SR):]]).mean(1))
            clip = librosa.resample(a[int(s * SR):int(e * SR)].mean(1), orig_sr=SR, target_sr=16000)
            sf.write(P('clips', f"{arm}__{c['case_id']}.wav"), clip, 16000, subtype='PCM_16')
            if c['case_id'] in ('figaro_lhoperduta_L3', 'norma_casta_L2', 'cosi_scoglio_L1'):
                sf.write(P('gamepath', f"{arm}__{c['case_id']}.mp3"), G, SR, format='MP3')
        clip = librosa.resample(O[int(s * SR):int(e * SR)].mean(1), orig_sr=SR, target_sr=16000)
        sf.write(P('clips', f"orig__{c['case_id']}.wav"), clip, 16000, subtype='PCM_16')
        rows.append(row); print(c['case_id'], {k: round(v, 3) for k, v in row.items() if isinstance(v, float) and ('mel_kept' in k or 'abs_lag' in k)}, flush=True)
    json.dump(rows, open(P('metrics_audio.json'), 'w'), indent=1)

def norm_words(s):
    s = unicodedata.normalize('NFD', s.lower()); s = ''.join(ch for ch in s if unicodedata.category(ch) != 'Mn')
    s = re.sub(r"[’'\x60]", ' ', s); s = re.sub(r'[^a-z ]+', ' ', s); return s.split()
def lcs(a, b):
    m = [[0] * (len(b) + 1) for _ in range(len(a) + 1)]
    for i in range(len(a)):
        for j in range(len(b)):
            m[i + 1][j + 1] = m[i][j] + 1 if a[i] == b[j] else max(m[i][j + 1], m[i + 1][j])
    return m[-1][-1]
def wer(ref, hyp):
    d = list(range(len(hyp) + 1))
    for i in range(1, len(ref) + 1):
        p = d[:]; d[0] = i
        for j in range(1, len(hyp) + 1):
            d[j] = min(p[j] + 1, d[j - 1] + 1, p[j - 1] + (ref[i - 1] != hyp[j - 1]))
    return d[-1] / max(1, len(ref))

def boot(diff, B=10000, seed=12345):
    rng = np.random.default_rng(seed); diff = np.asarray(diff, float); n = len(diff)
    means = diff[rng.integers(0, n, size=(B, n))].mean(1)
    return {'mean': float(diff.mean()), 'ci95': [float(np.percentile(means, 2.5)), float(np.percentile(means, 97.5))]}

def stats():
    rows = {r['case_id']: r for r in json.load(open(P('metrics_audio.json')))}
    for c in cases:
        r = rows[c['case_id']]
        for arm in ('inp', 'rr', 'orig'):
            f = P('scribe', f"{arm}__{c['case_id']}.json")
            if not os.path.exists(f): r[arm + '_scribe'] = None; continue
            hyp = norm_words(json.load(open(f)).get('text', ''))
            for tgt_name, tgt in (('wrong', c['wrong_line']), ('origline', c['original_line'])):
                ref = norm_words(tgt)
                r[f'{arm}_{tgt_name}_recall'] = lcs(ref, hyp) / len(ref); r[f'{arm}_{tgt_name}_wacc'] = 1 - wer(ref, hyp)
            r[arm + '_scribe'] = ' '.join(hyp)
    R_ = [rows[c['case_id']] for c in cases]
    def arr(k): return np.array([r[k] for r in R_], float)
    out = {'n': len(R_), 'metrics': {}}
    spec = [('mel_kept', +1), ('mel_pre', +1), ('mel_post', +1), ('mel_near_seams', +1), ('mel_edit', +1), ('mel_dist_kept_dB', -1),
            ('abs_lag_max_ms', -1), ('excess_step_in_dB', -1), ('excess_step_out_dB', -1), ('level_kept_dB', 0),
            ('wrong_recall', +1), ('wrong_wacc', +1), ('origline_recall', -1)]
    for k, better in spec:
        if R_[0].get('inp_' + k) is None: continue
        a, b = arr('inp_' + k), arr('rr_' + k); d = a - b
        bs = boot(d)
        wins = int((d * better > 0).sum()) if better else None; ties = int((d == 0).sum())
        out['metrics'][k] = {'inp_mean': float(a.mean()), 'inp_median': float(np.median(a)), 'rr_mean': float(b.mean()), 'rr_median': float(np.median(b)),
                             'diff_mean': bs['mean'], 'diff_ci95': bs['ci95'], 'method_wins': wins, 'ties': ties, 'higher_is_better': better}
    out['primary_by_line_idx'] = {}
    for li in range(4):
        sel = [r for r in R_ if r['line_idx'] == li]
        if sel: out['primary_by_line_idx'][li] = {'n': len(sel), 'inp': float(np.mean([r['inp_mel_kept'] for r in sel])), 'rr': float(np.mean([r['rr_mel_kept'] for r in sel])),
                                                 'wins': int(sum(r['inp_mel_kept'] > r['rr_mel_kept'] for r in sel))}
    out['orig_wrong_recall_mean'] = float(np.mean([r.get('orig_wrong_recall', np.nan) for r in R_]))
    out['orig_origline_recall_mean'] = float(np.mean([r.get('orig_origline_recall', np.nan) for r in R_]))
    json.dump(R_, open(P('metrics_cases.json'), 'w'), indent=1, ensure_ascii=False)
    json.dump(out, open(P('stats.json'), 'w'), indent=1)
    print(json.dumps(out, indent=1))

if __name__ == '__main__':
    {'audio': audio, 'stats': stats}[sys.argv[1]]()
