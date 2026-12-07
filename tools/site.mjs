#!/usr/bin/env node
// site.mjs: writes site/index.html from numbers.json. The film is served from the same app at /film.mp4.
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const N = JSON.parse(fs.readFileSync(path.join(ROOT, 'numbers.json'), 'utf8'))
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const VIDEO = process.env.VIDEO_URL || ''
const REPO = 'https://github.com/ToukoUrsin/one-wrong-line'
const R7 = N.recipe
const rows = [
  ['Touko Ursin’s direction', 'voice memo of ' + N.memo.date + ' (' + N.memo.seconds + ' s, three clips in the film); his ' + N.note.words + '-word note at ' + N.note.sent_utc + ' UTC on 6 Dec; two lines of his hackathon framework (PLAYBOOK.md)', N.memo.src + '; ' + N.note.src],
  ['Step 1: compose once, keep it', R7.compose.endpoint + ', model ' + R7.compose.model + ', store_for_inpainting true; intro ' + R7.compose.intro_ms + ' ms, ' + R7.compose.lines + ' lines of ' + R7.compose.line_ms + ' ms; Act I is ' + R7.compose.act_s + ' s; words by ' + R7.compose.words, R7.compose.src],
  ['Step 2: one line again', 'keep ' + R7.inpaint.keep_a + ', sing ' + R7.inpaint.sing + ' (“' + N.socks.it + '”), keep ' + R7.inpaint.keep_b + '; answered in ' + N.socks.secs + ' s', R7.inpaint.src + '; ' + N.socks.src],
  ['The test before building', 'pre-registered measure (whole kept music): one line re-sung was closer in ' + N.baseline.primary + ' (log-mel ' + N.baseline.primary_with + ' vs ' + N.baseline.primary_without + ', 95% CI of the difference [' + N.baseline.primary_ci95.join(', ') + ']); just after the line ' + N.baseline.after + '; just before it ' + N.baseline.before_inp + ' (singing it all again was closer)', 'proof/baseline in the repo; history on branch prereg: cases.jsonl (blob 53de8f99) committed d60db08 19:48:43 UTC, results dc54756 19:59:00'],
  ['Step 3: Scribe gate', 'keep a take only if Scribe hears ' + R7.gate.rule_pct + '% of its words; “Vorrei un gelato...” take 1 heard “' + R7.gate.take1_heard + '” (' + R7.gate.take1_pct + ', thrown away), take 2 heard “' + R7.gate.take2_heard + '” (' + R7.gate.take2_pct + ', kept); ' + N.takes.show + ' wrong lines kept', R7.gate.src + '; ' + N.takes.src],
  ['Step 4: the switch', R7.switch.xf_ms + ' ms equal-power crossfade on the line’s downbeat, back when the line ends', R7.switch.src],
  ['Act III refusals', R7.act3.refused + ' requests refused with ' + R7.act3.reason + ', ' + R7.act3.first_utc + '–' + R7.act3.last_utc + ' UTC; ' + R7.act3.rerender + ' of ' + R7.act3.of + ' Act III wrong lines are same-seed re-renders', R7.act3.src],
  ['The night', N.session.show_start + '–' + N.session.show_end + ' UTC; ' + N.tool_calls.show + ' lead tool calls; ' + N.subagents.show + ' subagents; ' + N.resets.show + ' memory resets', N.tool_calls.src + '; ' + N.subagents.src + '; ' + N.resets.src],
  ['Film score', N.film_ai.score, 'film/score.json'],
  ['Narration', N.film_ai.narration, 'film/vo.json; tools/vo.py'],
  ['Sound effects', 'whispers, applause and room tone: ' + N.film_ai.roomtone, 'the game’s web/audio/sfx; ' + N.film_ai.applause],
  ['Encore, three live tries', N.encore.tries.map(t => t.utc + ' UTC heard “' + t.heard + '” (' + t.sung_s + ' s)').join('; ') + '; the film shows the third', N.encore.src],
]
const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>One Wrong Line: how AI agents built an opera game, step by step</title>
<meta name="description" content="How AI agents (Claude), directed by Touko Ursin, built an opera game where Eleven Music re-sings one wrong line: the recipe, from real captures, logs and audio.">
<style>
@font-face{font-family:Garamond;src:url(garamond.woff2) format("woff2")}
body{margin:0;background:#F2EADB;color:#1D1915;font:19px/1.55 Garamond,Georgia,serif}
main{max-width:980px;margin:0 auto;padding:48px 22px 80px}
h1{font-size:64px;line-height:1;margin:0 0 10px;font-weight:500}
.sub{font-style:italic;color:#8E1F2B;font-size:24px;margin:0 0 28px}
video{width:100%;background:#000;border-radius:6px}
a{color:#8E1F2B}
.links{margin:14px 0 34px;font-family:ui-monospace,Menlo,monospace;font-size:15px}
table{border-collapse:collapse;width:100%;font-size:16px}td{border-top:1px solid #d8cdb9;padding:8px 6px;vertical-align:top;overflow-wrap:anywhere}
td:first-child{width:24%;font-weight:600}td:last-child{font-family:ui-monospace,Menlo,monospace;font-size:12px;color:#6E655B;width:30%}
h2{font-size:30px;font-weight:500;margin:44px 0 8px}
</style></head><body><main>
<h1>One Wrong Line</h1>
<p class="sub">The making of The Prompter: built in one night by AI agents (Claude), directed by Touko Ursin.</p>
<video controls preload="metadata" playsinline poster="poster.jpg" src="${VIDEO || 'film.mp4'}"></video>
<p class="links">Download the film: <a href="film.mp4" download>film.mp4</a> · Play the game: <a href="https://hk-season-2.fly.dev">hk-season-2.fly.dev</a> · Code and data: <a href="${REPO}">${REPO.replace('https://', '')}</a> · <a href="numbers.json">numbers.json</a></p>
<p>The Prompter is a browser game about an opera singer who forgets her lines: you whisper each line to her one beat early, and when you miss, she sings a wrong line instead. The wrong lines are Eleven Music inpainting: the stored aria is kept, and only that one line is sung again with new words. On 6 December 2026 AI agents (Claude) built it in one night, from Touko Ursin's voice memo, note and hackathon framework. This film shows the method as four steps you can reuse, the night Eleven Music's filter refused Act III, and the game's Encore, where the player writes the wrong line: here, Touko's own memo line, sung back to him.</p>
<h2>Every number, with its source</h2>
<table>${rows.map(r => '<tr><td>' + esc(r[0]) + '</td><td>' + esc(r[1]) + '</td><td>' + esc(r[2]) + '</td></tr>').join('')}</table>
<h2>What is real, what is not</h2>
<p>Real: the game footage (captured from the live game, its sound rebuilt from the game's own sound log), every sung take you hear (logged Eleven Music calls, the files the game plays), the waveforms (drawn from those audio files), the request bodies, log lines, error messages and timestamps, Touko Ursin's voice memo and note, and the Encore try (a live call to the game). Made for this film: layout, type, the step diagrams, the mix and the score under the cards (one Eleven Music instrumental made for this film). The narrator is an ElevenLabs text-to-speech voice reading a script written for this film (film/vo.json), labelled on screen as an AI voice. Whispers, applause and room tone are ElevenLabs Sound Effects. No generated video. The AI judge agents that scored our work during the build are Claude subagents, not people; no person listened to the game's final mix during the build.</p>
<p>Built by ${N.team.name} with AI agents (Claude).</p>
</main></body></html>`
fs.mkdirSync(path.join(ROOT, 'site'), { recursive: true })
fs.writeFileSync(path.join(ROOT, 'site', 'index.html'), html)
fs.copyFileSync(path.join(ROOT, 'numbers.json'), path.join(ROOT, 'site', 'numbers.json'))
console.log('site/index.html', html.length)
