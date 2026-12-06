# Stage-3 baseline: The Prompter (Eleven Music inpainting vs same-seed full re-render)

## Verdict
**METHOD WINS on the pre-registered primary metric.** Kept-region log-mel correlation with the original was 0.9745 for inpainting and 0.9595 for the same-seed re-render. Paired difference +0.0150, bootstrap 95% CI [0.0061, 0.0242] (10,000 resamples, n = 30). Inpainting won 21 of 30 cases. The win is real but narrow and depends on the metric. Read the caveats: the re-render matches the original better *before* the edited line (30/30), inpainting matches it better *after* the line (27/30), and on mean absolute log-mel distance (dB) there is no significant difference.

## What ran (all of it, nothing else)
- **Cases, fixed before any generation.** A pool of 16 four-line soprano aria openings (pool.json). pick_cases.py (seed 20261206) drew 10 arias and 3 of the 4 lines in each, giving 30 cases. Every line was checked against a public-domain libretto text: it.wikisource for Figaro, Don Giovanni, La traviata and Casta Diva, and the opera-arias.com libretto pages for Così fan tutte and Rigoletto. The Italian wrong lines were written to the same metric syllable count (synalepha counted, tronco +1) and their English given. cases.jsonl was committed to a local git repo in this folder *before* the first render: commit d60db08, 2026-12-06T19:48:43Z, sha256 28861fc8…ecfc1. The first render was at about 19:49Z. select.py was later renamed to pick_cases.py (it shadowed the stdlib `select` on the analysis machine). Content unchanged.
- **Originals (10).** POST /v1/music/detailed, model music_v2_5, mp3_44100_192, store_for_inpainting=true, seed 1000+aria_no. The composition plan is the spike's orig2 layout: 6 s instrumental intro, 4 line sections of 6 s (one per line, context_adherence high), 4 s outro, 34.0 s in total. The era style is "Mozart-era classical opera aria" (Da Ponte) or "19th-century Italian bel canto opera aria".
- **Method (30).** An inpainting plan: AudioRef [0, s), one generation chunk with the wrong line (same header and styles as the original line section), then AudioRef [e, 34000). The range is exactly the line's plan section (s = 6000 + 6000·i, e = s + 6000), so it is on the 40 ms grid.
- **Baseline (30).** The same composition plan, the same seed (the API does take `seed`), with only that line's lyric changed. Full re-render.
- **Game use.** Equal-power 40 ms crossfade from the original to the alternative at s and back at e. Every render came back exactly 34.000 s long (length difference 0 ms in all 60).
- **Scribe.** scribe_v2 (it) on the edited range [s, e] of the inpainted take, the re-render and the original (90 clips, 16 kHz mono).
- **Analysis.** analyze.py ran on a drun remote machine (librosa: log-mel 128 bands, n_fft 2048, hop 512; onset strength at a 5 ms hop, lag searched within ±250 ms). The bootstrap is 10,000 paired resamples (numpy seed 12345).
- **Calls.** 70 compose calls (0 failed), 90 Scribe calls, and subscription reads. Everything is logged in calls.jsonl.
- **Credits.** Account character_count went from 5,747,344 to 5,851,631, so **104,287 credits** (an upper bound, because the account is shared). The cap was 450,000. A single 34 s render showed about 1.5–3.8k.

## Numbers (n = 30, mean (median); diff = inpainting − re-render)
| Metric | Inpainting | Same-seed re-render | Diff | Paired bootstrap 95% CI | Method wins |
|---|---|---|---|---|---|
| **PRIMARY: log-mel corr, kept regions** | 0.9745 (0.9732) | 0.9595 (0.9664) | 0.0150 | [0.0061, 0.0242] | 21/30 |
| log-mel corr, kept region before the line | 0.9755 (0.9745) | 0.9960 (0.9957) | -0.0205 | [-0.0216, -0.0191] | 0/30 |
| log-mel corr, kept region after the line | 0.9743 (0.9735) | 0.9187 (0.9186) | 0.0555 | [0.0423, 0.0687] | 27/30 |
| log-mel corr, 1 s each side of the switches | 0.9694 (0.9701) | 0.9488 (0.9484) | 0.0206 | [0.0115, 0.0299] | 22/30 |
| mean abs log-mel diff, kept (dB, lower better) | 3.704 (3.698) | 3.565 (3.229) | 0.139 | [-0.505, 0.774] | 12/30 |
| onset-envelope lag, max abs of pre/post (ms) | 1.66 (0.00) | 3.66 (0.00) | -2.00 | [-9.98, 2.99] | 2/30 (22 ties) |
| excess level step at switch-in (dB, 50 ms) | 1.78 (1.55) | 0.59 (0.47) | 1.19 | [0.70, 1.74] | 4/30 |
| excess level step at switch-out (dB, 50 ms) | 1.61 (1.25) | 2.77 (1.31) | -1.16 | [-2.46, -0.03] | 15/30 |
| kept-region level diff vs original (dB) | 0.07 (-0.00) | 0.21 (0.07) | -0.14 | [-0.43, 0.07] | n/a |
| Scribe: wrong-line words recovered (in-order recall) | 0.616 (0.690) | 0.584 (0.600) | 0.032 | [-0.098, 0.180] | 10/30 (7 ties) |
| Scribe: wrong-line word accuracy (1−WER) | 0.544 (0.633) | 0.491 (0.600) | 0.053 | [-0.132, 0.267] | 10/30 (7 ties) |
| Scribe: original-line words still heard (lower better) | 0.355 (0.400) | 0.330 (0.400) | 0.026 | [-0.047, 0.105] | 6/30 (15 ties) |

The excess level step is |step in the game path − step in the original at the same instant|. A step is the RMS in 50 ms after the 40 ms crossfade minus the RMS in the 50 ms before.

Other measured numbers:
- Onset-envelope peak correlation against the original. Before the line: inpainting 0.81, re-render 0.99. After the line: inpainting 0.74, re-render 0.57.
- Onset lag was 0 ms (±5 ms, one hop) in 28/30 inpainted and 29/30 re-rendered takes. The exceptions were inpainting 25 ms (giovanni_nonmidir_L1) and re-render 105 ms (cosi_scoglio_L4). So the same-seed re-render did **not** drift in tempo. Its after-line music is a different performance on the same grid.
- Wrong line fully recovered by Scribe: inpainting 7/30, re-render 7/30. At least 75% of words recovered: 14/30 vs 11/30. For reference, Scribe recovered the *original* line fully on only 6/30 original clips (mean recall 0.58). Scribe on sung Italian is a noisy judge.
- Primary metric by line position. Line 1: inpainting 0.975 vs 0.924 (7/7 wins). Line 2: 0.975 vs 0.954 (8/8). Line 3: 0.975 vs 0.972 (4/6). Line 4: 0.974 vs 0.984 (2/9). The re-render wins when the edited line is the last one, because then the kept region is mostly the pre-line part, which a same-seed re-render reproduces almost exactly.

## Honest caveats
1. **The win comes from the region after the line only, and it is metric-dependent.** Inpainting re-decodes the whole song, so its kept music sits at a ceiling of about 0.975 log-mel correlation, not 1.0. The same-seed re-render is almost identical before the line (0.996) and is a different performance after it (0.919). The pooled kept-region correlation tips to inpainting (+0.015, CI excludes 0). The mean absolute log-mel distance in dB does not (+0.14 dB, CI [−0.51, 0.77], 12/30). Log-mel correlation is also coarse: two different orchestral performances of the same plan still score about 0.92.
2. **For the game, what matters is near the switches, and there it is mixed.** The game plays the original outside [s, e], so kept-region fidelity only matters around the switch points. Near-seam correlation favours inpainting (+0.021, CI [0.0115, 0.0299], 22/30). The level step at switch-in is **worse** for inpainting (1.78 vs 0.59 dB, CI excludes 0, 4/30 wins), because the re-render is near-identical up to the line. The step at switch-out is better for inpainting (1.61 vs 2.77 dB, CI [-2.46, -0.03], which only just excludes 0). A practical hybrid (re-render for switch-in, inpainting for switch-out) was not tested.
3. **Wrong-line delivery is no better with inpainting** (recall 0.62 vs 0.58, CI includes 0). Both sing the wrong line fully, as Scribe hears it, only 7/30 times. Expect to screen 2–3 takes per line.
4. **The edit range is the plan section boundary, not the measured sung onset.** Vocals can spill across a section boundary, and both arms are treated the same way.
5. **Nobody has listened.** All numbers are signal proxies. Three game-path files per arm for listening are in gamepath/ (inp__ / rr__ for figaro_lhoperduta_L3, norma_casta_L2 and cosi_scoglio_L1).
6. The credit figure is a shared-account delta (an upper bound). The libretto check for Così and Rigoletto used opera-arias.com, not a scanned edition. One orthographic choice: Wikisource prints "Ah, forse è lui" (not "fors'è").

## Files
- cases.jsonl (pre-registered cases with sources), arias.json, pool.json, pick_cases.py
- el.py (API calls), analyze.py (metrics and bootstrap), calls.jsonl (call log)
- renders/ (70 mp3 plus metadata and plans), scribe/ (90 JSON), gamepath/ (6 mp3)
- metrics_audio.json, metrics_cases.json (per case, including Scribe text), stats.json
