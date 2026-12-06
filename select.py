"""Fixed-seed pick of 10 arias from pool.json and 3 of 4 lines per aria. Run before any generation."""
import json, random, sys, os
D = os.path.dirname(os.path.abspath(__file__))
SEED = 20261206
pool = json.load(open(os.path.join(D, 'pool.json')))
rng = random.Random(SEED)
arias = rng.sample(pool, 10)
sel = []
for k, a in enumerate(arias):
    idx = sorted(rng.sample(range(4), 3))
    sel.append({'aria_no': k, 'id': a['id'], 'lines_idx': idx})
print(json.dumps(sel))
