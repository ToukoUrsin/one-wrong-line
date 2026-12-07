"""refusals.py: pull the Act III refusals (Eleven Music 400 bodies) out of one session-log line.
usage: python refusals.py LOGLINE.json OUT.json
LOGLINE.json is the lead session-log row (2026-12-06T20:12:22Z) whose tool result holds gen.py's 'FAIL name 400 body' lines."""
import json, sys
l = json.loads(open(sys.argv[1]).read())
def walk(x):
    if isinstance(x, str):
        if 'FAIL' in x: yield x
    elif isinstance(x, dict):
        for v in x.values(): yield from walk(v)
    elif isinstance(x, list):
        for v in x: yield from walk(v)
out, seen = [], set()
for s in walk(l):
    for ln in s.split('\n'):
        if ln.startswith('FAIL ') and ' 400 ' in ln:
            name = ln.split()[1]; d = json.loads(ln.split(' 400 ', 1)[1])['detail']
            if d['request_id'] in seen: continue
            seen.add(d['request_id'])
            out.append({'name': name, 'status': 400, 'message': d['message'], 'status_text': d['status'], 'reason': d['data']['reason'], 'request_id': d['request_id']})
json.dump({'src': 'lead session log, tool result of the Act III wrong-line run at ' + l.get('timestamp', '') + ' (gen.py prints FAIL name status body)', 'act': 3, 'rows': out}, open(sys.argv[2], 'w'), indent=1)
print(len(out))
