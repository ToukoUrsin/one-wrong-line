# One Wrong Line

A behind-the-scenes film of how AI agents (Claude), directed by Touko Ursin, built the opera game The Prompter in one night, and the four-step method behind its one trick: Eleven Music re-sings a single wrong line inside a finished aria.

- Film and every number with its source: https://hk-season-2-bts.fly.dev
- The game: https://hk-season-2.fly.dev (code: github.com/ToukoUrsin/prompter)

## The film

It opens on a miss in the live game (the Countess sings "Where are my socks" inside Mozart), then two more wrong lines, then the title, Touko Ursin's direction (his voice memo, the agents' first game Runo, the note that made them drop it, and what the lead agent started after it, from its session log: `film/data/after_note.json`), how the game plays (a real hit in Act IV, two slips in a row in Act I (each slip in a row gets a worse wrong line, up to three), and the cues timed with ElevenLabs Forced Alignment), the four steps below on the real files and sounds, Eleven Music's filter refusing Act III and two re-rendered Act III lines in the game, and last the game's Encore: Touko's own memo line, "and see what we could win", in his voice, then typed into the game and sung by the Countess, applause and the curtain. About 3:13.

## The method, as the film shows it

1. **Compose the aria once, and keep it editable.** `POST /v1/music/detailed` with `model_id: music_v2_5`, a composition plan (a 6,000 ms intro, then one 5,000 ms chunk per line of a public-domain libretto) and `store_for_inpainting: true`.
2. **Ask for one line again, keep the rest.** A plan of three chunks: the stored song from 0 to 6.0 s, 5.0 s of new words, the stored song from 11.0 to 51.0 s (`plan_w00_t1_k1.json`, the first wrong line of the night, "Dove sono i miei calzini?", answered in 3.7 s).
3. **Let Scribe listen.** Each take goes through ElevenLabs Scribe; a take is kept only if Scribe hears at least 60% of the wrong line's words. The film plays two takes of "Vorrei un gelato...": take 1 was heard as "povero io un gelo de frisi e" (33%, thrown away), take 2 as "vorrei un gelato e" (100%, kept). 257 of 264 wrong lines are in the game.
4. **Switch on the beat.** The game plays the original recording and, on a miss, crossfades to the wrong take in 40 ms on the line's downbeat and back when the line ends (`web/game.js` line 67 in the game repo). A re-sung take drifts from the original just before the line (0 of 30 below), and this is why that part of the take is never played. The same test found a cost: at the switch-in, the level step was larger for inpainted takes (1.78 dB mean) than for full re-renders (0.59 dB), so the game loudness-matches each take on the second before the switch (game repo `numbers.json`). The film plays the same 2.5 s before the line from the original (`web/audio/act2/orig.mp3`) and from the raw take (`content-raw/act2/w04_t2_k2.mp3`), then the switch in the game.

## The measured numbers

Every number in the film, on the site and here is in [numbers.json](numbers.json) with its source; `film/check.mjs` fails the build if a number on screen is not there or in a verbatim excerpt of `film/data`.

- **21 of 30 on the pre-registered measure (27 of 30 just after the line, 0 of 30 just before it).** The one test before building: re-sing one line (step 2) vs sing the whole song again with one line changed, 30 cases fixed in git first. On the primary measure (log-mel correlation over all the kept music) re-singing one line was closer in 21 of 30 (0.9745 vs 0.9595, 95% CI of the paired difference [0.0061, 0.0242]). Just after the changed line it won 27 of 30; just before it, it lost all 30. Files in [proof/baseline](proof/baseline): `RESULT.md`, `stats.json`, `cases.jsonl`. The git history of that test folder is the branch [`prereg`](../../tree/prereg) of this repo: `cases.jsonl` (blob 53de8f99) committed in d60db08 at 19:48:43 UTC, before any generation; results in dc54756 at 19:59:00 (`git log prereg`). The game repo carries the same test as `proof/inpaint-vs-rerender`; its own history starts at 20:36, when the game code was first committed.
- **Act III: 54 refusals.** Eleven Music answered 54 inpainting requests on the Act III recording (Verdi and Piave, 1853, public domain) with status 400 `copyrighted_material_detected` between 20:10:04 and 20:13:00 UTC. The way round was a same-seed re-render of the whole act with the new line; 38 of the 46 Act III wrong lines in the game are made that way (a re-render's music around the line is close to the original, not identical). Across the game, 208 of the 257 kept wrong lines are inpainted and 49 are re-rendered (`film/data/takes.json`). Rows: `film/data/act3_calls.json` (the 400 rows of the night's Eleven Music call log) and `film/data/act3_refusals.json` (the 29 distinct response bodies in the session log; several refusals share a body). A single retry of one refused request on 7 Dec was accepted, so the filter is not fixed.
- **The night.** 16:40 to 01:37 UTC, 4,854 lead tool calls (`jq '[.[]|select(.[1]!="Poll")]|length' film/data/timeline.json`), 69 subagents, 15 memory resets (`jq length film/data/resets.json`).
- **Encore, live, after the build.** On 7 Dec (03:36, 03:49 and 03:51 UTC) a line from Touko's memo was typed into the game's Encore (POST `/api/encore`), in three slightly different spellings ("see what we could win", "and see what we could win", "And see what we could win."). Scribe heard the first two as "See what we could have been." and "and see what we could be."; the third sang "And see what we could win." The film plays the third and says on screen that Scribe misheard the first two. Anyone can try it on the game's Encore screen.

## Human direction and what the agents did

Touko Ursin gave the direction: a voice memo on 1 Dec 2026 ("A pipeline for attending all online hackathons in the world. … our library of hackathon projects that have won to set kind of the expectation … just submit to every single online hackathon and see what we could win.", as ElevenLabs Scribe heard it; two clips of it are in the film), a 33-word note at 18:52 UTC on 6 Dec that made the agents drop their first game and rework the idea, and his hackathon framework (PLAYBOOK.md), one line of which is quoted in the film. The agents (Claude) chose the idea, wrote the code, the wrong lines and the prompts, ran the test, built and deployed the game, and made this film. The AI judge agents that scored the work during the build are Claude subagents, not people.

## How the film is made

```
tools/extract.py    session log + game files -> film/data/*.json (scrubbed: no paths, keys or names)
tools/refusals.py   one session-log row -> film/data/act3_refusals.json
tools/wave.py       audio file -> waveform strip (PNG) for the film
film/build.mjs      film/data + numbers.json -> HyperFrames project (12 scenes, cues.json, onscreen.json)
film/check.mjs      fails if any number on screen is not in numbers.json or a verbatim excerpt of film/data
tools/mix.py        cues.json -> one 48 kHz stereo mix, loudness-normalised cues, room-tone bed, true peak under -1 dBTP
hyperframes render  -> film.mp4 (1920x1080, 30 fps)
tools/site.mjs      numbers.json -> site/index.html and site/numbers.json (served by nginx on Fly)
```

Game footage is captured from the live game in its film mode (`?film=1`: the real game on a virtual clock, silent, logging every sound it plays); the game repo's `tools/filmaudio.py` rebuilds the sound from that log with the same files and crossfades. Machine paths to the private inputs go in `film/sources.json`.

## What is real, what is made, what is simulated

- **Real:** the game footage, every sung take you hear (the files the game plays, from logged Eleven Music calls), the waveforms (drawn from those files), the request bodies, error messages, log rows and timestamps, Touko Ursin's voice memo and note, the Encore try (a live call to the deployed game).
- **Made for the film:** layout, type, the step diagrams, the mix, and the score under the cards (one Eleven Music instrumental generated for this film; request in `film/score.json`). The narration: an ElevenLabs text-to-speech voice (premade voice, `eleven_multilingual_v2`) reading a script written for this film; script and settings in `film/vo.json`, made with `tools/vo.py`, labelled on screen as an AI voice. Whispers, applause and room tone: ElevenLabs Sound Effects. No generated video.
- **Simulated:** nothing.

## Limits

- The session log itself is private (it holds keys and account data), so `tools/extract.py` cannot be re-run by others; its scrubbed output is in `film/data`.
- Scribe's reading of sung words varies between passes; the Encore's first two tries show it.
- No person listened to the game's final mix during the build; the AI judge agents scored its sound 6 of 10 five times, and Act I's music file is the same blob (36fdbbcc) in all 15 tags of the game.

Built by Touko Ursin with AI agents (Claude). MIT licence.
