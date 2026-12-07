#!/usr/bin/env python3
"""Pull the real text the film shows out of the private sources into film/data/*.json.
Usage: extract.py LEAD_LOG F1_DIR GAME_REPO MEMO_SCRIBE_JSON RESETS_TABLE OUT_DIR
The lead log holds keys and account data: only short, scrubbed excerpts leave it."""
import json, sys, re, os
LS, F1, GAME, MEMO, RT, OUT = sys.argv[1:7]
BAN = re.compile(r'helios|hsec|token|secret|passw|api[_-]?key|@|bearer|authorization|cookie|veikka|marc|samu|victor|kip|jakub|ursin|touko|/home/|/bulk|oy\b', re.I)
REDACT = re.compile(r'~/\S*|\S*127\.0\.0\.1\S*|\S*localhost:\d+\S*|sks190\S*|\S*-home-ubuntu\S*|\S*/tmp/claude\S*|helios\S*|hsec\S*|\S*/home/\S*|\S*/bulk\S*|\S*@\S*|[\w.-]*secret\w*|\btoken=\S*', re.I)
def clean(s, n=88):
    s = REDACT.sub('[…]', ' '.join(str(s).split()))
    return s[:n] + ('…' if len(s) > n else '')
def arg(name, inp):
    if name == 'Bash': return '$ ' + (inp.get('command') or '').split('\n')[0]
    if name in ('Read', 'Write', 'Edit'): return name.lower() + ' ' + os.path.basename(inp.get('file_path') or '')
    if name == 'REPL': return 'js: ' + (inp.get('description') or (inp.get('code') or '').strip().split('\n')[0])
    if name == 'Agent': return 'agent: ' + (inp.get('description') or '')
    if name.startswith('mcp__'): return name.split('__')[-1].replace('_', ' ') + ' ' + (inp.get('url') or '')
    return name
log = []
with open(LS) as f:
    for i, l in enumerate(f, 1):
        try: o = json.loads(l)
        except Exception: continue
        if o.get('type') != 'assistant': continue
        for x in (o.get('message') or {}).get('content') or []:
            if isinstance(x, dict) and x.get('type') == 'tool_use' and x['name'] != 'Poll':
                a = clean(arg(x['name'], x.get('input') or {}))
                if BAN.search(a) or len(a) < 6: continue
                log.append({'line': i, 't': o['timestamp'][11:19], 'tool': x['name'], 'a': a})
json.dump(log, open(f'{OUT}/log.json', 'w'), ensure_ascii=False)
# 150 ideas
ideas = []
for l in open(f'{F1}/ideas.md'):
    m = re.match(r'^(\d+)\. \[(\d)\] (.+?) — (.+?) → (.+)$', l.strip())
    if m: ideas.append({'n': int(m[1]), 'lens': int(m[2]), 'title': m[3], 'fate': 'kept' if m[5].startswith('K') else ('struck' if m[5].startswith('struck') else 'not kept'), 'to': m[5][:40]})
json.dump(ideas, open(f'{OUT}/ideas.json', 'w'), ensure_ascii=False)
# every wrong take in the game
takes = []
for a in range(1, 7):
    d = json.load(open(f'{GAME}/web/data/act{a}.json'))
    for L in d['lines']:
        for t in L.get('takes') or []:
            if not t: continue
            takes.append({'act': a, 'line': L['i'], 'orig': L.get('it'), 'it': t.get('it'), 'en': t.get('en'), 'kind': t.get('kind'), 'recall': t.get('scribe_recall'), 'heard': t.get('scribe_heard')})
json.dump(takes, open(f'{OUT}/takes.json', 'w'), ensure_ascii=False)
# memo words
mw = [w for w in json.load(open(MEMO))['words'] if w.get('type') == 'word']
clips = []
for a, b in ((46.98, 52.30), (61.96, 64.38)):
    clips.append({'from': a, 'to': b, 'words': [{'w': w['text'], 's': round(w['start'] - a, 3), 'e': round(w['end'] - a, 3)} for w in mw if w['start'] >= a - 0.05 and w['end'] <= b + 0.05]})
json.dump(clips, open(f'{OUT}/memo_words.json', 'w'), ensure_ascii=False)
# resets
rt = json.load(open(RT))
json.dump([{'n': r['n'], 'life': r['n'] + 1, 'ts': r['ts'][11:19], 'pre': r['preTokens'], 'post': r['postTokens'], 'work': clean(r['current_work'], 160), 'next': clean(r['next_step'], 160)} for r in rt], open(f'{OUT}/resets.json', 'w'), ensure_ascii=False)
print(len(log), len(ideas), len(takes), [len(c['words']) for c in clips], len(rt))
