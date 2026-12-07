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
const memoW = D('memo_words.json'), refusals = D('act3_refusals.json'), a3calls = D('act3_calls.json'), gate = D('gate_example.json'), R7 = N.recipe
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
  show(sel, at, o = {}) { if (at - this.start < 0.35) { at = this.start + 0.02; o = { ...o, d: Math.min(o.d ?? 0.5, 0.22) } } const y = o.y ?? 26; this.tl('tl.fromTo("' + sel + '",{opacity:0,y:' + y + '},{opacity:1,y:0,duration:' + (o.d ?? 0.5) + ',ease:"power3.out"},' + r3(at - this.start) + ');'); return sel }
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
const cue = (src, from, dur, at, o = {}) => cues.push({ src, from: r3(from), dur: r3(dur), at: r3(at), bus: 'voice', ...o })   // foreground: ducks the score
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
const label = (s, x, txt, at, o = {}) => s.show(s.text(x, esc(txt), 'left:' + (o.left ?? 120) + 'px;top:' + (o.top ?? 96) + 'px;z-index:' + (o.z ?? 30) + ';letter-spacing:0.06em;' + (o.bg ? 'background:' + o.bg + ';padding:6px 16px;' : '') + mono(o.size ?? 34, o.color ?? C.gold)), at, { y: 6 })
const step = (s, n, title, at) => { label(s, 'sn', n + ' / 4', at, { top: 80 }); s.show(s.text('st', esc(title), 'left:120px;top:128px;width:1680px;' + big(84, C.cream)), at + 0.15, { y: 16 }) }
// a playhead over a waveform strip: left x, top y, width w, height h, moving for d seconds from at
const playhead = (s, x, left, top, w, h, at, d, color = C.gold) => {
  s.add('<div id="' + s.id + '-' + x + '" class="k" style="left:' + left + 'px;top:' + top + 'px;width:4px;height:' + h + 'px;background:' + color + ';z-index:32"></div>')
  s.tl('tl.set("' + s.q(x) + '",{opacity:1},' + r3(at - s.start) + ');tl.fromTo("' + s.q(x) + '",{x:0},{x:' + w + ',duration:' + d + ',ease:"none",immediateRender:false},' + r3(at - s.start) + ');tl.set("' + s.q(x) + '",{opacity:0},' + r3(at + d - s.start) + ');')
}
const img = (s, x, src, at, style) => { s.add('<img id="' + s.id + '-' + x + '" class="k" src="assets/img/' + src + '" style="' + style + '">'); s.show(s.q(x), at, { y: 0, d: 0.3 }); return s.q(x) }
const shotAt = (id) => { const j = shot(id); const f = JSON.parse(j.dumps.film); const go = j.marks.find(m => m.label === 'go').t; return (perf) => go + (perf - f.mark) }

const bgVideo = (s, src, from, dur, op = 0.2) => { s.video('bg', src, from, s.start, dur, 'opacity:' + op + ';z-index:0'); s.drift = 1.0 }
// ---------- 1. cold open: six wrong lines, cut on each sung onset ----------
const GA = { 1: A1, 2: A2, 3: A3, 4: GD(4), 5: GD(5), 6: GD(6) }
// narration: one ElevenLabs text-to-speech line per beat (film/vo.json, tools/vo.py); returns its length in s
const VOJ = (k) => J(SRC.audio['vo_n_' + k].replace(/\.mp3$/, '.json'))
const vo = (k, at) => { const d = r3(VOJ(k).end.at(-1) + 0.15); cue('vo_n_' + k, 0, d, at, { norm_lufs: -16, fin: 0.01, fout: 0.08, bus: 'voice' }); return d }
const takeOf = (shotId, line) => { const j = shot(shotId), f = JSON.parse(j.dumps.film), go = j.marks.find(m => m.label === 'go').t; const e = f.log.find(e => e.kind === 'take' && e.line === line); const act = +e.act.replace('act', ''); const L = GA[act].lines[line]; const tk = L.takes.find(x => x && e.file.endsWith('/' + x.file)); return { act, L, tk, onset: r3(go + e.sw - f.mark + (L.onset_ms - tk.start_ms) / 1000), back: r3(go + e.back - f.mark), opera: GA[act].source_ref.opera.split(',')[0] } }
{
  const s = new Scene('s01', 0, '#000'), t = s.start
  const M = [['open-a1', 0, 'open_a1'], ['a4-mont', 0, 'a4_mont'], ['a6-mont', 0, 'a6_mont']]
  s.add('<div style="position:absolute;left:0;top:640px;width:1920px;height:440px;background:linear-gradient(180deg,rgba(0,0,0,0),rgba(10,6,6,.86) 45%);z-index:25"></div>')
  let at = t, M0end = t
  M.forEach(([id, line, wav], i) => {
    const k = takeOf(id, line), pre = i === 0 ? 3.4 : 0.3, D = r3(i === 0 ? k.back - k.onset + pre + 0.3 : Math.min(3.1, k.back - k.onset + 0.1)), from = r3(k.onset - pre)
    s.video('v' + i, id, from, at, D, 'z-index:' + (2 + i) + ';transform-origin:50% 42%')
    s.tl('tl.fromTo("' + s.q('v' + i) + '",{scale:1.16},{scale:1.22,duration:' + D + ',ease:"none"},' + r3(at - t) + ');')
    cue(wav, from, D + 0.06, at, { norm_lufs: -15, fin: 0.01, fout: 0.06 })
    const op = s.text('o' + i, esc(k.opera), 'left:120px;top:690px;z-index:30;letter-spacing:0.04em;' + mono(36, C.gold))
    const or = s.text('r' + i, esc(k.L.en), 'left:120px;top:752px;width:1680px;z-index:30;text-decoration:line-through;text-decoration-thickness:3px;' + big(52, 'rgba(246,240,228,.62)'))
    const wr = s.text('w' + i, esc(k.tk.en), 'left:120px;top:830px;width:1680px;z-index:30;' + big(fit(k.tk.en, 108, 1680), C.gold, 'font-style:italic;font-weight:500;'))
    s.tl('tl.set(["' + op + '","' + or + '"],{opacity:1},' + r3(at - t + pre - 0.3) + ');')
    s.show(wr, at + pre + 0.05, { y: 18, d: 0.3 })
    s.tl('tl.set(["' + op + '","' + or + '","' + wr + '"],{opacity:0},' + r3(at + D - t) + ');')
    at = r3(at + D); if (i === 1) M0end = at
  })
  s.add('<div id="s01-pg" class="k" style="left:0;top:0;width:1920px;height:300px;background:linear-gradient(180deg,rgba(10,6,6,.98) 0,rgba(10,6,6,.98) 66%,rgba(10,6,6,0));z-index:28"></div>')
  const pr = s.text('pr', 'An opera game AI agents made in one night. Miss your cue, and she sings the wrong line.', 'left:160px;width:1600px;top:40px;text-align:center;z-index:30;' + big(72, C.cream))
  s.tl('tl.set(["' + s.q('pg') + '","' + pr + '"],{opacity:1},0.15);tl.to("' + pr + '",{opacity:0,duration:0.3},' + r3(M0end - t - 0.3) + ');')
  s.drift = 1.0
  s.fin(at - t)
}
// ---------- 2. title over the game ----------
{
  const s = new Scene('s02', 0, '#000'), t = s.start, vd = vo('intro', t + 0.4), D = r3(Math.max(vd + 0.6, 6))
  s.video('bg', 'a4-run', 12.0, t, D, 'opacity:0.3;z-index:0')
  s.show(s.text('nl', 'Narration: an ElevenLabs AI voice', 'left:0;width:1920px;top:950px;padding:14px 0;background:rgba(18,13,12,.92);text-align:center;z-index:30;letter-spacing:0.05em;' + mono(32, '#C9BEAC')), t + 0.6, { y: 4 })
  s.add('<div style="position:absolute;inset:0;background:rgba(18,13,12,.55);z-index:1"></div>')
  s.show(s.text('t', 'One Wrong Line', 'left:0;width:1920px;top:280px;text-align:center;z-index:30;' + big(176, C.cream)), t + 0.1, { y: 30 })
  s.show(s.text('b', 'How AI agents (Claude) built The Prompter in one night, and how ' + N.team.name + ' directed them.', 'left:260px;width:1400px;top:560px;text-align:center;z-index:30;' + big(58, C.gold, 'font-style:italic;')), t + 0.8)
  s.drift = 1.0
  s.fin(D)
}
// ---------- 3. the human direction ----------
{
  const s = new Scene('s03', 0, C.maroon), t = s.start
  label(s, 'l1', N.memo.date.toUpperCase() + ' · ' + N.team.name.toUpperCase() + '’S VOICE MEMO · WORDS AS SCRIBE HEARD THEM', t + 0.15)
  const c1 = t + 0.6
  s.words('m1', memoW[0].words.map(w => ({ w: w.w, t: c1 + w.s })), 'position:absolute;left:120px;top:250px;width:1680px;' + big(104, C.cream))
  cue('memo', memoW[0].from - 0.05, memoW[0].to - memoW[0].from + 0.3, c1 - 0.05, { norm_lufs: -15, fin: 0.04, fout: 0.15, bus: 'voice' })
  img(s, 'wm1', 'w-memo1.png', c1 - 0.3, 'left:120px;top:560px;width:1680px;height:110px;z-index:5')
  playhead(s, 'pm1', 120, 552, 1680, 126, c1, memoW[0].to - memoW[0].from, C.cream)
  const r0 = c1 + (memoW[0].to - memoW[0].from) + 0.5
  s.clearAt(r0); s.tl('tl.to(["' + ['m1', 'wm1'].map(x => s.q(x)).join('","') + '"],{opacity:0,duration:0.25},' + r3(r0 - t) + ');')
  // before: the agents' first game, with the narrator
  const vb = vo('brief', r0 + 0.3), RD = r3(vb + 0.6)
  s.video('ru', 'runo', 14.0, r0, RD, 'z-index:10;transform-origin:50% 30%')
  s.tl('tl.fromTo("' + s.q('ru') + '",{opacity:0},{opacity:1,duration:0.3},' + r3(r0 - t) + ');')
  cue('runo', 14.0, RD + 0.2, r0, { norm_lufs: -20, fin: 0.2, fout: 0.6 })
  const RU = N.runo
  s.show(s.text('rb', esc(RU.from_utc + ' to ' + RU.to_utc + ' UTC · the agents’ first game: Runo, singing Finnish folk verse'), 'left:120px;top:720px;padding:16px 26px;background:rgba(18,13,12,.92);z-index:30;' + big(54, C.cream)), r0 + 2.5, { y: 8 })
  s.show(s.text('rc', esc('their own AI judges: ' + RU.judges_r1.join(' and ') + ' of 10'), 'left:120px;top:850px;padding:12px 26px;background:rgba(18,13,12,.92);z-index:30;' + big(54, C.gold, 'font-style:italic;')), r0 + 5.6, { y: 6 })
  const n0 = r0 + RD
  s.clearAt(n0); s.tl('tl.set("' + s.q('ru') + '",{opacity:0},' + r3(n0 - t) + ');')
  label(s, 'l2', '6 DECEMBER · ' + N.note.sent_utc + ' UTC · FROM HIS MESSAGE TO THE AGENTS, AS TYPED', n0 + 0.1)
  const times = s.type('nt', N.note.text.replace('competeing', 'competeing [sic]') + ' […]', n0 + 0.4, 95, 'position:absolute;left:120px;top:200px;width:1680px;' + big(76, C.cream))
  const nEnd = times[times.length - 1]
  cues.push({ clicks: times.filter((_, i) => i % 2 === 0), gain_db: -27, bus: 'bed' })
  const a0 = nEnd + 1.3
  s.clearAt(a0); s.tl('tl.to("' + s.q('nt') + '",{opacity:0,duration:0.25},' + r3(a0 - t) + ');')
  const vn = vo('note', a0 + 0.2)
  label(s, 'l3', 'THE LEAD AGENT’S SESSION LOG, ' + N.after_note.from_utc + ' TO ' + N.after_note.to_utc + ' UTC: ' + N.after_note.agents + ' AGENTS STARTED', a0 + 0.1)
  const FL = [[RU.dropped_utc + ' UTC · Runo dropped', C.cream], [N.ideas.ideas + ' ideas → ' + N.ideas.spikes + ' prototypes → ' + N.ideas.judges + ' AI judges', C.cream]]
  FL.forEach(([x, c], i) => s.show(s.text('fl' + i, esc(x), 'left:120px;top:' + (230 + i * 150) + 'px;' + big(96, c)), a0 + 0.6 + i * 1.6, { y: 14 }))
  cues.push({ clicks: [r3(a0 + 0.6), r3(a0 + 2.2)], gain_db: -21, bus: 'bed' })
  const w0 = a0 + 0.6 + 2 * 1.6 + 0.6
  s.show(s.text('x3', 'Prototype 8: The Prompter.', 'left:120px;top:560px;' + big(120, C.gold, 'font-style:italic;')), w0, { y: 14 })
  s.fin(Math.max(w0 + 1.6, a0 + vn + 0.5) - t)
}
// ---------- 3p. how it plays: the game design ----------
{
  const s = new Scene('s03p', 0, '#000'), t = s.start, DS = N.design
  // a real hit in Act IV: the card reaches the candle, the whisper lands as the line starts
  const pa = vo('play_a', t + 0.2), hit = 7.9, vA = r3(hit - Math.max(pa + 0.5, 4.0)), DA = r3(hit - vA + 2.6)
  s.video('va', 'a4-run', vA, t, DA, 'z-index:2')
  cue('a4_run', vA, DA + 0.1, t, { norm_lufs: -19, fin: 0.1, fout: 0.15 })
  s.hide(label(s, 'la', 'THE GAME · ACT IV, A REAL RUN', t + 0.2, { top: 205, z: 31, left: 110, bg: 'rgba(18,13,12,.88)' }), t + DA - 0.2)
  over(s, 'oa', 'Tap one beat early: when the card reaches the candle.', t + 0.4, t + DA - 0.2, { top: 265, size: 64, w: 1500 })
  // two slips in a row in Act I: the second wrong line is the 2nd-slip take
  const t1 = t + DA, k1 = takeOf('a1-mont', 1), pb = vo('play_b', t1 + 0.2), vB = r3(k1.onset - Math.max(pb + 0.5, 3.0)), DB = r3(k1.onset - vB + 3.0)
  s.video('vb', 'a1-mont', vB, t1, DB, 'z-index:3')
  cue('a1_mont', vB, DB + 0.1, t1, { norm_lufs: -19, fin: 0.05, fout: 0.15 })
  s.hide(label(s, 'lb', 'ACT I · ' + DS.slips + ' SLIPS IN A ROW GET ' + DS.slips + ' DIFFERENT WRONG LINES', t1 + 0.2, { top: 205, z: 31, left: 110, bg: 'rgba(18,13,12,.88)' }), t1 + DB - 0.2)
  over(s, 'ob', '2nd slip in a row: “' + k1.tk.en + '”', t1 + (k1.onset - vB) + 0.05, t1 + DB - 0.2, { top: 265, size: 64, w: 1600, extra: 'color:' + C.gold + ';font-style:italic;' })
  // the cues come from the recording
  const t2 = t1 + DB, pc = vo('play_c', t2 + 0.2), DC = r3(Math.max(pc + 0.8, 4.2))
  s.video('vc', 'a4-run', 12.0, t2, DC, 'z-index:4;opacity:0.35')
  s.add('<div id="s03p-cb" class="k" style="left:0;top:0;width:1920px;height:1080px;background:rgba(18,13,12,.6);z-index:5"></div>')
  s.tl('tl.set("#s03p-cb",{opacity:1},' + r3(t2 - t) + ');')
  s.show(s.text('fa', 'Every cue is timed from the recording itself, with ElevenLabs Forced Alignment.', 'left:120px;top:300px;width:1680px;z-index:31;' + big(84, C.cream)), t2 + 0.2)
  s.show(s.text('fn', DS.fa_lines + ' of ' + DS.onsets + ' line cues from Forced Alignment, ' + DS.scribe_lines + ' from Scribe', 'left:120px;top:700px;z-index:31;' + mono(40, '#C9BEAC')), t2 + 1.3, { y: 4 })
  s.show(s.text('fm', 'Maestro level: ' + DS.maestro_cues + ' syllable cues · timing windows ' + DS.windows, 'left:120px;top:620px;z-index:31;' + mono(40, C.gold)), t2 + 1.0, { y: 4 })
  s.drift = 1.0
  s.fin(t2 + DC - t)
}
// ---------- 4. step 1: compose once, keep it ----------
{
  const s = new Scene('s04', 0, C.night), t = s.start
  const vh = vo('how', t + 0.2)
  const s1 = t + 0.1
  label(s, 'pb', 'HIS HACKATHON FRAMEWORK (PLAYBOOK.md): “MAKE THE HARD PART VISIBLE IN THE DEMO”', t + 0.3, { top: 990, size: 30, color: '#C9BEAC' })
  step(s, 1, 'Compose the aria once, and keep it editable.', s1)
  const js = [
    ['POST /v1/music/detailed', C.gold],
    ['"model_id": "' + R7.compose.model + '",', C.cream],
    ['"store_for_inpainting": true,', C.gold],
    ['"composition_plan": {"chunks": [', C.cream],
    ['  {"text": "[Instrumental Intro]", "duration_ms": ' + R7.compose.intro_ms + '},', C.cream],
    ['  {"text": "' + A1.lines[0].it + '", "duration_ms": ' + R7.compose.line_ms + '},', C.cream],
    ['  … one chunk per line, ' + R7.compose.lines + ' in all ]}', '#C9BEAC'],
  ]
  js.forEach(([l, c], i) => s.show(s.text('j' + i, esc(l), 'left:120px;top:' + (280 + i * 60) + 'px;white-space:pre;' + mono(38, c)), s1 + 0.4 + i * 0.1, { y: 6, d: 0.3 }))
  img(s, 'wf', 'w-orig-full.png', s1 + 0.6, 'left:120px;top:760px;width:1680px;height:150px;z-index:5')
  s.show(s.text('wl', 'Act I: ' + R7.compose.act_s + ' s of new music · words: ' + R7.compose.words + ', public domain', 'left:120px;top:935px;' + mono(36, '#C9BEAC')), s1 + 0.8, { y: 4 })
  const a0 = t + 3.4, dur = 5.6
  const sk0 = 1.6   // the first 1.6 s of the act are near silence
  cue('act1', sk0, dur - sk0 + 0.9, a0, { norm_lufs: -17, fin: 0.15, fout: 0.8 })
  playhead(s, 'ph', 120 + 1680 * sk0 / R7.compose.act_s, 750, 1680 * (dur - sk0) / R7.compose.act_s, 170, a0, dur - sk0)
  s.tl('tl.to("' + s.q('j5') + '",{color:"' + C.gold + '",duration:0.2},' + r3(a0 + 6.0 - t) + ');')
  s.fin(a0 - t + dur + 0.6)
}
// ---------- 5. step 2: one line again ----------
{
  const s = new Scene('s05', 0, C.night), t = s.start
  const v2 = vo('step2', t + 0.2)
  step(s, 2, 'Ask for that one line again, with new words.', t + 0.1)
  const X = (sec) => 120 + sec / R7.compose.act_s * 1680
  const blocks = [[0, 6, 'keep ' + R7.inpaint.keep_a, C.cream, false], [6, 11, 'sing ' + R7.inpaint.sing, C.gold, true], [11, 51, 'keep ' + R7.inpaint.keep_b, C.cream, false]]
  blocks.forEach(([a, b, lab, c, fill], i) => {
    s.add('<div id="s05-b' + i + '" class="k" style="left:' + X(a).toFixed(0) + 'px;top:330px;width:' + (X(b) - X(a) - 6).toFixed(0) + 'px;height:110px;box-sizing:border-box;border:3px solid ' + c + ';background:' + (fill ? c : 'transparent') + ';z-index:6"></div>')
    s.show('#s05-b' + i, t + 0.5 + i * 0.3, { y: 10 })
    s.show(s.text('bl' + i, esc(lab), 'left:' + (X(a) + 14).toFixed(0) + 'px;top:' + [268, 456, 362][i] + 'px;white-space:nowrap;z-index:7;' + mono(38, i === 1 ? C.gold : C.cream)), t + 0.6 + i * 0.3, { y: 6 })
  })
  const sk = A1.lines[0].takes[0]
  s.show(s.text('nw', esc('new words: “' + sk.it + '” (' + sk.en + ')'), 'left:120px;top:560px;' + big(60, C.gold, 'font-style:italic;')), t + 1.5)
  s.show(s.text('src', 'the real request, plan_w00_t1_k1.json · answered in ' + N.socks.secs + ' s', 'left:120px;top:650px;' + mono(34, '#C9BEAC')), t + 1.7, { y: 4 })
  s.video('tp', 'term-plan', 0, t + 2.0, 2.9, 'left:120px;top:710px;width:1680px;height:330px;object-fit:cover;object-position:0 0;z-index:3')
  s.tl('tl.fromTo("' + s.q('tp') + '",{opacity:0},{opacity:1,duration:0.2},2.0);')
  const L0 = t + Math.max(5.1, v2 - 1.0)
  s.clearAt(L0); s.tl('tl.to(["#s05-b0","#s05-b1","#s05-b2"],{opacity:0,duration:0.25},' + r3(L0 - t) + ');')
  const row = (k, y, lab, png, txt, at) => {
    s.show(s.text('rl' + k, lab, 'left:120px;top:' + y + 'px;letter-spacing:0.06em;' + mono(40, k ? C.gold : C.cream)), at - 0.6, { y: 4 })
    img(s, 'rw' + k, png, at - 0.6, 'left:120px;top:' + (y + 60) + 'px;width:1680px;height:190px;z-index:5')
    const z0 = 120 + (6 - 4) / 8 * 1680, z1 = 120 + (11 - 4) / 8 * 1680
    s.add('<div id="' + s.id + '-zb' + k + '" class="k" style="left:' + z0.toFixed(0) + 'px;top:' + (y + 56) + 'px;width:' + (z1 - z0).toFixed(0) + 'px;height:198px;background:' + (k ? 'rgba(226,192,122,.16)' : 'rgba(246,240,228,.08)') + ';z-index:4"></div>')
    s.show(s.q('zb' + k), at - 0.6, { y: 0 })
    s.show(s.text('rt' + k, esc(txt), 'left:' + z0.toFixed(0) + 'px;top:' + (y + 262) + 'px;width:' + (z1 - z0).toFixed(0) + 'px;text-align:center;' + big(50, k ? C.gold : C.cream, 'font-style:italic;')), at + 1.9, { y: 6 })
    playhead(s, 'ph' + k, 120, y + 54, 1680, 202, at, 8.0, k ? C.gold : C.cream)
    cue(k ? 'socks_full' : 'act1', 4.0, 8.0, at, { norm_lufs: -16, fin: 0.05, fout: 0.2 })
  }
  row(0, 250, 'ORIGINAL', 'w-ab-orig.png', A1.lines[0].en, L0 + 0.6)
  row(1, 620, 'THE SAME 8 SECONDS, ONE LINE RE-SUNG', 'w-ab-socks.png', sk.en, L0 + 8.9)
  s.fin(L0 + 17.1 - t)
}
// ---------- 5b. the test ----------
{
  const s = new Scene('s05b', 0, C.night), t = s.start
  const vt = vo('test', t + 0.2)
  s.show(s.text('q', 'Change one line, or sing the whole song again?', 'left:120px;top:130px;width:1680px;' + big(76, C.cream)), t + 0.1)
  s.show(s.text('q2', '30 lines, fixed in git before any music was made', 'left:120px;top:250px;' + mono(40, '#C9BEAC')), t + 1.0, { y: 4 })
  s.still('tm', 'term-prereg.jpg', t + 1.2, 'left:120px;top:330px;width:1680px;height:300px;object-fit:cover;object-position:0 0;z-index:3')
  s.tl('tl.to("' + s.q('tm') + '",{opacity:0,duration:0.2},4.3);')
  s.show(s.text('n', N.baseline.primary, 'left:0;width:1920px;top:380px;text-align:center;' + big(220, C.gold, 'font-weight:600;')), t + 4.6, { y: 20 })
  s.show(s.text('d', 'changing one line was closer to the original', 'left:0;width:1920px;top:660px;text-align:center;' + big(60, C.cream)), t + 5.0, { y: 8 })
  s.show(s.text('d2', 'measured: log-mel correlation of the kept music with the original song', 'left:0;width:1920px;top:770px;text-align:center;' + mono(34, '#C9BEAC')), t + 5.4, { y: 4 })
  s.fin(Math.max(vt + 1.6, 8.8))
}
// ---------- 6. step 3: Scribe listens ----------
{
  const s = new Scene('s06', 0, C.night), t = s.start
  bgVideo(s, 'a2-gelato', 0, 17.6, 0.07)
  step(s, 3, 'Let Scribe listen. Keep a take only if it hears ' + R7.gate.rule_pct + '% of the words.', t + 0.1)
  const v3 = vo('step3a', t + 0.2), A = t + v3 + 0.6
  const L = A2.lines[4], tk = L.takes[1]
  s.show(s.text('ln', esc('“' + tk.it + '” (' + tk.en + ')'), 'left:120px;top:310px;' + mono(50, C.gold)), t + 0.7, { y: 4 })
  const g1 = gate.rows.find(r => r.take.endsWith('k1')), g2 = gate.rows.find(r => r.take.endsWith('k2'))
  const row = (k, y, png, at, heard, pct, verdict, color, src) => {
    s.show(s.text('tl' + k, 'TAKE ' + (k + 1) + ' · SCRIBE HEARD', 'left:120px;top:' + y + 'px;letter-spacing:0.06em;' + mono(40, C.cream)), at - 0.5, { y: 4 })
    img(s, 'tw' + k, png, at - 0.5, 'left:120px;top:' + (y + 56) + 'px;width:1680px;height:160px;z-index:5')
    playhead(s, 'tp' + k, 120, y + 50, 1680, 172, at, 5.0, C.cream)
    cue(src, 17.6, 5.0, at, { norm_lufs: -16, fin: 0.03, fout: 0.2 })
    s.show(s.text('th' + k, esc('“' + heard + '”'), 'left:120px;top:' + (y + 222) + 'px;' + mono(52, C.cream)), at + 5.1, { y: 4 })
    s.show(s.text('tv' + k, esc(pct + ' · ' + verdict), 'right:120px;top:' + (y + 216) + 'px;text-align:right;' + big(60, color, 'font-weight:600;')), at + 5.3, { y: 6 })
  }
  row(0, 390, 'w-gel1.png', A, g1.heard, R7.gate.take1_pct, 'thrown away', '#ff6b6b', 'gel1')
  row(1, 690, 'w-gel2.png', A + 5.9, g2.heard, R7.gate.take2_pct, 'kept', '#9fd9a0', 'gel2')
  s.fin(A + 5.9 + 6.2 - t)
}
// ---------- 7. step 4: hear the drift, then the switch in the game ----------
{
  const s = new Scene('s07', 0, C.night), t = s.start, S4 = N.step4, PPS = 1680 / (S4.pre_s + S4.line_to_s - S4.line_from_s)
  step(s, 4, 'Hide the drift: play the original, switch to the take only for the line.', t + 0.1)
  const v4 = vo('step4a', t + 0.2)
  const r1 = t + Math.max(v4 - 2.6, 2.4), r2 = r1 + S4.pre_s + 0.4, X = 120, W = Math.round(S4.pre_s * PPS)
  s.show(s.text('o1', 'THE ORIGINAL, ' + S4.pre_s + ' S BEFORE THE LINE', 'left:120px;top:340px;letter-spacing:0.06em;' + mono(40, C.cream)), t + 0.8, { y: 4 })
  img(s, 'ow', 'w-a2orig.png', t + 0.8, 'left:' + X + 'px;top:400px;width:' + W + 'px;height:150px;z-index:5')
  playhead(s, 'op', X, 394, W, 162, r1, S4.pre_s, C.cream)
  cue('a2_orig', S4.line_from_s - S4.pre_s, S4.pre_s, r1, { norm_lufs: -16, fin: 0.03, fout: 0.08 })
  s.show(s.text('o2', 'THE RE-SUNG TAKE, THE SAME ' + S4.pre_s + ' S: CLOSE, BUT NOT THE SAME', 'left:120px;top:600px;letter-spacing:0.06em;' + mono(40, C.gold)), r2 - 0.5, { y: 4 })
  s.add('<div id="s07-twc" class="k" style="left:' + X + 'px;top:660px;width:' + W + 'px;height:150px;overflow:hidden;z-index:5"><img src="assets/img/w-a2take.png" style="position:absolute;left:0;top:0;width:1680px;height:150px"></div>')
  s.show(s.q('twc'), r2 - 0.5, { y: 0, d: 0.3 })
  playhead(s, 'tp', X, 654, W, 162, r2, S4.pre_s, C.gold)
  cue('a2_take', S4.line_from_s - S4.pre_s, S4.pre_s, r2, { norm_lufs: -16, fin: 0.03, fout: 0.08 })
  const v4b = vo('step4b', r2 + S4.pre_s + 0.3)
  const g0 = r2 + S4.pre_s + 0.3 + v4b + 0.1, GD = 7.2, vFrom = 5.0
  s.clearAt(g0); s.tl('tl.to(["' + ['ow', 'op', 'twc', 'tp', 'o1', 'o2'].map(x => s.q(x)).join('","') + '"],{opacity:0,duration:0.25},' + r3(g0 - 0.3 - t) + ');')
  s.video('v', 'a2-gelato', vFrom, g0, GD, 'z-index:2;transform-origin:50% 40%')
  s.tl('tl.fromTo("' + s.q('v') + '",{opacity:0},{opacity:1,duration:0.3},' + r3(g0 - t) + ');tl.fromTo("' + s.q('v') + '",{scale:1.12},{scale:1.18,duration:' + GD + ',ease:"none"},' + r3(g0 - t) + ');')
  cue('a2_gelato', vFrom, GD + 0.4, g0 - 0.1, { norm_lufs: -15, fin: 0.1, fout: 0.6 })
  s.show(s.text('tg', esc('IN THE GAME: the original plays, then a ' + R7.switch.xf_ms + ' ms crossfade into the take on the line’s downbeat, and back when it ends.'), 'left:0;top:820px;width:1920px;padding:22px 120px;box-sizing:border-box;background:rgba(18,13,12,.9);z-index:30;' + big(48, C.cream)), g0 + 0.4, { y: 6 })
  s.drift = 1.0
  s.fin(g0 + GD - t)
}
// ---------- 8. the conflict: Act III ----------
{
  const s = new Scene('s08', 0, C.night), t = s.start
  const va = vo('act3', t + 0.3)
  s.show(s.text('h', 'One act was flagged.', 'left:120px;top:100px;' + big(120, C.gold)), t + 0.15)
  s.show(s.text('h2', 'The game’s third act · Libiamo: Verdi and Piave, ' + R7.act3.year + ' · public domain', 'left:124px;top:240px;' + mono(40, C.cream)), t + 0.7, { y: 4 })
  const msg = refusals.rows[0].message
  s.show(s.text('m', esc('Eleven Music, ' + R7.act3.status + ' ' + R7.act3.reason + ': “' + msg + '”'), 'left:120px;top:315px;width:1680px;' + big(42, C.cream, 'font-style:italic;')), t + 1.6, { y: 8 })
  cue('act3', 0.9, 7.2, t - 0.2, { norm_lufs: -20, fin: 0.2, fout: 0.08 })
  const rows = a3calls.rows, R0 = t + 3.0, span = 3.6
  const t0 = (u) => { const [h, m, x] = u.split(':').map(Number); return h * 3600 + m * 60 + x }
  const a = t0(rows[0].utc), b = t0(rows[rows.length - 1].utc)
  const ticks = rows.map(r => r3(R0 + (t0(r.utc) - a) / (b - a) * span))
  s.show(s.text('fr', 'the first 14 of ' + R7.act3.refused + ' refused requests:', 'left:120px;top:448px;' + big(44, '#E9DFCC', 'font-style:italic;')), R0 - 0.4, { y: 4 })
  rows.slice(0, 14).forEach((r, i) => s.show(s.text('r' + i, esc(r.utc + '  ' + r.status + '  ' + r.name), 'left:' + (120 + (i % 2) * 860) + 'px;top:' + (520 + Math.floor(i / 2) * 52) + 'px;white-space:nowrap;' + mono(36, '#ff7b7b')), ticks[i], { y: 0, d: 0.08 }))
  cues.push({ clicks: ticks, gain_db: -19, bus: 'bed' })
  const E = R0 + span + 0.25
  s.show(s.text('c', R7.act3.refused + ' requests refused, ' + R7.act3.first_utc + ' to ' + R7.act3.last_utc + ' UTC', 'left:120px;top:880px;' + big(66, C.cream)), E, { y: 8 })
  s.show(s.text('c2', 'words: Piave, public domain · music: new · a retry on ' + N.act3_retry.date + ' was accepted', 'left:120px;top:975px;width:1680px;' + mono(34, '#C9BEAC')), E + 0.4, { y: 4 })
  const F = E + 3.2
  s.clearAt(F)
  s.show(s.text('f', 'So the agents rendered that act again in full: the same seed, the new line.', 'left:120px;top:340px;width:1680px;' + big(90, C.cream)), F + 0.1)
  s.show(s.text('f2', 'In the whole game, ' + N.takes_kind.inpaint + ' of the ' + N.takes_kind.of + ' wrong lines are changed in place; ' + N.takes_kind.rerender + ' are sung again in full.', 'left:120px;top:620px;width:1680px;' + mono(40, '#C9BEAC')), F + 0.8, { y: 4 })
  s.fin(Math.max(F + 3.6, t + va + 0.8) - t)
}
// ---------- 8b. finale: the re-render in the game, then the curtain ----------
{
  const s = new Scene('s08b', 0, '#000'), t = s.start
  const k0 = takeOf('a3-nonna', 0), k1 = takeOf('a3-nonna', 1), vFrom = r3(k0.onset - 1.2), PLAY = r3(k1.back - vFrom + 0.8), D = PLAY
  s.video('v', 'a3-nonna', vFrom, t, D, 'z-index:2;transform-origin:50% 40%')
  s.tl('tl.fromTo("' + s.q('v') + '",{scale:1.1},{scale:1.2,duration:' + D + ',ease:"none"},0);')
  cue('a3_nonna', vFrom, PLAY + 0.3, t - 0.1, { norm_lufs: -15, fin: 0.1, fout: 0.5 })
  s.show(s.text('tg', esc(R7.act3.rerender + ' of the ' + R7.act3.of + ' Act III wrong lines are made this way. This one, “that grandma cooks”, was refused first.'), 'left:120px;top:60px;width:1100px;padding:18px 26px;background:rgba(18,13,12,.86);z-index:30;' + big(46, C.cream)), t + 0.4, { y: 6 })
  s.hide(s.q('tg'), t + 4.6)
  s.drift = 1.0
  s.fin(D)
}
// ---------- 10. encore: the player's line, his memo line sung; applause and the curtain ----------
{
  const s = new Scene('s10', 0, C.maroon), t = s.start
  const ve = vo('encore', t + 0.2)
  const h = s.text('h', 'Last, the player gets the same tool: type any line, and she sings it.', 'left:120px;top:110px;width:1680px;' + big(80, C.cream))
  s.show(h, t + 0.15)
  const tries = N.encore.tries
  // his own voice first: the memo line he spoke on 1 Dec
  const mw = memoW[1], k0 = mw.words.findIndex(w => w.w === 'and'), base = mw.words[k0].s, ml = mw.to - mw.from - base
  const m0 = t + ve + 0.4
  label(s, 'lm', N.memo.date.toUpperCase() + ' · ' + N.team.name.toUpperCase() + '’S VOICE MEMO', m0 - 0.3, { top: 360, size: 34 })
  s.words('mw', mw.words.slice(k0).map(w => ({ w: w.w, t: m0 + w.s - base })), 'position:absolute;left:120px;top:430px;width:1680px;' + big(130, C.gold, 'font-style:italic;'))
  cue('memo', mw.from + base - 0.05, ml + 0.3, m0 - 0.05, { norm_lufs: -15, fin: 0.04, fout: 0.15, bus: 'voice' })
  const vAt = m0 + ml + 0.5, vFrom = 5.6, playV = N.encore.capture.play_at_s
  const on = vAt + (playV - vFrom) + 3.58, done = on + 2.9
  const CU = done + 0.7, D = CU + 0.9 + 3.2 - t
  s.video('v', 'enc-memo2-4k', vFrom, vAt, t + D - vAt, 'z-index:20;transform-origin:0 0')
  s.tl('tl.fromTo("' + s.q('v') + '",{opacity:0},{opacity:1,duration:0.2},' + r3(vAt - t) + ');')
  s.clearAt(vAt + 0.25); s.tl('tl.set("' + s.q('mw') + '",{opacity:0},' + r3(vAt + 0.25 - t) + ');')
  const zoom = (at, sc, cx, cy, d = 0.8) => s.tl('tl.to("' + s.q('v') + '",{scale:' + sc + ',x:' + (960 - cx * sc).toFixed(0) + ',y:' + (540 - cy * sc).toFixed(0) + ',duration:' + d + ',ease:"power2.inOut"},' + r3(at - t) + ');')
  zoom(vAt + 0.2, 1.6, 900, 330, 1.2)
  zoom(vAt + (playV - vFrom) + 0.5, 1.9, 900, 575, 0.8)
  zoom(on - 0.4, 1.25, 960, 560, 1.0)
  const tg = 'live in the game, 7 Dec, ' + tries[2].utc + ' UTC · try 3: Scribe misheard tries 1 and 2'
  s.add('<div id="s10-tag" class="k" style="left:60px;top:900px;padding:12px 22px;background:' + C.maroon + ';z-index:30;' + mono(36, C.gold) + '">' + esc(tg) + '</div>')
  onScreen.push(tg)
  s.show('#s10-tag', vAt + 0.3, { y: 0 }); s.hide('#s10-tag', on - 0.3, 0.2)
  s.surtitle('su', tries[2].heard, 'Scribe heard every word', on, done + 0.6)
  cue('enc_win', 33.0, D - (vAt + playV - vFrom - t), vAt + (playV - vFrom), { norm_lufs: -15, fin: 0.05, fout: 1.6 })
  cue('sfx_applause', 0, 5.6, done - 0.2, { gain_db: -9, fin: 0.3, fout: 2.2 })
  s.curtain(CU, null, 'The Prompter', 'Play it: hk-season-2.fly.dev', { close: 0.9, lineSize: 52 })
  s.drift = 1.0
  s.fin(D)
}
// ---------- 11. credits ----------
{
  const s = new Scene('s11', 0, C.night), t = s.start
  s.show(s.text('b', 'Built by ' + N.team.name + ' with AI agents (Claude).', 'left:0;width:1920px;top:300px;text-align:center;' + big(72, C.cream, 'font-style:italic;')), t + 0.1)
  s.show(s.text('e', 'Singing and score: Eleven Music · Listening: ElevenLabs Scribe · Cue timing: ElevenLabs Forced Alignment · Narration: ElevenLabs text to speech · Applause, whispers and room tone: ElevenLabs Sound Effects', 'left:210px;width:1500px;top:460px;text-align:center;' + mono(40, '#C9BEAC')), t + 0.3, { y: 4 })
  s.show(s.text('m', 'Every number with its source: hk-season-2-bts.fly.dev', 'left:210px;width:1500px;top:700px;text-align:center;' + mono(40, '#C9BEAC')), t + 0.5, { y: 4 })
  s.fin(3.6)
}

// the score: one Eleven Music instrumental under the whole film from the title on, ducked under every foreground sound
const S2 = scenes.find(s => s.id === 's02').start
cues.push({ src: 'score', from: 0, dur: r3(T - S2), at: S2, norm_lufs: -22, loop: true, fin: 1.0, fout: 2.5 })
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
fs.writeFileSync(path.join(OUT, 'cues.json'), JSON.stringify({ total: TOTAL, duck_db: -11, sources, cues }, null, 1))
fs.writeFileSync(path.join(OUT, 'onscreen.json'), JSON.stringify(onScreen, null, 1))
console.log(JSON.stringify({ total: TOTAL, scenes: scenes.map(s => s.id + '@' + s.start + '+' + s.dur), cues: cues.length }))

