#!/usr/bin/env node
// site.mjs: writes site/index.html from numbers.json. The film is served from the same app at /film.mp4.
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const N = JSON.parse(fs.readFileSync(path.join(ROOT, 'numbers.json'), 'utf8'))
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const VIDEO = process.env.VIDEO_URL || ''
const rows = [
  ['Memory resets of the lead agent in one night', N.resets.show + ' (' + N.resets.lives + ' lives), ' + N.session.show_start + '–' + N.session.show_end + ' UTC', N.resets.src],
  ['Tokens at each reset / kept after it', N.resets.show_trigger + ' / ' + N.resets.show_kept, 'compact_boundary rows (preTokens ' + N.resets.at_tokens_min + '–' + N.resets.at_tokens_max + ', postTokens ' + N.resets.kept_tokens_min + '–' + N.resets.kept_tokens_max + ')'],
  ['Lead agent tool calls', N.tool_calls.show + ' in ' + N.tool_calls.minutes + ' min', 'film/data/timeline.json: rows that are not Poll waits'],
  ['Subagents started by the lead', N.subagents.show, N.subagents.src],
  ['RUNO (lives 2–5)', N.runo.show_calls + ' tool calls in ' + N.runo.show_min + ' min; judges ' + N.runo.judges_r1.join(' and ') + '; dropped ' + N.runo.dropped_utc, 'film/data/timeline.json rows from 16:58:06 up to (not including) 18:44:58; judges: rounds.jsonl round 1'],
  ['The 18:52 note', N.note.words + ' words, typed ' + N.note.sent_utc + ', reached the lead ' + N.note.arrived_utc + ' (' + N.note.relay + '), acted on ' + N.note.react_s + ' s later', N.note.src],
  ['Ideas', N.ideas.ideas + ' ideas from ' + N.ideas.ideators + ' ideators, ' + N.ideas.spikes + ' spikes, ' + N.ideas.judges + ' judges', N.ideas.src],
  ['The one test before building', N.baseline.show + ' (log-mel ' + N.baseline.after_with + ' vs ' + N.baseline.after_without + '; before the changed line the re-render was closer in ' + N.baseline.before_rr + ')', 'proof/baseline in the repo: cases.jsonl (blob 53de8f99, committed d60db08 19:48:43 UTC), results dc54756 19:59:00'],
  ['First wrong line', '“' + N.socks.it + '” (' + N.socks.en + '), ' + N.socks.call_utc + ', ' + N.socks.secs + ' s', N.socks.src],
  ['First commit of the game', N.first_commit.sha + ' ' + N.first_commit.utc + ' UTC', N.first_commit.src],
  ['Wrong-line takes kept', N.takes.show + ': ' + N.takes.rule, N.takes.src],
  ['Life 15', 'woke ' + N.life15.wake + '; its transcript (' + N.life15.file_mb + ' MB) was over the ' + N.life15.limit_mb + ' MB read limit; found the deploy command with rg at ' + N.life15.found + '; deployed at ' + N.life15.deploy, 'film/data/life15.json (session log rows 00:52:12–00:54:10)'],
  ['What it did not fix', 'Act I music blob ' + N.sound.blob + ' in all ' + N.sound.tags + ' tags; Sound score ' + N.sound.scores.join(', '), N.sound.src],
  ['Encore, three live tries', N.encore.tries.map(t => t.utc + ' heard “' + t.heard + '” (' + t.sung_s + ' s)').join('; '), N.encore.src],
]
const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Fifteen Lives: the making of The Prompter</title>
<meta name="description" content="How AI agents (Claude) built the opera rhythm game The Prompter in one night, told from the agents' own logs.">
<style>
@font-face{font-family:Garamond;src:url(garamond.woff2) format("woff2")}
body{margin:0;background:#F2EADB;color:#1D1915;font:19px/1.55 Garamond,Georgia,serif}
main{max-width:980px;margin:0 auto;padding:48px 22px 80px}
h1{font-size:64px;line-height:1;margin:0 0 10px;font-weight:500}
.sub{font-style:italic;color:#8E1F2B;font-size:24px;margin:0 0 28px}
video{width:100%;background:#000;border-radius:6px}
a{color:#8E1F2B}
.links{margin:14px 0 34px;font-family:ui-monospace,Menlo,monospace;font-size:15px}
table{border-collapse:collapse;width:100%;font-size:16px}td{border-top:1px solid #d8cdb9;padding:8px 6px;vertical-align:top}
td:first-child{width:24%;font-weight:600}td:last-child{font-family:ui-monospace,Menlo,monospace;font-size:12px;color:#6E655B;width:30%}
h2{font-size:30px;font-weight:500;margin:44px 0 8px}
</style></head><body><main>
<h1>Fifteen Lives</h1>
<p class="sub">The making of The Prompter: built in one night by AI agents (Claude), run by one person.</p>
<video controls preload="metadata" playsinline poster="poster.jpg" src="${VIDEO || 'film.mp4'}"></video>
<p class="links">Download the film: <a href="film.mp4" download>film.mp4</a> · Play the game: <a href="https://hk-season-2.fly.dev">hk-season-2.fly.dev</a></p>
<p>The Prompter is a browser game about an opera singer who forgets her lines: you whisper each line to her one beat early, and when you miss, Eleven Music re-sings that one line into the real song with something else. On 6 December 2026 a lead agent (Claude) built it in one night. Its memory filled up ${N.resets.show} times; each time it wrote itself a summary and carried on from that note. This film tells that night from the agents' own logs, files and audio.</p>
<h2>Every number, with its source</h2>
<table>${rows.map(r => '<tr><td>' + esc(r[0]) + '</td><td>' + esc(r[1]) + '</td><td>' + esc(r[2]) + '</td></tr>').join('')}</table>
<h2>What is real, what is not</h2>
<p>Real: the game footage (captured from the live game), the log lines and timestamps (the lead agent's own session log), the files, Touko Ursin's voice memo, every sung line (Eleven Music calls, logged), the three Encore tries (live calls to the game). Made for this film: the layout, the curtain wipes and the mix. The sung notes "I forgot it all, so I read my notes" and "One hundred fifty ideas, one survived" were made for this film with the game's own inpainting call. No person listened to the game's final mix during the build, and Act I's music never changed across its ${N.sound.tags} versions.</p>
<p>Built by ${N.team.name} with AI agents (Claude).</p>
</main></body></html>`
fs.mkdirSync(path.join(ROOT, 'site'), { recursive: true })
fs.writeFileSync(path.join(ROOT, 'site', 'index.html'), html)
console.log('site/index.html', html.length)
