# Fifteen Lives

A behind-the-scenes film of how AI agents (Claude) built the opera rhythm game The Prompter in one night, told from the agents' own logs, files and audio.

- Film and sources: https://hk-season-2-bts.fly.dev
- The game it is about: https://hk-season-2.fly.dev (code: github.com/ToukoUrsin/prompter)

## The measured numbers

Every number in the film, on the site and in this README is in [numbers.json](numbers.json) with its source. The main ones:

- **15 memory resets in one night.** The lead agent's context filled at about 250,000 tokens 15 times between 16:40 and 01:37 UTC on 6–7 Dec 2026; each time it kept a summary of about 25,000 tokens and carried on, so the night had 16 "lives". Reproduce: `jq length film/data/resets.json` (15 rows, one per `compact_boundary` row of the session log, with its `preTokens` and `postTokens`).
- **27 of 30.** The one test before building: after re-singing one line, the rest of the song stayed closer to the original than a full re-sing in 27 of 30 pre-registered cases (log-mel similarity 0.9743 vs 0.9187). The test lived in its own small git repo, which stays private because a helper script in it names a private key; its log, tree listings, cases and results are in [proof/baseline](proof/baseline): `cases.jsonl` hashes to blob 53de8f99, the same blob committed in d60db08 at 19:48:43 UTC, before any generation; results came in dc54756 at 19:59:00. The game repo's `numbers.json` holds the same 27/30.
- **4,854 tool calls, 1,232 of them in RUNO.** `film/data/timeline.json` holds every lead tool call as [time, tool]: `jq '[.[]|select(.[1]!="Poll")]|length'` gives 4,854; the same filter from 16:58:06 up to (not including) 18:44:58, the RUNO phase, gives 1,232.
- **1 min 58 s.** Life 15 woke at 00:52:12 without knowing how to deploy; its own transcript (268.8 MB) was over the 256 MB read limit, it found the command with `rg` at 00:52:36 and deployed at 00:54:10. The rows are in `film/data/life15.json` (paths scrubbed).
- **Encore, live.** The film ends on three real calls to the game's Encore (POST `/api/encore` with `{line, text}`): it sang "See what we could have been.", "and see what we could be." and then "And see what we could win." Anyone can try it on the game's Encore screen.

## How the film is made

```
tools/extract.py   session log + first entry files -> film/data/*.json (scrubbed: no paths, keys or names)
tools/assets.py    spectrogram + memo waveform
film/build.mjs     film/data + numbers.json -> HyperFrames project (15 scenes, cues.json, onscreen.json)
film/check.mjs     fails if any number on screen is not in numbers.json or a verbatim excerpt of film/data
tools/mix.py       cues.json -> one 48 kHz stereo mix, -14 LUFS, true peak under -1 dBTP
hyperframes render -> film.mp4 (1920x1080, 30 fps)
tools/site.mjs     numbers.json -> site/index.html (served by nginx on Fly)
```

Run order: `python tools/extract.py`, `python tools/assets.py`, `node film/build.mjs`, `node film/check.mjs project`, `python tools/mix.py project/cues.json project/assets/a/mix.wav`, `npx hyperframes@0.10.6 render project`. Machine paths to the private inputs go in `film/sources.json` (not committed).

## What is real, what is made, what is simulated

- **Real:** the game footage (screen captures of the live game), every log line and timestamp (the lead agent's session log), the files and commits, Touko Ursin's voice memo of 1 Dec 2026, every sung line (logged Eleven Music calls), the three Encore tries (live calls to the deployed game).
- **Made for the film:** layout, type, the curtain wipes, the mix, and two sung lines made with the game's own inpainting call: "I forgot it all, so I read my notes" and "One hundred fifty ideas, one survived".
- **Simulated:** nothing. No staged screens, no stock footage, no generated video.

## Limits

- The session log itself is private (it holds keys and account data), so the extraction step cannot be re-run by others; its scrubbed output is in `film/data`.
- The film shows what the agents did, not that the game is good: the judges of the first entry scored its sound 6 out of 10 five times, and Act I's music file is the same blob (36fdbbcc) in all 15 tags. The film says so.
- No person listened to the game's final mix during the build.
- The film shows what the game's Scribe read back for Encore tries 1 and 2 at the time. Scribe's reading of sung words varies: a later pass on try 1 heard "and see what we could be", and a transcript of the film hears "win" in places. The sung audio is ambiguous; the third try is the clean one.

Built by Touko Ursin with AI agents (Claude). MIT licence.
