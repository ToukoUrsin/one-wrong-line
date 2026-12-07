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
// ---------- 1. cold open: six wrong lines, cut on each sung onset ----------
const GA = { 1: A1, 2: A2, 3: A3, 4: GD(4), 5: GD(5), 6: GD(6) }
const takeOf = (shotId, line) => { const j = shot(shotId), f = JSON.parse(j.dumps.film), go = j.marks.find(m => m.label === 'go').t; const e = f.log.find(e => e.kind === 'take' && e.line === line); const act = +e.act.replace('act', ''); const L = GA[act].lines[line]; const tk = L.takes.find(x => x && e.file.endsWith('/' + x.file)); return { act, L, tk, onset: r3(go + e.sw - f.mark + (L.onset_ms - tk.start_ms) / 1000), back: r3(go + e.back - f.mark), opera: GA[act].source_ref.opera.split(',')[0] } }
{
  const s = new Scene('s01', 0, '#000'), t = s.start
  const M = [['a1-mont', 0, 'a1_mont'], ['a4-mont', 0, 'a4_mont'], ['a6-mont', 0, 'a6_mont'], ['a5-mont', 0, 'a5_mont'], ['a3-nonna', 1, 'a3_nonna'], ['a2-gelato', 4, 'a2_gelato']]
  s.add('<div style="position:absolute;left:0;top:640px;width:1920px;height:440px;background:linear-gradient(180deg,rgba(0,0,0,0),rgba(10,6,6,.86) 45%);z-index:25"></div>')
  let at = t, M0end = t
  M.forEach(([id, line, wav], i) => {
    const k = takeOf(id, line), D = r3(Math.min(3.1, k.back - k.onset + 0.1)), from = r3(k.onset - 0.3)
    s.video('v' + i, id, from, at, D, 'z-index:' + (2 + i) + ';transform-origin:50% 42%')
    s.tl('tl.fromTo("' + s.q('v' + i) + '",{scale:1.16},{scale:1.22,duration:' + D + ',ease:"none"},' + r3(at - t) + ');')
    cue(wav, from, D + 0.06, at, { norm_lufs: -15, fin: 0.01, fout: 0.06 })
    const op = s.text('o' + i, esc(k.opera), 'left:120px;top:690px;z-index:30;letter-spacing:0.04em;' + mono(36, C.gold))
    const or = s.text('r' + i, esc(k.L.en), 'left:120px;top:752px;width:1680px;z-index:30;text-decoration:line-through;text-decoration-thickness:3px;' + big(52, 'rgba(246,240,228,.62)'))
    const wr = s.text('w' + i, esc(k.tk.en), 'left:120px;top:830px;width:1680px;z-index:30;' + big(fit(k.tk.en, 108, 1680), C.gold, 'font-style:italic;font-weight:500;'))
    s.tl('tl.set(["' + op + '","' + or + '"],{opacity:1},' + r3(at - t) + ');')
    s.show(wr, at + 0.35, { y: 18, d: 0.3 })
    s.tl('tl.set(["' + op + '","' + or + '","' + wr + '"],{opacity:0},' + r3(at + D - t) + ');')
    at = r3(at + D); if (i === 1) M0end = at
  })
  s.add('<div id="s01-pg" class="k" style="left:0;top:0;width:1920px;height:260px;background:linear-gradient(180deg,rgba(10,6,6,.9),rgba(10,6,6,0));z-index:28"></div>')
  const pr = s.text('pr', 'Miss your cue, and the opera singer sings the wrong line.', 'left:0;width:1920px;top:56px;text-align:center;z-index:30;' + big(72, C.cream))
  s.tl('tl.set(["' + s.q('pg') + '","' + pr + '"],{opacity:1},0.15);tl.to("' + pr + '",{opacity:0,duration:0.3},' + r3(M0end - t - 0.3) + ');')
  s.drift = 1.0
  s.fin(at - t)
}
// ---------- 1b. the wall: every wrong line in the game ----------
{
  const s = new Scene('s01w', 0, C.night), t = s.start, D = 7.4
  const all = []; for (const a of [1, 2, 3, 4, 5, 6]) for (const L of GA[a].lines) for (const tk of L.takes) if (tk) all.push(tk.en)
  const COLS = 12, ROWS = Math.ceil(all.length / COLS), W = 154, H = 45
  s.add('<div id="s01w-wall" data-layout-allow-overlap style="position:absolute;left:' + ((1920 - COLS * W) / 2) + 'px;top:' + ((1080 - ROWS * H) / 2) + 'px;width:' + (COLS * W) + 'px">' + Array.from({ length: ROWS }, (_, r) => '<div id="s01w-r' + r + '" class="k" style="position:relative;display:flex;height:' + H + 'px">' + all.slice(r * COLS, r * COLS + COLS).map(x => '<div style="width:' + (W - 6) + 'px;height:' + (H - 6) + 'px;margin:3px;background:#2a1416;color:#E9DFCC;font:italic 400 13px/1.15 Garamond;padding:4px 6px;box-sizing:border-box;overflow:hidden">' + esc(x) + '</div>').join('') + '</div>').join('') + '</div>')
  const ticks = []
  for (let r = 0; r < ROWS; r++) { const a = r3(t + 0.1 + r * 0.06); s.tl('tl.fromTo("#s01w-r' + r + '",{opacity:0},{opacity:1,duration:0.12},' + r3(a - t) + ');'); ticks.push(a) }
  cues.push({ clicks: ticks, gain_db: -24, bus: 'bed' })
  s.tl('tl.fromTo("#s01w-wall",{scale:1},{scale:1.07,duration:' + D + ',ease:"none"},0);')
  s.add('<div id="s01w-band" class="k" style="left:0;top:330px;width:1920px;height:420px;background:rgba(18,13,12,.86);z-index:20"></div>')
  s.show('#s01w-band', t + 1.7, { y: 0, d: 0.3 })
  s.show(s.text('a', all.length + ' wrong lines in six arias.', 'left:0;width:1920px;top:380px;text-align:center;z-index:30;' + big(110, C.gold)), t + 1.8, { y: 18 })
  s.show(s.text('b', 'Every one sung by Eleven Music inside the aria, and heard by Scribe before it went in.', 'left:260px;width:1400px;top:560px;text-align:center;z-index:30;' + big(56, C.cream)), t + 2.5, { y: 10 })
  s.drift = 1.0
  s.fin(D)
}
// ---------- 2. title over the game ----------
{
  const s = new Scene('s02', 0, '#000'), t = s.start, D = 6.6
  s.video('bg', 'a4-run', 12.0, t, D, 'opacity:0.42;z-index:0')
  s.add('<div style="position:absolute;inset:0;background:rgba(18,13,12,.55);z-index:1"></div>')
  s.show(s.text('t', 'One Wrong Line', 'left:0;width:1920px;top:280px;text-align:center;z-index:30;' + big(176, C.cream)), t + 0.1, { y: 30 })
  s.show(s.text('b', 'How AI agents (Claude) built The Prompter in one night, and how ' + N.team.name + ' directed them.', 'left:260px;width:1400px;top:560px;text-align:center;z-index:30;' + big(58, C.gold, 'font-style:italic;')), t + 0.8)
  s.drift = 1.0
  s.fin(D)
}
// ---------- 3. the human direction ----------
{
  const s = new Scene('s03', 0, C.maroon), t = s.start
  bgVideo(s, 'a6-run', 2.0, 24, 0.06)
  label(s, 'l1', N.memo.date.toUpperCase() + ' · ' + N.team.name.toUpperCase() + '’S VOICE MEMO · WORDS AS SCRIBE HEARD THEM', t + 0.15)
  const c1 = t + 0.6
  const w1 = memoW[0].words.map(w => ({ w: w.w, t: c1 + w.s }))
  s.words('m1', w1, 'position:absolute;left:120px;top:190px;width:1680px;' + big(100, C.cream))
  cue('memo', memoW[0].from - 0.05, memoW[0].to - memoW[0].from + 0.3, c1 - 0.05, { norm_lufs: -15, fin: 0.04, fout: 0.15, bus: 'voice' })
  img(s, 'wm1', 'w-memo1.png', c1 - 0.3, 'left:120px;top:440px;width:1680px;height:110px;z-index:5')
  playhead(s, 'pm1', 120, 432, 1680, 126, c1, memoW[0].to - memoW[0].from, C.cream)
  const c2 = c1 + (memoW[0].to - memoW[0].from) + 0.6
  s.words('m2', [{ w: '…', t: c2 }].concat(memoW[1].words.map(w => ({ w: w.w, t: c2 + w.s }))), 'position:absolute;left:120px;top:590px;width:1680px;' + big(88, C.gold, 'font-style:italic;'))
  cue('memo', memoW[1].from - 0.05, memoW[1].to - memoW[1].from + 0.35, c2 - 0.05, { norm_lufs: -15, fin: 0.04, fout: 0.15, bus: 'voice' })
  img(s, 'wm2', 'w-memo2.png', c2 - 0.3, 'left:120px;top:850px;width:1680px;height:110px;z-index:5')
  playhead(s, 'pm2', 120, 842, 1680, 126, c2, memoW[1].to - memoW[1].from, C.gold)
  const r0 = c2 + (memoW[1].to - memoW[1].from) + 0.7
  s.clearAt(r0); s.tl('tl.to(["' + ['m1', 'm2', 'wm1', 'wm2'].map(x => s.q(x)).join('","') + '"],{opacity:0,duration:0.25},' + r3(r0 - t) + ');')
  // before: the agents' first game
  s.video('ru', 'runo', 14.0, r0, 7.6, 'z-index:10;transform-origin:50% 30%')
  s.tl('tl.fromTo("' + s.q('ru') + '",{opacity:0},{opacity:1,duration:0.3},' + r3(r0 - t) + ');tl.fromTo("' + s.q('ru') + '",{scale:1.05},{scale:1.1,duration:7.6,ease:"none"},' + r3(r0 - t) + ');')
  cue('runo', 14.0, 7.8, r0, { norm_lufs: -18, fin: 0.2, fout: 0.6 })
  const RU = N.runo
  s.show(s.text('rb', esc(RU.from_utc + ' to ' + RU.to_utc + ' UTC · the agents’ first game: Runo, a Finnish folk-song game'), 'left:80px;top:700px;width:1760px;padding:16px 26px;background:rgba(18,13,12,.9);z-index:30;' + big(52, C.cream)), r0 + 0.3, { y: 8 })
  s.show(s.text('rc', esc(RU.show_min + ' minutes · ' + RU.show_calls + ' tool calls · ' + RU.commits + ' commits · their own AI judges: ' + RU.judges_r1.join(' and ')), 'left:80px;top:840px;padding:12px 26px;background:rgba(18,13,12,.9);z-index:30;' + mono(40, C.gold)), r0 + 1.4, { y: 6 })
  const n0 = r0 + 7.6
  s.clearAt(n0); s.tl('tl.set("' + s.q('ru') + '",{opacity:0},' + r3(n0 - t) + ');')
  label(s, 'l2', '6 DECEMBER · ' + N.note.sent_utc + ' UTC · HIS MESSAGE TO THE AGENTS', n0 + 0.1)
  const times = s.type('nt', N.note.text.replace('competeing', 'competeing [sic]') + ' […]', n0 + 0.4, 60, 'position:absolute;left:120px;top:180px;width:1680px;' + big(70, C.cream))
  const nEnd = times[times.length - 1]
  s.show(s.text('sic', 'quoted as typed', 'left:120px;top:640px;' + mono(36, '#C9BEAC')), nEnd + 0.1, { y: 4 })
  const a0 = nEnd + 5.0
  s.clearAt(a0); s.tl('tl.to("' + s.q('nt') + '",{opacity:0,duration:0.25},' + r3(a0 - t) + ');')
  label(s, 'l3', 'AFTER THE NOTE', a0 + 0.1)
  s.show(s.text('x1', RU.dropped_utc + ' UTC · Runo dropped.', 'left:120px;top:200px;' + big(84, C.cream)), a0 + 0.3)
  s.show(s.text('x2', N.ideas.ideators + ' agents wrote ' + N.ideas.ideas + ' new ideas; ' + N.ideas.judges + ' AI judges picked one.', 'left:120px;top:330px;width:1680px;' + big(72, C.cream)), a0 + 1.2)
  s.show(s.text('x3', N.first_commit.utc.slice(0, 5) + ' UTC · first commit of The Prompter.', 'left:120px;top:470px;' + big(72, C.gold, 'font-style:italic;')), a0 + 2.4)
  const p0 = a0 + 6.4
  s.clearAt(p0)
  label(s, 'l4', 'FROM HIS HACKATHON FRAMEWORK (PLAYBOOK.md)', p0 + 0.1)
  s.show(s.text('p2', '“make the hard part visible in the demo”', 'left:120px;top:230px;' + big(100, C.gold, 'font-style:italic;')), p0 + 0.3)
  s.show(s.text('a', 'The hard part here: changing one line of a finished song. Four steps.', 'left:120px;top:420px;width:1680px;' + big(66, C.cream)), p0 + 1.4)
  s.fin(p0 + 5.4 - t)
}
// ---------- 4. step 1: compose once, keep it ----------
{
  const s = new Scene('s04', 0, C.night), t = s.start
  bgVideo(s, 'open-a1', 0, 10.4, 0.08)
  step(s, 1, 'Compose the aria once, and keep it editable.', t + 0.1)
  const js = [
    ['POST /v1/music/detailed', C.gold],
    ['"model_id": "' + R7.compose.model + '",', C.cream],
    ['"store_for_inpainting": true,', C.gold],
    ['"composition_plan": {"chunks": [', C.cream],
    ['  {"text": "[Instrumental Intro]", "duration_ms": ' + R7.compose.intro_ms + '},', C.cream],
    ['  {"text": "' + A1.lines[0].it + '", "duration_ms": ' + R7.compose.line_ms + '},', C.cream],
    ['  … one chunk per line, ' + R7.compose.lines + ' in all ]}', '#C9BEAC'],
  ]
  js.forEach(([l, c], i) => s.show(s.text('j' + i, esc(l), 'left:120px;top:' + (280 + i * 60) + 'px;white-space:pre;' + mono(38, c)), t + 0.5 + i * 0.1, { y: 6, d: 0.3 }))
  img(s, 'wf', 'w-orig-full.png', t + 0.7, 'left:120px;top:760px;width:1680px;height:150px;z-index:5')
  s.show(s.text('wl', 'Act I: ' + R7.compose.act_s + ' s of new music · words: ' + R7.compose.words + ', public domain', 'left:120px;top:935px;' + mono(36, '#C9BEAC')), t + 0.9, { y: 4 })
  const a0 = t + 0.3, dur = 9.8
  const sk0 = 1.6   // the first 1.6 s of the act are near silence
  cue('act1', sk0, dur - sk0 + 0.9, a0, { norm_lufs: -17, fin: 0.15, fout: 0.8 })
  playhead(s, 'ph', 120 + 1680 * sk0 / R7.compose.act_s, 750, 1680 * (dur - sk0) / R7.compose.act_s, 170, a0, dur - sk0)
  s.tl('tl.to("' + s.q('j5') + '",{color:"' + C.gold + '",duration:0.2},' + r3(a0 + 6.0 - t) + ');')
  s.fin(dur + 0.6)
}
// ---------- 5. step 2: one line again ----------
{
  const s = new Scene('s05', 0, C.night), t = s.start
  bgVideo(s, 'open-a1', 12.4, 17.4, 0.07)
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
  s.show(s.text('src', 'the real request, plan_w00_t1_k1.json · answered in ' + N.socks.secs + ' s', 'left:120px;top:680px;' + mono(38, '#C9BEAC')), t + 1.7, { y: 4 })
  const L0 = t + 5.1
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
  bgVideo(s, 'open-a1', 4.0, 9.0, 0.07)
  s.show(s.text('q', 'Why not sing the whole song again with one line changed? We tested both ways on 30 lines, fixed in git before any music was made.', 'left:120px;top:110px;width:1680px;' + big(58, C.cream)), t + 0.1)
  const col = (x, i, num, lab, at, color) => { s.show(s.text('n' + i, num, 'left:' + x + 'px;top:400px;width:760px;text-align:center;' + big(150, color, 'font-weight:600;')), at, { y: 20 }); s.show(s.text('d' + i, lab, 'left:' + x + 'px;top:600px;width:760px;text-align:center;' + big(48, C.cream)), at + 0.2, { y: 8 }) }
  col(160, 0, N.baseline.primary, 'one line re-sung was closer to the original song', t + 1.4, C.gold)
  col(1000, 1, N.baseline.after, 'right after the changed line', t + 2.4, C.gold)
  s.show(s.text('dr', 'But just before the line, singing it all again was closer in ' + N.baseline.before_rr_show + '. Step 4 hides that.', 'left:120px;top:790px;width:1680px;' + big(52, '#E9DFCC', 'font-style:italic;')), t + 3.5)
  s.fin(9.0)
}
// ---------- 6. step 3: Scribe listens ----------
{
  const s = new Scene('s06', 0, C.night), t = s.start
  bgVideo(s, 'a2-gelato', 0, 17.6, 0.07)
  step(s, 3, 'Let Scribe listen. Keep a take only if it hears ' + R7.gate.rule_pct + '% of the words.', t + 0.1)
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
  row(0, 390, 'w-gel1.png', t + 1.8, g1.heard, R7.gate.take1_pct, 'thrown away', '#ff6b6b', 'gel1')
  row(1, 690, 'w-gel2.png', t + 8.2, g2.heard, R7.gate.take2_pct, 'kept', '#9fd9a0', 'gel2')
  s.fin(15.6)
}
// ---------- 7. step 4: hear the drift, then the switch ----------
{
  const s = new Scene('s07', 0, C.night), t = s.start, S4 = N.step4, PPS = 1680 / (S4.pre_s + S4.line_to_s - S4.line_from_s)
  step(s, 4, 'Hide the drift: play the original, and switch to the take only for the line.', t + 0.1)
  const r1 = t + 1.3, r2 = r1 + S4.pre_s + 0.7, d2 = S4.pre_s + S4.line_to_s - S4.line_from_s, X = 120
  s.show(s.text('o1', 'THE ORIGINAL, ' + S4.pre_s + ' S BEFORE THE LINE', 'left:120px;top:340px;letter-spacing:0.06em;' + mono(40, C.cream)), r1 - 0.5, { y: 4 })
  img(s, 'ow', 'w-a2orig.png', r1 - 0.5, 'left:' + X + 'px;top:400px;width:' + Math.round(S4.pre_s * PPS) + 'px;height:150px;z-index:5')
  playhead(s, 'op', X, 394, Math.round(S4.pre_s * PPS), 162, r1, S4.pre_s, C.cream)
  cue('a2_orig', S4.line_from_s - S4.pre_s, S4.pre_s, r1, { norm_lufs: -16, fin: 0.03, fout: 0.08 })
  s.show(s.text('o2', 'THE RE-SUNG TAKE ON ITS OWN: THE SAME ' + S4.pre_s + ' S, THEN THE LINE', 'left:120px;top:600px;letter-spacing:0.06em;' + mono(40, C.gold)), r2 - 0.5, { y: 4 })
  img(s, 'tw', 'w-a2take.png', r2 - 0.5, 'left:' + X + 'px;top:660px;width:1680px;height:150px;z-index:5')
  playhead(s, 'tp', X, 654, 1680, 162, r2, d2, C.gold)
  cue('a2_take', S4.line_from_s - S4.pre_s, d2, r2, { norm_lufs: -16, fin: 0.03, fout: 0.15 })
  s.show(s.text('dn', 'Close, but not the same music.', 'left:120px;top:860px;' + big(60, C.cream, 'font-style:italic;')), r2 + S4.pre_s, { y: 6 })
  const g0 = r2 + d2 + 0.5, vFrom = 5.6, GD = 8.6
  s.clearAt(g0); s.tl('tl.to(["' + ['ow', 'op', 'tw', 'tp', 'o1', 'o2', 'dn'].map(x => s.q(x)).join('","') + '"],{opacity:0,duration:0.25},' + r3(g0 - 0.3 - t) + ');')
  s.video('v', 'a2-gelato', vFrom, g0, GD, 'z-index:2;transform-origin:50% 40%')
  s.tl('tl.fromTo("' + s.q('v') + '",{opacity:0},{opacity:1,duration:0.3},' + r3(g0 - t) + ');tl.fromTo("' + s.q('v') + '",{scale:1.12},{scale:1.18,duration:' + GD + ',ease:"none"},' + r3(g0 - t) + ');')
  cue('a2_gelato', vFrom, GD + 0.4, g0 - 0.1, { norm_lufs: -15, fin: 0.1, fout: 0.6 })
  s.show(s.text('tg', esc('IN THE GAME: the original plays, then a ' + R7.switch.xf_ms + ' ms crossfade into the take on the line’s downbeat, and back when it ends.'), 'left:0;top:820px;width:1920px;padding:22px 120px;box-sizing:border-box;background:rgba(18,13,12,.9);z-index:30;' + big(50, C.cream)), g0 + 0.4, { y: 6 })
  s.drift = 1.0
  s.fin(g0 + GD - t)
}
// ---------- 8. the conflict: Act III ----------
{
  const s = new Scene('s08', 0, C.night), t = s.start
  bgVideo(s, 'a3-nonna', 0.5, 9.6, 0.07)
  s.show(s.text('h', 'Then Act III.', 'left:120px;top:100px;' + big(120, C.gold)), t + 0.15)
  s.show(s.text('h2', 'Libiamo: Verdi and Piave, ' + R7.act3.year + '. Public domain.', 'left:124px;top:240px;' + mono(40, C.cream)), t + 0.7, { y: 4 })
  const msg = refusals.rows[0].message
  s.show(s.text('m', esc('Eleven Music: “' + msg + '”'), 'left:120px;top:320px;width:1680px;' + big(54, C.cream, 'font-style:italic;')), t + 1.6, { y: 8 })
  cue('act3', 0.9, 7.2, t - 0.2, { norm_lufs: -20, fin: 0.2, fout: 0.08 })
  const rows = a3calls.rows, R0 = t + 3.0, span = 3.6
  const t0 = (u) => { const [h, m, x] = u.split(':').map(Number); return h * 3600 + m * 60 + x }
  const a = t0(rows[0].utc), b = t0(rows[rows.length - 1].utc)
  const ticks = rows.map(r => r3(R0 + (t0(r.utc) - a) / (b - a) * span))
  s.show(s.text('fr', 'the first 14 of ' + R7.act3.refused + ' refused requests:', 'left:120px;top:448px;' + big(44, '#E9DFCC', 'font-style:italic;')), R0 - 0.4, { y: 4 })
  rows.slice(0, 14).forEach((r, i) => s.show(s.text('r' + i, esc(r.utc + '  ' + r.status + '  ' + r.name), 'left:' + (120 + (i % 2) * 860) + 'px;top:' + (520 + Math.floor(i / 2) * 52) + 'px;white-space:nowrap;' + mono(36, '#ff7b7b')), ticks[i], { y: 0, d: 0.08 }))
  cues.push({ clicks: ticks, gain_db: -19, bus: 'bed' })
  const E = R0 + span + 0.25
  s.show(s.text('c', R7.act3.refused + ' requests refused, ' + R7.act3.first_utc + ' to ' + R7.act3.last_utc + ' UTC', 'left:120px;top:900px;' + big(66, C.cream)), E, { y: 8 })
  const F = E + 3.0
  s.clearAt(F)
  s.show(s.text('f', 'The way round: compose the whole act again with the same seed, and only that line changed.', 'left:120px;top:300px;width:1680px;' + big(86, C.cream)), F + 0.1)
  s.show(s.text('f2', 'A retry of one refused request on 7 Dec was accepted, so the filter is not fixed.', 'left:120px;top:620px;width:1680px;' + big(54, '#E9DFCC', 'font-style:italic;')), F + 1.4, { y: 4 })
  s.fin(F + 5.8 - t)
}
// ---------- 8b. the re-render, in the game ----------
{
  const s = new Scene('s08b', 0, '#000'), t = s.start
  const vFrom = 5.4, D = 9.6
  s.video('v', 'a3-nonna', vFrom, t, D, 'z-index:2;transform-origin:50% 40%')
  s.tl('tl.fromTo("' + s.q('v') + '",{scale:1.12},{scale:1.18,duration:' + D + ',ease:"none"},0);')
  cue('a3_nonna', vFrom, D + 0.6, t - 0.2, { norm_lufs: -15, fin: 0.2, fout: 0.6 })
  s.show(s.text('tg', esc(R7.act3.rerender + ' of the ' + R7.act3.of + ' Act III wrong lines are made this way. This one, “that grandma cooks”, was refused first.'), 'left:120px;top:780px;width:1100px;padding:18px 26px;background:rgba(18,13,12,.86);z-index:30;' + big(46, C.cream)), t + 0.6, { y: 6 })
  s.drift = 1.0
  s.fin(D)
}
// ---------- 10. encore: the player's line ----------
{
  const s = new Scene('s10', 0, C.maroon), t = s.start
  s.show(s.text('h', 'The last step is the player’s: type a wrong line, and she sings it.', 'left:120px;top:110px;width:1680px;' + big(80, C.cream)), t + 0.15)
  const tries = N.encore.tries
  label(s, 'l', '7 DEC, AFTER THE BUILD · TOUKO URSIN’S MEMO LINE, TYPED INTO THE ENCORE', t + 1.2, { top: 340, size: 34 })
  ;[0, 1].forEach(i => s.show(s.text('y' + i, esc('try ' + (i + 1) + ', ' + tries[i].utc + ' UTC · Scribe heard “' + tries[i].heard + '”'), 'left:120px;top:' + (420 + i * 80) + 'px;' + mono(42, '#E9DFCC')), t + 1.8 + i * 0.9, { y: 4 }))
  const vAt = t + 6.2, vFrom = 4.0, playV = N.encore.capture.play_at_s
  const on = vAt + (playV - vFrom) + 3.58, done = on + 2.9
  const D = done + 2.4 - t
  s.video('v', 'enc-memo2-4k', vFrom, vAt, t + D - vAt, 'z-index:20;transform-origin:0 0')
  s.tl('tl.fromTo("' + s.q('v') + '",{opacity:0},{opacity:1,duration:0.2},' + r3(vAt - t) + ');')
  s.clearAt(vAt + 0.25)
  const zoom = (at, sc, cx, cy, d = 0.8) => s.tl('tl.to("' + s.q('v') + '",{scale:' + sc + ',x:' + (960 - cx * sc).toFixed(0) + ',y:' + (540 - cy * sc).toFixed(0) + ',duration:' + d + ',ease:"power2.inOut"},' + r3(at - t) + ');')
  zoom(vAt + 0.2, 1.6, 900, 330, 1.2)
  zoom(vAt + (playV - vFrom) + 0.5, 1.9, 900, 575, 0.8)
  zoom(on - 0.4, 1.25, 960, 560, 1.0)
  const tg = 'try 3, ' + tries[2].utc + ' UTC · live in the game'
  s.add('<div id="s10-tag" class="k" style="right:60px;top:60px;padding:12px 22px;background:' + C.maroon + ';z-index:30;' + mono(42, C.gold) + '">' + esc(tg) + '</div>')
  onScreen.push(tg)
  s.show('#s10-tag', vAt + 0.3, { y: 0 })
  s.surtitle('su', tries[2].heard, 'Scribe heard every word', on, done + 0.6)
  cue('enc_win', 33.0, D - (vAt + playV - vFrom - t), vAt + (playV - vFrom), { norm_lufs: -15, fin: 0.05, fout: 1.0 })
  s.drift = 1.0
  s.fin(D)
}
// ---------- 11. end ----------
{
  const s = new Scene('s11', 0, C.night), t = s.start
  s.show(s.text('t', 'The Prompter', 'left:0;width:1920px;top:190px;text-align:center;' + big(170, C.cream)), t + 0.1, { y: 30 })
  s.show(s.text('u', 'Play it: hk-season-2.fly.dev', 'left:0;width:1920px;top:410px;text-align:center;' + mono(56, C.gold)), t + 0.5, { y: 6 })
  s.show(s.text('b', 'Built by ' + N.team.name + ' with AI agents (Claude).', 'left:0;width:1920px;top:540px;text-align:center;' + big(72, C.cream, 'font-style:italic;')), t + 0.9)
  s.show(s.text('e', 'Singing and score: Eleven Music. Listening: ElevenLabs Scribe. Applause and whispers: ElevenLabs Sound Effects.', 'left:260px;width:1400px;top:690px;text-align:center;' + mono(36, '#C9BEAC')), t + 1.3, { y: 4 })
  s.show(s.text('m', 'Every number with its source: hk-season-2-bts.fly.dev', 'left:260px;width:1400px;top:840px;text-align:center;' + mono(36, '#C9BEAC')), t + 1.7, { y: 4 })
  cue('sfx_applause', 0, 5.0, t - 0.4, { gain_db: -13, fin: 0.4, fout: 2.0 })
  cue('act1', 39.0, 7.6, t - 0.2, { norm_lufs: -21, fin: 0.5, fout: 2.5 })
  s.fin(7.4)
}

// the score: one Eleven Music instrumental under the whole film from the title on, ducked under every foreground sound
const S2 = scenes.find(s => s.id === 's01w').start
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
fs.writeFileSync(path.join(OUT, 'cues.json'), JSON.stringify({ total: TOTAL, duck_db: -18, sources, cues }, null, 1))
fs.writeFileSync(path.join(OUT, 'onscreen.json'), JSON.stringify(onScreen, null, 1))
console.log(JSON.stringify({ total: TOTAL, scenes: scenes.map(s => s.id + '@' + s.start + '+' + s.dur), cues: cues.length }))

