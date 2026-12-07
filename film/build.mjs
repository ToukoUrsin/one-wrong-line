#!/usr/bin/env node
// build.mjs: writes the HyperFrames project (index.html, compositions/, cues.json) for "One Wrong Line".
//   node film/build.mjs PROJECT_DIR
// Every number on screen is read from numbers.json (N) or from film/data/*.json (real excerpts). check.mjs verifies it.
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.resolve(HERE, '..')
const OUT = path.resolve(process.argv[2] || 'project')
const J = (p) => JSON.parse(fs.readFileSync(p, 'utf8'))
const N = J(path.join(ROOT, 'numbers.json'))
const SRC = J(path.join(HERE, 'sources.json'))          // machine paths of footage, audio and game data (not in git)
const D = (f) => J(path.join(HERE, 'data', f))
const memoW = D('memo_words.json'), refusals = D('act3_refusals.json'), gate = D('gate_example.json'), R7 = N.recipe
const GD = (a) => J(SRC.game + '/web/data/act' + a + '.json')
const A1 = GD(1), A2 = GD(2), A3 = GD(3)
const shot = (id) => J(SRC.footage + '/' + id + '.json')
const markOf = (j) => JSON.parse(j.dumps.film).mark
const actAt = (j) => JSON.parse(j.dumps.film).log.find(e => e.kind === 'act').at - markOf(j)   // video seconds where the act starts
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const r3 = (x) => +(+x).toFixed(3)

const C = { paper: '#F2EADB', ink: '#1D1915', burg: '#8E1F2B', maroon: '#241012', night: '#120D0C', gold: '#E2C07A', muted: '#6E655B', cream: '#F6F0E4' }
const FONTS = '@font-face{font-family:"Garamond";src:url("assets/fonts/garamond.woff2") format("woff2");font-style:normal;font-weight:400 800}' +
  '@font-face{font-family:"Garamond";src:url("assets/fonts/garamond-italic.woff2") format("woff2");font-style:italic;font-weight:400 800}' +
  '@font-face{font-family:"Plex Mono";src:url("assets/fonts/IBMPlexMono-Medium.ttf") format("truetype");font-weight:500}' +
  '@font-face{font-family:"Plex Mono";src:url("assets/fonts/IBMPlexMono-Regular.ttf") format("truetype");font-weight:400}'

// ---------- scene builder ----------
const scenes = [], cues = [], onScreen = []
let T = 0
class Scene {
  constructor(id, dur, bg) { this.id = id; this.start = r3(T); this.dur = dur; this.bg = bg; this.h = []; this.c = []; this.a = []; this.k = 0; T += dur; scenes.push(this) }
  q(x) { return '#' + this.id + '-' + x }
  css(s) { this.c.push(s); return this }
  add(s) { this.h.push(s); return this }
  tl(s) { this.a.push(s); return this }
  // a positioned text block; hidden until shown
  text(x, txt, style, cls = '') { onScreen.push(txt); (this.ids ||= []).push(this.q(x)); this.h.push('<div id="' + this.id + '-' + x + '" class="k ' + cls + '" style="' + style + '">' + txt + '</div>'); return this.q(x) }
  // hide every text block made so far (a cover or cut replaces them)
  clearAt(t) { for (const id of (this.ids || [])) this.tl('tl.set("' + id + '",{opacity:0},' + r3(t - this.start) + ');'); this.ids = [] }
  show(sel, at, o = {}) { const y = o.y ?? 26; this.tl('tl.fromTo("' + sel + '",{opacity:0,y:' + y + '},{opacity:1,y:0,duration:' + (o.d ?? 0.5) + ',ease:"power3.out"},' + r3(at - this.start) + ');'); return sel }
  hide(sel, at, d = 0.3) { this.tl('tl.to("' + sel + '",{opacity:0,duration:' + d + ',ease:"power1.in"},' + r3(at - this.start) + ');'); return sel }
  // words that rise one by one; ws = [{w, t}] with absolute film times
  words(x, ws, style, cls = '') {
    onScreen.push(ws.map(w => w.w).join(' '))
    this.h.push('<div id="' + this.id + '-' + x + '" class="' + cls + '" style="' + style + '">' + ws.map((w, i) => '<span id="' + this.id + '-' + x + i + '" class="w">' + esc(w.w) + '</span>').join(' ') + '</div>')
    ws.forEach((w, i) => this.tl('tl.fromTo("#' + this.id + '-' + x + i + '",{opacity:0,y:34},{opacity:1,y:0,duration:0.32,ease:"power3.out"},' + r3(w.t - this.start) + ');'))
    return this.q(x)
  }
  // characters typed one by one
  type(x, txt, at, cps, style) {
    onScreen.push(txt)
    const ch = [...txt]
    this.h.push('<div id="' + this.id + '-' + x + '" style="' + style + '">' + ch.map((c, i) => '<span id="' + this.id + '-' + x + 'c' + i + '" class="ch">' + esc(c) + '</span>').join('') + '</div>')
    const times = []
    ch.forEach((c, i) => { const t = at + i / cps; times.push(r3(t)); this.tl('tl.set("#' + this.id + '-' + x + 'c' + i + '",{opacity:1},' + r3(t - this.start) + ');') })
    return times
  }
  video(x, src, from, at, dur, style = '') {
    this.h.push('<video id="' + this.id + '-' + x + '" class="clip" data-start="' + r3(at - this.start) + '" data-duration="' + r3(dur) + '" data-media-start="' + r3(from) + '" data-track-index="1" data-start-basis="local" muted playsinline src="assets/v/' + src + '.mp4" style="position:absolute;left:0;top:0;width:1920px;height:1080px;object-fit:cover;' + style + '"></video>')
    return this.q(x)
  }
  // stage curtains: close at 'at', open at 'open' (absolute film times); label and line on the cloth
  curtain(at, open, label, line = '', o = {}) {
    const n = ++this.k, L = this.q('cl' + n), R = this.q('cr' + n), lab = this.q('cb' + n), ln = this.q('cn' + n)
    this.add('<div id="' + this.id + '-cl' + n + '" class="cur curL"></div><div id="' + this.id + '-cr' + n + '" class="cur curR"></div>')
    this.text('cb' + n, label, 'left:0;width:1920px;top:' + (line ? 330 : 440) + 'px;text-align:center;font:500 120px/1 Garamond;color:' + C.gold + ';letter-spacing:0.04em;z-index:41')
    this.ids.pop()
    if (line) { this.text('cn' + n, line, 'left:260px;width:1400px;top:520px;text-align:center;font:400 ' + (o.lineSize || 44) + 'px/1.35 \'Plex Mono\';color:' + C.cream + ';z-index:41'); this.ids.pop() }
    const cd = o.close ?? 0.32
    this.tl('tl.set("' + L + '",{xPercent:-101},0);tl.set("' + R + '",{xPercent:101},0);')
    if (o.startClosed) { this.tl('tl.set("' + L + '",{xPercent:0},0);tl.set("' + R + '",{xPercent:0},0);') }
    else { this.tl('tl.fromTo("' + L + '",{xPercent:-101},{xPercent:0,duration:' + cd + ',ease:"power3.in"},' + r3(at - this.start) + ');'); this.tl('tl.fromTo("' + R + '",{xPercent:101},{xPercent:0,duration:' + cd + ',ease:"power3.in"},' + r3(at - this.start) + ');') }
    this.show(lab, at + (o.startClosed ? 0 : cd) + 0.02, { d: 0.25, y: 10 }); if (line) this.show(ln, at + cd + (o.lineDelay ?? 0.25), { d: 0.3, y: 10 })
    if (open != null) {
      this.hide(lab, open - 0.12, 0.12); if (line) this.hide(ln, open - 0.12, 0.12)
      this.tl('tl.to("' + L + '",{xPercent:-101,duration:0.5,ease:"power2.inOut"},' + r3(open - this.start) + ');tl.to("' + R + '",{xPercent:101,duration:0.5,ease:"power2.inOut"},' + r3(open - this.start) + ');')
    }
  }
  // the game's surtitle band: gold italic line (+ small English) shown from..to
  surtitle(x, it, en, from, to) {
    const id = this.q(x)
    onScreen.push(it); if (en) onScreen.push(en)
    this.add('<div id="' + this.id + '-' + x + '" class="sur"><i>' + esc(it) + '</i>' + (en ? '<span>' + esc(en) + '</span>' : '') + '</div>')
    this.show(id, from, { d: 0.25, y: 0 }); this.hide(id, to, 0.3)
  }
  fin(d) { this.dur = r3(d); T = this.start + this.dur; return this }
  cap(txt, a, b) {
    const n = (this.cn = (this.cn || 0) + 1), id = this.id + '-cp' + n
    onScreen.push(txt)
    this.h.push('<div id="' + id + '" class="k cap"><span>' + esc(txt) + '</span></div>')
    this.tl('tl.fromTo("#' + id + '",{opacity:0},{opacity:1,duration:0.12},' + r3(a - this.start) + ');tl.to("#' + id + '",{opacity:0,duration:0.12},' + r3(b - this.start) + ');')
  }
  still(x, src, at, style) { this.h.push('<img id="' + this.id + '-' + x + '" class="k" src="assets/img/' + src + '" style="' + style + '">'); this.tl('tl.set("#' + this.id + '-' + x + '",{opacity:1},' + r3(at - this.start) + ');') }
  // a real terminal recording (asciinema -> agg), then its last frame held as a still
  term(x, name, at, until, z = 2) {
    const len = TERM[name], st = 'left:24px;top:46px;width:1872px;height:988px;'
    this.add('<div id="' + this.id + '-' + x + 'bg" class="k" style="left:0;top:0;width:1920px;height:1080px;background:#120D0C;z-index:' + z + '"></div>')
    this.tl('tl.set("#' + this.id + '-' + x + 'bg",{opacity:1},' + r3(at - this.start) + ');')
    this.video(x, 'term-' + name, 0, at, Math.min(len, until - at), st + 'object-fit:contain;z-index:' + (z + 1))
    if (until - at > len - 0.05) this.still(x + 's', 'term-' + name + '.jpg', at + len - 0.05, st + 'z-index:' + (z + 2))
  }
  html() {
    return '<template>\n<style>\n' + FONTS + '\n#root{position:absolute;inset:0;overflow:hidden;background:' + this.bg + ';color:' + C.ink + '}\n' +
      '.k{position:absolute;opacity:0}.w{display:inline-block;opacity:0}.ch{opacity:0}\n' +
      '.cur{position:absolute;top:0;width:962px;height:1080px;z-index:40;background:repeating-linear-gradient(90deg,#5e0c16 0 26px,#86151f 26px 54px,#6c0f19 54px 80px);box-shadow:inset 0 -120px 160px rgba(0,0,0,.45)}\n' +
      '.curL{left:0;box-shadow:inset -40px 0 70px rgba(0,0,0,.55),inset 0 -120px 160px rgba(0,0,0,.45)}.curR{right:0;box-shadow:inset 40px 0 70px rgba(0,0,0,.55),inset 0 -120px 160px rgba(0,0,0,.45)}\n' +
      '.sur{position:absolute;left:0;bottom:0;width:1920px;height:170px;background:' + C.maroon + 'F2;opacity:0;z-index:45;text-align:center;padding-top:30px;box-sizing:border-box}\n' +
      '.sur i{display:block;font:italic 500 66px/1.05 Garamond;color:' + C.gold + '}.sur span{display:block;margin-top:10px;font:400 30px/1 Garamond;color:#E9DFCC}\n' +
      '.mono{font-family:"Plex Mono",monospace}\n' +
      '.cap{left:160px;width:1600px;bottom:60px;text-align:center;z-index:60}.cap span{background:rgba(18,13,12,.8);color:#F6F0E4;font:500 50px/1.42 Garamond;padding:4px 20px;-webkit-box-decoration-break:clone;box-decoration-break:clone}\n' + this.c.join('\n') + '\n</style>\n' +
      '<div id="root" data-composition-id="' + this.id + '" data-width="1920" data-height="1080">\n<div id="' + this.id + '-cam" style="position:absolute;left:0;top:0;width:1920px;height:1080px;transform-origin:50% 50%">\n' + this.h.join('\n') + '\n</div>\n</div>\n' +
      '<script>\n(function(){\nconst tl = gsap.timeline({ paused: true });\ntl.fromTo("#' + this.id + '-cam",{scale:1},{scale:' + (this.drift ?? 1.025) + ',duration:' + this.dur + ',ease:"none"},0);\n' + this.a.join('\n') + '\ntl.set({}, {}, ' + this.dur + ');\nwindow.__timelines["' + this.id + '"] = tl;\n})();\n</script>\n</template>\n'
  }
}
const cue = (src, from, dur, at, o = {}) => cues.push({ src, from: r3(from), dur: r3(dur), at: r3(at), ...o })
const TERM = { resets: 10.167, prereg: 8.4, plan: 5.3, blob: 7.233 }
const fit = (txt, max = 40, w = 1680) => Math.min(max, Math.floor(w / (String(txt).length * 0.6)))
const big = (size = 100, color = C.ink, extra = '') => 'font:400 ' + size + 'px/1.08 Garamond;color:' + color + ';' + extra
const mono = (size = 34, color = C.muted, extra = '') => 'font:400 ' + size + 'px/1.35 \'Plex Mono\',monospace;color:' + color + ';' + extra
const band = (top, h, color = '#F2EADB') => '<div style="position:absolute;left:0;top:' + top + 'px;width:1920px;height:' + h + 'px;background:' + color + '"></div>'

// overlay text on footage: cream Garamond on a dark band, left-aligned
const over = (s, x, txt, at, until, o = {}) => {
  const id = s.text(x, esc(txt), 'left:' + (o.left ?? 110) + 'px;top:' + (o.top ?? 560) + 'px;max-width:' + (o.w ?? 1300) + 'px;padding:18px 34px 22px;background:rgba(18,13,12,.82);z-index:' + (o.z ?? 30) + ';' + big(o.size ?? 78, C.cream, o.extra ?? ''))
  s.show(id, at, { y: 14, d: 0.35 }); if (until != null) s.hide(id, until, 0.25)
  return id
}
const label = (s, x, txt, at, o = {}) => s.show(s.text(x, esc(txt), 'left:' + (o.left ?? 120) + 'px;top:' + (o.top ?? 96) + 'px;z-index:' + (o.z ?? 30) + ';letter-spacing:0.06em;' + mono(o.size ?? 34, o.color ?? C.gold)), at, { y: 6 })
const step = (s, n, title, at) => { label(s, 'sn', n + ' / 4', at, { top: 80 }); s.show(s.text('st', esc(title), 'left:120px;top:128px;width:1680px;' + big(84, C.cream)), at + 0.15, { y: 16 }) }
// a playhead over a waveform strip: left x, top y, width w, height h, moving for d seconds from at
const playhead = (s, x, left, top, w, h, at, d, color = C.gold) => {
  s.add('<div id="' + s.id + '-' + x + '" class="k" style="left:' + left + 'px;top:' + top + 'px;width:4px;height:' + h + 'px;background:' + color + ';z-index:32"></div>')
  s.tl('tl.set("' + s.q(x) + '",{opacity:1},' + r3(at - s.start) + ');tl.fromTo("' + s.q(x) + '",{x:0},{x:' + w + ',duration:' + d + ',ease:"none",immediateRender:false},' + r3(at - s.start) + ');tl.set("' + s.q(x) + '",{opacity:0},' + r3(at + d - s.start) + ');')
}
const img = (s, x, src, at, style) => { s.add('<img id="' + s.id + '-' + x + '" class="k" src="assets/img/' + src + '" style="' + style + '">'); s.show(s.q(x), at, { y: 0, d: 0.3 }); return s.q(x) }
const shotAt = (id) => { const j = shot(id); const f = JSON.parse(j.dumps.film); const go = j.marks.find(m => m.label === 'go').t; return (perf) => go + (perf - f.mark) }

const bgVideo = (s, src, from, dur, op = 0.2) => { s.video('bg', src, from, s.start, dur, 'opacity:' + op + ';z-index:0'); s.drift = 1.0 }
// ---------- 1. hook: the game ----------
{
  const s = new Scene('s01', 0, '#000'), t = s.start
  const vFrom = 3.0, D = 12.0
  s.video('v', 'open-a1', vFrom, t, D)
  cue('open_a1', vFrom, D + 0.4, t, { norm_lufs: -16, fin: 0.02, fout: 0.8 })
  over(s, 'a', 'An opera game: whisper each line to the singer, one beat early.', t + 0.3, t + 4.5, { w: 1240 })
  over(s, 'b', 'Miss one, and she sings the wrong words.', t + 4.8, t + D - 0.3, { w: 1240 })
  s.drift = 1.0
  s.fin(D)
}
// ---------- 2. title ----------
{
  const s = new Scene('s02', 0, C.night), t = s.start
  s.show(s.text('t', 'One Wrong Line', 'left:0;width:1920px;top:300px;text-align:center;' + big(176, C.cream)), t + 0.15, { y: 30 })
  s.show(s.text('u', 'How AI agents (Claude) built an opera game in one night, and how one person directed them.', 'left:260px;width:1400px;top:520px;text-align:center;' + big(54, C.gold, 'font-style:italic;')), t + 0.7)
  s.show(s.text('r', 'Real captures, logs and audio. No narrator: the voices are the game\'s singers and Touko Ursin.', 'left:260px;width:1400px;top:760px;text-align:center;' + mono(30, '#B9AE9C')), t + 1.3, { y: 6 })
  cue('score', 20, 7.2, t, { norm_lufs: -24, fin: 0.4, fout: 0.8 })
  s.fin(6.6)
}
// ---------- 3. the human direction ----------
{
  const s = new Scene('s03', 0, C.maroon), t = s.start
  label(s, 'l1', N.memo.date.toUpperCase() + ' · VOICE MEMO · ' + N.team.name.toUpperCase(), t + 0.15)
  const c1 = t + 0.55
  s.words('m1', memoW[0].words.map(w => ({ w: w.w, t: c1 + w.s })), 'position:absolute;left:120px;top:200px;width:1680px;' + big(104, C.cream))
  cue('memo', memoW[0].from - 0.05, memoW[0].to - memoW[0].from + 0.3, c1 - 0.05, { norm_lufs: -15, fin: 0.04, fout: 0.15 })
  img(s, 'wm1', 'w-memo1.png', c1 - 0.3, 'left:120px;top:440px;width:1680px;height:110px;z-index:5')
  playhead(s, 'pm1', 120, 432, 1680, 126, c1, memoW[0].to - memoW[0].from, C.cream)
  const c2 = c1 + (memoW[0].to - memoW[0].from) + 0.7
  s.words('m2', memoW[1].words.map(w => ({ w: w.w, t: c2 + w.s })), 'position:absolute;left:120px;top:560px;width:1680px;' + big(104, C.gold, 'font-style:italic;'))
  cue('memo', memoW[1].from - 0.05, memoW[1].to - memoW[1].from + 0.35, c2 - 0.05, { norm_lufs: -15, fin: 0.04, fout: 0.15 })
  img(s, 'wm2', 'w-memo2.png', c2 - 0.3, 'left:120px;top:800px;width:1680px;height:110px;z-index:5')
  playhead(s, 'pm2', 120, 792, 1680, 126, c2, memoW[1].to - memoW[1].from, C.gold)
  const n0 = c2 + (memoW[1].to - memoW[1].from) + 1.0
  s.clearAt(n0); s.tl('tl.to(["' + ['m1', 'm2', 'wm1', 'wm2'].map(x => s.q(x)).join('","') + '"],{opacity:0,duration:0.25},' + r3(n0 - t) + ');')
  label(s, 'l2', '6 DECEMBER · ' + N.note.sent_utc + ' UTC · HIS NOTE TO THE AGENTS', n0 + 0.1)
  const times = s.type('nt', N.note.text, n0 + 0.5, 48, 'position:absolute;left:120px;top:190px;width:1680px;' + big(72, C.cream))
  const nEnd = times[times.length - 1]
  s.show(s.text('sic', '(typed fast, quoted as typed)', 'left:120px;top:700px;' + mono(30, '#B9AE9C')), nEnd + 0.2, { y: 4 })
  const f0 = nEnd + 4.6
  s.clearAt(f0); s.tl('tl.to("' + s.q('nt') + '",{opacity:0,duration:0.25},' + r3(f0 - t) + ');')
  label(s, 'l3', 'HIS HACKATHON FRAMEWORK · PLAYBOOK.md', f0 + 0.1)
  s.show(s.text('p1', '“easy to explain in one sentence”', 'left:120px;top:210px;' + big(92, C.cream)), f0 + 0.4)
  s.show(s.text('p2', '“make the hard part visible in the demo”', 'left:120px;top:340px;' + big(92, C.cream)), f0 + 1.4)
  s.show(s.text('a1', 'The agents’ sentence:', 'left:120px;top:560px;' + mono(36, C.gold)), f0 + 3.2, { y: 6 })
  s.show(s.text('a2', 'Miss a line, and the singer sings the wrong words.', 'left:120px;top:620px;width:1680px;' + big(92, C.gold, 'font-style:italic;')), f0 + 3.5)
  // and the game answers: the socks line itself
  const L0 = A1.lines[0], tk = L0.takes[0]
  cue('socks_take', Math.max(0, (L0.onset_ms - tk.start_ms) / 1000 - 0.08), 4.4, f0 + 4.6, { norm_lufs: -17, fin: 0.02, fout: 0.5 })
  s.show(s.text('a3', '“' + tk.it + '?” · ' + tk.en + '?', 'left:120px;top:800px;' + mono(40, C.cream)), f0 + 4.7, { y: 6 })
  cue('score', 30, f0 + 4.4 - t, t, { norm_lufs: -27, fin: 0.6, fout: 0.8, loop: true })
  s.fin(f0 + 9.2 - t)
}
// ---------- 4. step 1: compose once, keep it ----------
{
  const s = new Scene('s04', 0, C.night), t = s.start
  bgVideo(s, 'open-a1', 0, 14)
  step(s, 1, 'Compose the aria once, and keep it editable.', t + 0.1)
  const js = [
    ['POST /v1/music/detailed', C.muted],
    ['"model_id": "' + R7.compose.model + '",', C.cream],
    ['"store_for_inpainting": true,', C.gold],
    ['"composition_plan": {"chunks": [', C.cream],
    ['  {"text": "[Instrumental Intro]", "duration_ms": ' + R7.compose.intro_ms + '},', C.cream],
    ['  {"text": "[Line 1, The Countess] ' + A1.lines[0].it + '", "duration_ms": ' + R7.compose.line_ms + '},', C.cream],
    ['  {"text": "[Line 2, The Countess] ' + A1.lines[1].it + '", "duration_ms": ' + R7.compose.line_ms + '},', C.cream],
    ['  … ' + R7.compose.lines + ' lines in all, then the outro ]}', C.muted],
  ]
  js.forEach(([l, c], i) => s.show(s.text('j' + i, esc(l), 'left:120px;top:' + (290 + i * 54) + 'px;white-space:pre;' + mono(32, c)), t + 0.6 + i * 0.12, { y: 6, d: 0.3 }))
  img(s, 'wf', 'w-orig-full.png', t + 0.8, 'left:120px;top:800px;width:1680px;height:150px;z-index:5')
  s.show(s.text('wl', 'Act I: ' + R7.compose.act_s + ' s of new music from Eleven Music · words by ' + R7.compose.words + ', public domain', 'left:120px;top:965px;' + mono(30, '#B9AE9C')), t + 1.0, { y: 4 })
  const a0 = t + 1.2, dur = 12.4
  cue('act1', 0, dur + 0.5, a0, { norm_lufs: -17, fin: 0.02, fout: 0.5 })
  playhead(s, 'ph', 120, 790, 1680 * dur / R7.compose.act_s, 170, a0, dur)
  s.tl('tl.to("' + s.q('j5') + '",{color:"' + C.gold + '",duration:0.2},' + r3(a0 + 6.0 - t) + ');')
  s.fin(dur + 1.6)
}
// ---------- 5. step 2: one line again ----------
{
  const s = new Scene('s05', 0, C.night), t = s.start
  bgVideo(s, 'open-a1', 0, 29.9, 0.16)
  step(s, 2, 'Ask for one line again. Keep the rest.', t + 0.1)
  // the real request: three chunks over the song's timeline
  const X = (sec) => 120 + sec / R7.compose.act_s * 1680
  const blocks = [[0, 6, 'keep ' + R7.inpaint.keep_a, C.cream, false], [6, 11, 'sing ' + R7.inpaint.sing, C.gold, true], [11, 51, 'keep ' + R7.inpaint.keep_b, C.cream, false]]
  blocks.forEach(([a, b, lab, c, fill], i) => {
    s.add('<div id="s05-b' + i + '" class="k" style="left:' + X(a).toFixed(0) + 'px;top:330px;width:' + (X(b) - X(a) - 6).toFixed(0) + 'px;height:110px;box-sizing:border-box;border:3px solid ' + c + ';background:' + (fill ? c : 'transparent') + ';z-index:6"></div>')
    s.show('#s05-b' + i, t + 0.6 + i * 0.35, { y: 10 })
    s.show(s.text('bl' + i, esc(lab), 'left:' + (X(a) + 14).toFixed(0) + 'px;top:' + [272, 452, 362][i] + 'px;white-space:nowrap;z-index:7;' + mono(36, i === 1 ? C.gold : C.cream)), t + 0.7 + i * 0.35, { y: 6 })
  })
  const sk = A1.lines[0].takes[0]
  s.show(s.text('nw', esc('“' + sk.it + '”  (' + sk.en + ')'), 'left:120px;top:540px;' + big(64, C.gold, 'font-style:italic;')), t + 1.8)
  s.show(s.text('src', 'the real request: plan_w00_t1_k1.json · Eleven Music answered in ' + N.socks.secs + ' s', 'left:120px;top:660px;' + mono(30, '#B9AE9C')), t + 2.2, { y: 4 })
  img(s, 'wf', 'w-orig-full.png', t + 0.4, 'left:120px;top:800px;width:1680px;height:150px;z-index:5')
  // listen: the same 8 seconds, original then re-sung
  const L0 = t + 6.2
  s.clearAt(L0); s.tl('tl.to(["#s05-b0","#s05-b1","#s05-b2","' + s.q('wf') + '"],{opacity:0,duration:0.25},' + r3(L0 - t) + ');')
  const row = (k, y, lab, png, txt, at) => {
    s.show(s.text('rl' + k, lab, 'left:120px;top:' + y + 'px;letter-spacing:0.06em;' + mono(34, C.gold)), at - 0.6, { y: 4 })
    img(s, 'rw' + k, png, at - 0.6, 'left:120px;top:' + (y + 56) + 'px;width:1680px;height:190px;z-index:5')
    const z0 = 120 + (6 - 4) / 8 * 1680, z1 = 120 + (11 - 4) / 8 * 1680
    s.show(s.text('rt' + k, esc(txt), 'left:' + z0.toFixed(0) + 'px;top:' + (y + 256) + 'px;width:' + (z1 - z0).toFixed(0) + 'px;text-align:center;' + big(46, k ? C.gold : C.cream, 'font-style:italic;')), at + 1.9, { y: 6 })
    playhead(s, 'ph' + k, 120, y + 50, 1680, 202, at, 8.0, k ? C.gold : C.cream)
    cue(k ? 'socks_full' : 'act1', 4.0, 8.0, at, { norm_lufs: -17, fin: 0.03, fout: 0.15 })
  }
  row(0, 250, 'ORIGINAL', 'w-ab-orig.png', A1.lines[0].it + ' · ' + A1.lines[0].en, L0 + 0.6)
  row(1, 610, 'ONE LINE RE-SUNG', 'w-ab-socks.png', sk.it + ' · ' + sk.en, L0 + 9.2)
  const R = L0 + 17.6
  s.clearAt(R); s.tl('tl.to(["' + ['rw0', 'rw1'].map(x => s.q(x)).join('","') + '"],{opacity:0,duration:0.25},' + r3(R - t) + ');')
  s.show(s.text('q', 'Why not sing the whole song again with one line changed? Tested first: 30 lines, fixed in git before any music was made.', 'left:120px;top:270px;width:1680px;' + big(60, C.cream)), R + 0.1)
  const col = (x, i, num, lab, at, color) => { s.show(s.text('n' + i, num, 'left:' + x + 'px;top:520px;width:560px;text-align:center;' + big(132, color, 'font-weight:600;')), at, { y: 20 }); s.show(s.text('d' + i, lab, 'left:' + x + 'px;top:700px;width:560px;text-align:center;' + big(42, C.cream)), at + 0.2, { y: 8 }) }
  col(60, 0, N.baseline.primary, 'one line re-sung kept the music closer (measure fixed in advance)', R + 1.4, C.gold)
  col(680, 1, N.baseline.after, 'closer just after the line', R + 2.4, C.cream)
  col(1300, 2, N.baseline.before_inp, 'just before it: singing it all again was closer', R + 3.4, C.cream)
  s.show(s.text('ci', '95% CI of the difference [' + N.baseline.primary_ci95.join(', ') + '] · proof/baseline in the repo', 'left:120px;width:1680px;top:900px;text-align:center;' + mono(34, '#B9AE9C')), R + 3.8, { y: 4 })
  cue('score', 60, 8.0, R, { norm_lufs: -26, fin: 0.4, fout: 0.8 })
  s.fin(R + 8.0 - t)
}
// ---------- 6. step 3: Scribe listens ----------
{
  const s = new Scene('s06', 0, C.night), t = s.start
  bgVideo(s, 'a2-gelato', 0, 17.9, 0.16)
  step(s, 3, 'Let Scribe listen. Keep a take only if it hears ' + R7.gate.rule_pct + '% of the words.', t + 0.1)
  const L = A2.lines[4], tk = L.takes[1]
  s.show(s.text('ln', esc('Zerlina’s wrong line: “' + tk.it + '” (' + tk.en + ')'), 'left:120px;top:330px;' + mono(36, C.gold)), t + 0.8, { y: 4 })
  const g1 = gate.rows.find(r => r.take.endsWith('k1')), g2 = gate.rows.find(r => r.take.endsWith('k2'))
  const row = (k, y, png, at, heard, pct, verdict, color, src) => {
    s.show(s.text('tl' + k, 'TAKE ' + (k + 1), 'left:120px;top:' + y + 'px;letter-spacing:0.06em;' + mono(34, C.cream)), at - 0.5, { y: 4 })
    img(s, 'tw' + k, png, at - 0.5, 'left:120px;top:' + (y + 50) + 'px;width:1680px;height:170px;z-index:5')
    playhead(s, 'tp' + k, 120, y + 44, 1680, 182, at, 5.0, C.cream)
    cue(src, 17.6, 5.0, at, { norm_lufs: -17, fin: 0.03, fout: 0.2 })
    s.show(s.text('th' + k, esc('Scribe heard: “' + heard + '”'), 'left:120px;top:' + (y + 232) + 'px;' + mono(40, C.cream)), at + 5.1, { y: 4 })
    s.show(s.text('tv' + k, esc(pct + ' · ' + verdict), 'right:120px;top:' + (y + 226) + 'px;text-align:right;' + big(56, color, 'font-weight:600;')), at + 5.4, { y: 6 })
  }
  row(0, 400, 'w-gel1.png', t + 2.0, g1.heard, R7.gate.take1_pct, 'thrown away', '#ff6b6b', 'gel1')
  row(1, 700, 'w-gel2.png', t + 8.8, g2.heard, R7.gate.take2_pct, 'kept', '#9fd9a0', 'gel2')
  const K = t + 16.6
  s.clearAt(K); s.tl('tl.to(["' + ['tw0', 'tw1', 'ln'].map(x => s.q(x)).join('","') + '"],{opacity:0,duration:0.25},' + r3(K - t) + ');')
  s.show(s.text('k', N.takes.show + ' wrong lines passed and are in the game.', 'left:120px;top:480px;width:1680px;' + big(96, C.cream)), K + 0.1)
  cue('score', 90, 3.4, K - 0.2, { norm_lufs: -27, fin: 0.3, fout: 0.6 })
  s.fin(K + 3.4 - t)
}
// ---------- 7. step 4: the game switches ----------
{
  const s = new Scene('s07', 0, C.night), t = s.start
  step(s, 4, 'In the game, switch to the wrong take on the beat.', t + 0.1)
  const v0 = t + 1.9, vFrom = 5.4, D = 9.4
  s.video('v', 'a2-gelato', vFrom, v0, D, 'z-index:20')
  s.tl('tl.fromTo("' + s.q('v') + '",{opacity:0},{opacity:1,duration:0.2},' + r3(v0 - t) + ');')
  cue('a2_gelato', vFrom, D + 0.3, v0, { norm_lufs: -16, fin: 0.03, fout: 0.5 })
  const tag = 'Miss two lines in a row: the second wrong take. ' + R7.switch.xf_ms + ' ms crossfade on the line’s downbeat, back when the line ends.'
  s.show(s.text('tg', esc(tag), 'left:60px;top:250px;width:520px;padding:18px 24px;background:rgba(18,13,12,.86);z-index:30;' + big(40, C.cream)), v0 + 0.5, { y: 6 })
  s.show(s.text('cd', esc(R7.switch.code), 'left:60px;top:700px;padding:12px 20px;background:rgba(18,13,12,.86);z-index:30;' + mono(30, C.gold)), v0 + 1.2, { y: 4 })
  s.drift = 1.0
  s.fin(v0 + D - t)
}
// ---------- 8. the conflict: Act III ----------
{
  const s = new Scene('s08', 0, C.night), t = s.start
  s.show(s.text('h', 'Then Act III.', 'left:120px;top:110px;' + big(120, C.gold)), t + 0.15)
  s.show(s.text('h2', 'Libiamo: Verdi and Piave, ' + R7.act3.year + '. Public domain.', 'left:124px;top:250px;' + mono(36, C.cream)), t + 0.8, { y: 4 })
  const msg = refusals.rows[0].message
  s.show(s.text('m', esc('“' + msg + '”'), 'left:120px;top:340px;width:1680px;' + big(52, C.cream, 'font-style:italic;')), t + 2.0, { y: 8 })
  const rows = refusals.rows.slice(0, 12)
  rows.forEach((r, i) => s.show(s.text('r' + i, esc(r.status + '  ' + r.name + '  ' + r.reason), 'left:' + (120 + (i % 2) * 860) + 'px;top:' + (560 + Math.floor(i / 2) * 50) + 'px;white-space:nowrap;' + mono(32, '#ff6b6b')), t + 3.2 + i * 0.14, { y: 0, d: 0.12 }))
  s.show(s.text('c', R7.act3.refused + ' requests refused, ' + R7.act3.first_utc + ' to ' + R7.act3.last_utc + ' UTC', 'left:120px;top:900px;' + big(60, C.cream)), t + 5.4, { y: 8 })
  cue('act3', 0, 13.1, t, { norm_lufs: -27, fin: 0.5, fout: 0.6 })
  const F = t + 8.4
  s.clearAt(F)
  s.show(s.text('f', 'The way round: sing the whole act again with the same seed, and only that line changed.', 'left:120px;top:330px;width:1680px;' + big(84, C.cream)), F + 0.1)
  const v0 = F + 4.4, vFrom = 5.2, D = 7.6
  s.hide(s.q('f'), v0, 0.2)
  s.video('v', 'a3-nonna', vFrom, v0, D, 'z-index:20')
  s.tl('tl.fromTo("' + s.q('v') + '",{opacity:0},{opacity:1,duration:0.2},' + r3(v0 - t) + ');')
  cue('a3_nonna', vFrom, D + 0.4, v0, { norm_lufs: -16, fin: 0.03, fout: 0.6 })
  s.show(s.text('tg', esc(R7.act3.rerender + ' of the ' + R7.act3.of + ' wrong lines in Act III are made this way. This one was refused first.'), 'left:60px;top:250px;width:520px;padding:18px 24px;background:rgba(18,13,12,.86);z-index:30;' + big(40, C.cream)), v0 + 0.6, { y: 6 })
  s.drift = 1.0
  s.fin(v0 + D - t)
}
// ---------- 9. the night, fast ----------
{
  const s = new Scene('s09', 0, '#000'), t = s.start
  const D = 13.4
  s.video('v', 'a6-run', 8.0, t, D, 'opacity:0.38')
  cue('a6_run', 8.0, D + 0.3, t, { norm_lufs: -19, fin: 0.2, fout: 0.6 })
  const cards = ['Built in one night.', N.session.show_start + ' → ' + N.session.show_end + ' UTC', N.tool_calls.show + ' tool calls', N.subagents.show + ' subagents', 'The lead agent’s memory filled up ' + N.resets.show + ' times.', 'Each time, it read its own notes and carried on.']
  cards.forEach((c, i) => { const a = t + 0.2 + [0, 1.7, 3.4, 5.1, 6.8, 9.8][i]; s.show(s.text('c' + i, esc(c), 'left:0;width:1920px;top:430px;text-align:center;' + big(i < 4 ? 120 : 84, C.cream)), a, { y: 18, d: 0.3 }); if (i < cards.length - 1) s.hide(s.q('c' + i), a + (i < 4 ? 1.55 : 2.85), 0.15) })
  s.drift = 1.0
  s.fin(D)
}
// ---------- 10. encore: the player's line ----------
{
  const s = new Scene('s10', 0, C.maroon), t = s.start
  s.show(s.text('h', 'The last step is the player’s. Type a wrong line; she sings it.', 'left:120px;top:170px;width:1680px;' + big(86, C.cream)), t + 0.15)
  label(s, 'l', 'ENCORE · TOUKO URSIN TYPES HIS MEMO', t + 1.3, { top: 470 })
  const c2 = t + 1.7
  s.words('m', memoW[1].words.map(w => ({ w: w.w, t: c2 + w.s })), 'position:absolute;left:120px;top:530px;width:1680px;' + big(104, C.gold, 'font-style:italic;'))
  cue('memo', memoW[1].from - 0.05, memoW[1].to - memoW[1].from + 0.35, c2 - 0.05, { norm_lufs: -15, fin: 0.04, fout: 0.15 })
  const tries = N.encore.tries
  const vAt = c2 + 3.2, vFrom = 4.0, playV = N.encore.capture.play_at_s
  const on = vAt + (playV - vFrom) + 3.58, done = on + 2.9
  const D = done + 2.6 - t
  s.video('v', 'enc-memo2-4k', vFrom, vAt, t + D - vAt, 'z-index:20;transform-origin:0 0')
  s.tl('tl.fromTo("' + s.q('v') + '",{opacity:0},{opacity:1,duration:0.2},' + r3(vAt - t) + ');')
  s.clearAt(vAt + 0.25); s.tl('tl.to("' + s.q('m') + '",{opacity:0,duration:0.2},' + r3(vAt + 0.25 - t) + ');')
  const zoom = (at, sc, cx, cy, d = 0.8) => s.tl('tl.to("' + s.q('v') + '",{scale:' + sc + ',x:' + (960 - cx * sc).toFixed(0) + ',y:' + (540 - cy * sc).toFixed(0) + ',duration:' + d + ',ease:"power2.inOut"},' + r3(at - t) + ');')
  zoom(vAt + 0.2, 1.6, 900, 330, 1.2)
  zoom(vAt + (playV - vFrom) + 0.5, 1.9, 900, 575, 0.8)
  zoom(on - 0.4, 1.25, 960, 560, 1.0)
  const tg = tries[2].utc + ' UTC · third try, live in the game'
  s.add('<div id="s10-tag" class="k" style="right:60px;top:60px;padding:12px 22px;background:' + C.maroon + ';z-index:30;' + mono(40, C.gold) + '">' + esc(tg) + '</div>')
  onScreen.push(tg)
  s.show('#s10-tag', vAt + 0.3, { y: 0 })
  s.surtitle('su', tries[2].heard, 'Scribe heard every word', on, done + 0.6)
  cue('enc_win', 33.0, D - (vAt + playV - vFrom - t), vAt + (playV - vFrom), { norm_lufs: -16, fin: 0.05, fout: 1.2 })
  s.drift = 1.0
  s.fin(D)
}
// ---------- 11. end ----------
{
  const s = new Scene('s11', 0, C.night), t = s.start
  s.show(s.text('t', 'The Prompter', 'left:0;width:1920px;top:200px;text-align:center;' + big(170, C.cream)), t + 0.1, { y: 30 })
  s.show(s.text('u', 'Play it: hk-season-2.fly.dev', 'left:0;width:1920px;top:420px;text-align:center;' + mono(52, C.gold)), t + 0.5, { y: 6 })
  s.show(s.text('b', 'Built by ' + N.team.name + ' with AI agents (Claude).', 'left:0;width:1920px;top:560px;text-align:center;' + big(70, C.cream, 'font-style:italic;')), t + 0.9)
  s.show(s.text('e', 'Singing: Eleven Music. Listening: ElevenLabs Scribe. Applause and whispers: ElevenLabs Sound Effects.', 'left:260px;width:1400px;top:700px;text-align:center;' + mono(32, '#B9AE9C')), t + 1.3, { y: 4 })
  s.show(s.text('m', 'How it was made, every number with its source: hk-season-2-bts.fly.dev', 'left:260px;width:1400px;top:830px;text-align:center;' + mono(30, '#B9AE9C')), t + 1.7, { y: 4 })
  cue('sfx_applause', 0, 5.0, t, { gain_db: -14, fin: 0.6, fout: 2.0 })
  cue('act1', 39.0, 7.4, t, { norm_lufs: -21, fin: 0.8, fout: 2.5 })
  s.fin(7.4)
}

// room tone under everything: no digital silence anywhere
cue('roomtone', 0, r3(T), 0, { bus: 'bed', norm_lufs: -38, loop: true, fin: 0.5, fout: 1.0 })
const TOTAL = r3(T)

// ---------- write the project ----------
fs.mkdirSync(path.join(OUT, 'compositions'), { recursive: true })
for (const s of scenes) fs.writeFileSync(path.join(OUT, 'compositions', s.id + '.html'), s.html())
const hosts = scenes.map(s => '      <div id="' + s.id + '" data-composition-id="' + s.id + '" data-composition-src="compositions/' + s.id + '.html" data-start="' + s.start + '" data-duration="' + s.dur + '" data-track-index="1" data-track-kind="graphics" data-width="1920" data-height="1080"></div>')
fs.writeFileSync(path.join(OUT, 'index.html'), '<!doctype html>\n<html>\n  <head>\n    <meta charset="utf-8">\n    <title>One Wrong Line</title>\n    <script src="https://cdn.jsdelivr.net/npm/gsap@3.14.2/dist/gsap.min.js"></script>\n    <style>html,body{margin:0;background:#000}#main{position:relative;width:1920px;height:1080px;overflow:hidden}</style>\n  </head>\n  <body>\n    <div id="main" data-composition-id="main" data-width="1920" data-height="1080" data-duration="' + TOTAL + '">\n' + hosts.join('\n') + '\n      <audio id="mix" class="clip" data-start="0" data-duration="' + TOTAL + '" data-track-index="20" data-volume="1" src="assets/a/mix.wav"></audio>\n    </div>\n    <script>\n      window.__timelines = window.__timelines || {};\n      window.__timelines["main"] = gsap.timeline({ paused: true });\n    </script>\n  </body>\n</html>\n')
// audio cue list for tools/mix.py
const sources = { ...SRC.audio }
for (const c of cues) if (c.take) { sources[c.src] = SRC.game + '/web/audio/act' + c.take.act + '/' + takeFile(c.take); c.from = 0 }
function takeFile(t) { const d = J(SRC.game + '/web/data/act' + t.act + '.json'); const L = d.lines[t.line]; const k = L.takes.findIndex(x => x && x.it === t.it); return L.takes[k].file }
// a take clip starts at start_ms of the act; begin just before the sung onset
for (const c of cues) if (c.take) { const d = J(SRC.game + '/web/data/act' + c.take.act + '.json'); const L = d.lines[c.take.line]; const tk = L.takes.find(x => x && x.it === c.take.it); c.from = r3(Math.max(0, (L.onset_ms - tk.start_ms) / 1000 - 0.08)); delete c.take }
fs.writeFileSync(path.join(OUT, 'cues.json'), JSON.stringify({ total: TOTAL, sources, cues }, null, 1))
fs.writeFileSync(path.join(OUT, 'onscreen.json'), JSON.stringify(onScreen, null, 1))
console.log(JSON.stringify({ total: TOTAL, scenes: scenes.map(s => s.id + '@' + s.start + '+' + s.dur), cues: cues.length }))

