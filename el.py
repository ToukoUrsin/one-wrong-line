"""Stage-3 baseline for The Prompter: Eleven Music v2.5 inpainting vs same-seed full re-render.
Run: hsec exec --only ELEVENLABS_HELIOS_API_KEY -- python3 el.py STEP [args]
Steps: sub | orig | inpaint | rerender | scribe"""
import os, sys, json, email, time, requests, threading
from concurrent.futures import ThreadPoolExecutor
K = os.environ['ELEVENLABS_HELIOS_API_KEY']; H = {'xi-api-key': K}; API = 'https://api.elevenlabs.io'
D = os.path.dirname(os.path.abspath(__file__)); R = os.path.join(D, 'renders'); os.makedirs(R, exist_ok=True)
LOCK = threading.Lock()
def P(*a): return os.path.join(D, *a)
def log(rec):
    with LOCK:
        with open(P('calls.jsonl'), 'a') as f: f.write(json.dumps(rec, ensure_ascii=False) + '\n')

def post(*a, **k):
    for i in range(12):
        for f in (k.get('files') or {}).values():
            if hasattr(f, 'seek'): f.seek(0)
        r = requests.post(*a, **k)
        if r.status_code not in (429, 500, 502, 503, 504): return r
        time.sleep(10 + 10 * i)
    return r

INTRO, LINE, OUTRO = 6000, 6000, 4000
TOTAL = INTRO + 4 * LINE + OUTRO
NEG = ['pop', 'drums', 'synth', 'choir', 'male voice', 'rap', 'electronic', 'musical theatre belting']
LINE_STY = ['solo operatic soprano', 'bel canto', 'Italian diction', 'classical orchestra accompaniment']
def era(a): return 'Mozart-era classical opera aria' if 'Da Ponte' in a['librettist'] else '19th-century Italian bel canto opera aria'
def line_chunk(i, text):
    return {'text': f'[Aria line {i+1}]\n{text}', 'duration_ms': LINE, 'positive_styles': LINE_STY, 'negative_styles': NEG, 'context_adherence': 'high'}
def plan(a, lines):
    ch = [{'text': '[Instrumental Intro]\n{orchestra only, the soprano is silent}', 'duration_ms': INTRO,
           'positive_styles': [era(a), 'instrumental', 'chamber orchestra', 'strings and woodwinds', 'Andante', 'expressive, longing'],
           'negative_styles': NEG + ['vocals', 'singing', 'humming', 'vocalise', 'soprano']}]
    ch += [line_chunk(i, l) for i, l in enumerate(lines)]
    ch.append({'text': '[Outro]', 'duration_ms': OUTRO, 'positive_styles': ['orchestra closes the phrase', 'soft cadence'], 'negative_styles': NEG})
    return {'chunks': ch}

def parse_multipart(r, out_audio):
    msg = email.message_from_bytes(b'Content-Type: ' + r.headers['content-type'].encode() + b'\r\n\r\n' + r.content)
    meta = {}
    for part in msg.walk():
        t = part.get_content_type()
        if t == 'application/json': meta = json.loads(part.get_payload(decode=True))
        elif t.startswith('audio/'): open(out_audio, 'wb').write(part.get_payload(decode=True))
    return meta

def compose(pl, name, store=False, seed=None):
    if os.path.exists(os.path.join(R, name + '.json')): return json.load(open(os.path.join(R, name + '.json')))
    body = {'composition_plan': pl, 'model_id': 'music_v2_5', 'with_timestamps': True}
    if store: body['store_for_inpainting'] = True
    if seed is not None: body['seed'] = seed
    json.dump(pl, open(os.path.join(R, 'plan_' + name + '.json'), 'w'), ensure_ascii=False, indent=1)
    t = time.time()
    r = post(API + '/v1/music/detailed?output_format=mp3_44100_192', headers=H, json=body, timeout=900)
    hdr = {k: v for k, v in r.headers.items() if k.lower() not in ('set-cookie',) and ('id' in k.lower() or 'cost' in k.lower() or 'count' in k.lower() or 'char' in k.lower())}
    log({'t': time.time(), 'kind': 'compose', 'name': name, 'status': r.status_code, 'secs': round(time.time() - t, 1), 'headers': hdr, 'store': store, 'seed': seed})
    if r.status_code != 200:
        print('FAIL', name, r.status_code, r.text[:600], flush=True); return None
    m = parse_multipart(r, os.path.join(R, name + '.mp3'))
    m['song_id'] = r.headers.get('song-id'); m['_secs'] = round(time.time() - t, 1); m['_headers'] = hdr; m['_seed'] = seed
    json.dump(m, open(os.path.join(R, name + '.json'), 'w'), ensure_ascii=False, indent=1)
    print(name, 'ok', m['_secs'], 's', m['song_id'], hdr, flush=True)
    return m

def sub():
    r = requests.get(API + '/v1/user/subscription', headers=H, timeout=60)
    d = r.json(); out = {k: d.get(k) for k in ('tier', 'character_count', 'character_limit', 'next_character_count_reset_unix', 'status')}
    out['t'] = time.time(); log({'kind': 'sub', **out}); print(json.dumps(out)); return out

def load():
    arias = {a['aria_no']: a for a in json.load(open(P('arias.json')))}
    cases = [json.loads(l) for l in open(P('cases.jsonl')) if l.strip()]
    return arias, cases

def scribe(path, outname, model='scribe_v2'):
    if os.path.exists(outname): return json.load(open(outname))
    with open(path, 'rb') as f:
        r = post(API + '/v1/speech-to-text', headers=H, files={'file': f}, data={'model_id': model, 'language_code': 'it', 'timestamps_granularity': 'word', 'tag_audio_events': 'false'}, timeout=900)
    log({'t': time.time(), 'kind': 'scribe', 'name': os.path.basename(path), 'status': r.status_code})
    if r.status_code != 200:
        print('scribe fail', path, r.status_code, r.text[:300], flush=True); return None
    d = r.json(); d['_model'] = model; json.dump(d, open(outname, 'w'), ensure_ascii=False); return d

if __name__ == '__main__':
    step = sys.argv[1]; only = sys.argv[2:]  # optional case/aria filters
    arias, cases = load()
    if step == 'sub': sub()
    elif step == 'orig':
        todo = [a for a in arias.values() if not only or a['id'] in only]
        with ThreadPoolExecutor(4) as ex:
            list(ex.map(lambda a: compose(plan(a, a['lines']), f"orig_{a['aria_no']:02d}", store=True, seed=a['seed']), todo))
    elif step == 'inpaint':
        todo = [c for c in cases if not only or c['case_id'] in only]
        def go(c):
            a = arias[c['aria_no']]; om = json.load(open(os.path.join(R, f"orig_{a['aria_no']:02d}.json"))); src = om['song_id']
            s, e = c['edit_start_ms'], c['edit_end_ms']
            pl = {'chunks': [{'song_id': src, 'range': {'start_ms': 0, 'end_ms': s}}, line_chunk(c['line_idx'], c['wrong_line']),
                             {'song_id': src, 'range': {'start_ms': e, 'end_ms': TOTAL}}]}
            return compose(pl, 'inp_' + c['case_id'])
        with ThreadPoolExecutor(4) as ex: list(ex.map(go, todo))
    elif step == 'rerender':
        todo = [c for c in cases if not only or c['case_id'] in only]
        def go(c):
            a = arias[c['aria_no']]; lines = list(a['lines']); lines[c['line_idx']] = c['wrong_line']
            return compose(plan(a, lines), 'rr_' + c['case_id'], seed=a['seed'])
        with ThreadPoolExecutor(4) as ex: list(ex.map(go, todo))
    elif step == 'scribe':
        C = P('clips'); S = P('scribe'); os.makedirs(S, exist_ok=True)
        files = sorted(f for f in os.listdir(C) if f.endswith('.wav'))
        with ThreadPoolExecutor(4) as ex:
            list(ex.map(lambda f: scribe(os.path.join(C, f), os.path.join(S, f[:-4] + '.json')), files))
        print('scribed', len(os.listdir(S)))
