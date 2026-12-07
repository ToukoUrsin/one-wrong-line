# Fifteen Lives

A behind-the-scenes film of how AI agents (Claude) built the opera rhythm game The Prompter in one night, told from the agents' own logs, files and audio.

- Film and sources: https://hk-season-2-bts.fly.dev
- The game it is about: https://hk-season-2.fly.dev (code: github.com/ToukoUrsin/prompter)

## The measured numbers

Every number in the film, on the site and in this README is in [numbers.json](numbers.json) with its source. The main ones:

- **15 memory resets in one night, 15 lives.** The lead agent's context filled at about 250,000 tokens 15 times between 16:40 and 01:37 UTC on 6–7 Dec 2026; each time it kept a summary of about 25,000 tokens and carried on from that note. The film counts each reset as the start of a life (LIFE 1 at 16:54 … LIFE 15 at 01:34); the first 14 minutes are the brief. Reproduce: `jq length film/data/resets.json` (15 rows, one per `compact_boundary` row of the session log, with its `preTokens` and `postTokens`). The film shows the same query run on the session log.
- **21 of 30 on the pre-registered measure (27 of 30 just after the line, 0 of 30 just before it).** The one test before building: re-sing one line with Eleven Music inpainting vs sing the whole song again, 30 cases fixed in git first. On the pre-registered primary measure (log-mel correlation over all the kept music) inpainting won 21 of 30 (0.9745 vs 0.9595, 95% CI of the paired difference [0.0061, 0.0242]). Just after the changed line it won 27 of 30; just before it, it lost all 30 (the full re-sing was closer). Mean dB distance showed no significant difference. Files in [proof/baseline](proof/baseline): `RESULT.md`, `stats.json`, `cases.jsonl` (blob 53de8f99, the blob committed in d60db08 at 19:48:43 UTC, before any generation; results in dc54756 at 19:59:00). The test repo stays private because a helper script names a private key; its log and tree listings are in that folder.
- **4,854 tool calls, 1,232 of them in RUNO.** `film/data/timeline.json` holds every lead tool call as [time, tool]: `jq '[.[]|select(.[1]!="Poll")]|length'` gives 4,854; the same filter from 16:58:06 up to (not including) 18:44:58, the RUNO phase, gives 1,232.
- **Under 2 minutes.** Life 14 woke at 00:52:12 without the deploy command in its note; its own transcript (268.8 MB) was over the 256 MB read limit, it found the command with `rg` at 00:52:36, and the deploy ran in the batch logged between 00:52:51 and 00:54:10. Rows in `film/data/life15.json` (paths scrubbed; the file name predates the renumbering).
- **Encore, live.** The film ends on three real calls to the game's Encore (POST `/api/encore` with `{line, text}`): it sang "See what we could have been.", "and see what we could be." and then "And see what we could win." Anyone can try it on the game's Encore screen (three tries per ten minutes, with a daily cap).

## How the film is made

```
tools/extract.py   session log + first entry files -> film/data/*.json (scrubbed: no paths, keys or names)
tools/assets.py    spectrogram + memo waveform
film/build.mjs     film/data + numbers.json -> HyperFrames project (15 scenes, cues.json, onscreen.json)
film/check.mjs     fails if any number on screen is not in numbers.json or a verbatim excerpt of film/data
tools/mix.py       cues.json -> one 48 kHz stereo mix: narration bus ducks music by 10 dB, room-tone bed, -14 LUFS, true peak under -1 dBTP
hyperframes render -> film.mp4 (1920x1080, 30 fps)
tools/site.mjs     numbers.json -> site/index.html (served by nginx on Fly)
```

Run order: `python tools/extract.py`, `python tools/assets.py`, `node film/build.mjs`, `node film/check.mjs project`, `python tools/mix.py project/cues.json project/assets/a/mix.wav`, `npx hyperframes@0.10.6 render project`. Machine paths to the private inputs go in `film/sources.json` (not committed).

## What is real, what is made, what is simulated

- **Real:** the game footage (screen captures of the live game), the terminal recordings (asciinema recordings of real commands on the real files, rendered with agg), every log line and timestamp (the lead agent's session log), the files and commits, Touko Ursin's voice memo of 1 Dec 2026 and his note, every sung take in the game (logged Eleven Music calls), the three Encore tries (live calls to the deployed game).
- **Made for the film with ElevenLabs:** the narrator's voice (text-to-speech, voice Brian, reading a script the agent wrote), the sung note "I forgot it all, so I read my notes" (the game's own inpainting call), the room tone (sound effects).
- **Made for the film otherwise:** layout, type, the curtain wipes, the mix (narration ducks the music; room tone under everything, so there is no digital silence).
- **Simulated:** nothing. No staged screens, no stock footage, no generated video.

## Limits

- The session log itself is private (it holds keys and account data), so the extraction step cannot be re-run by others; its scrubbed output is in `film/data`.
- The film shows what the agents did, not that the game is good: the AI judge agents (Claude subagents, not people) of the first entry scored its sound 6 out of 10 five times, and Act I's music file is the same blob (36fdbbcc) in all 15 tags. The film says so.
- No person listened to the game's final mix during the build.
- The film shows what the game's Scribe read back for Encore tries 1 and 2 at the time. Scribe's reading of sung words varies: a later pass on try 1 heard "and see what we could be", and a transcript of the film hears "win" in places. The sung audio is ambiguous; the third try is the clean one.

Built by Touko Ursin with AI agents (Claude). MIT licence.
