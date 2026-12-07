#!/usr/bin/env node
// build.mjs: writes the HyperFrames project (index.html, compositions/, cues.json) for "Fifteen Lives".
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
const ideas = D('ideas.json'), takes = D('takes.json'), memoW = D('memo_words.json'), peaks = D('memo_peaks.json'), logAll = D('log.json')
const act6 = J(SRC.game + '/web/data/act6.json')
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
const VOJ = J(path.join(SRC.vo, 'vo.json')), VSC = J(path.join(SRC.vo, 'script.json')), VOSRC = {}
// narration: the agent's script, voiced with ElevenLabs; captions per sentence from the word timings
function say(s, id, at) {
  const seg = VOJ.segments.find(x => x.id === id), sc = VSC.find(x => x.id === id)
  const words = J(path.join(SRC.vo, 'vo-' + id + '.words.json'))
  cue('vo_' + id, 0, seg.seconds + 0.12, at, { bus: 'voice', norm_lufs: -16, fin: 0.005, fout: 0.08 }); VOSRC['vo_' + id] = path.join(SRC.vo, seg.file)
  const split = (t) => t.split(/(?<=[.!?])\s+/).filter(Boolean)
  const ct = split(sc.text), st = split(sc.say || sc.text)
  let starts
  if (ct.length === st.length) { let wi = 0; starts = st.map(x => { const w = words[wi]; wi += x.split(/\s+/).length; return w ? w.start : 0 }) }
  else { let acc = 0; starts = ct.map(x => { const v = acc / sc.text.length * seg.seconds; acc += x.length + 1; return v }) }
  ct.forEach((txt, i) => s.cap(txt, at + starts[i], i + 1 < ct.length ? at + starts[i + 1] - 0.04 : at + seg.seconds + 0.3))
  return at + seg.seconds
}
const fit = (txt, max = 40, w = 1680) => Math.min(max, Math.floor(w / (String(txt).length * 0.6)))
const big = (size = 100, color = C.ink, extra = '') => 'font:400 ' + size + 'px/1.08 Garamond;color:' + color + ';' + extra
const mono = (size = 34, color = C.muted, extra = '') => 'font:400 ' + size + 'px/1.35 \'Plex Mono\',monospace;color:' + color + ';' + extra
const band = (top, h, color = '#F2EADB') => '<div style="position:absolute;left:0;top:' + top + 'px;width:1920px;height:' + h + 'px;background:' + color + '"></div>'


// ---------- 1. open: the game itself ----------
{
  const s = new Scene('s01', 0, '#000')
  s.video('v', 'open-a1', 3.5, 0, 17)
  s.tl('tl.fromTo("' + s.q('v') + '",{scale:1.0},{scale:1.07,duration:17,ease:"none",transformOrigin:"50% 55%"},0);')
  say(s, 'open1', 0.4)
  s.surtitle('su', N.socks.it, N.socks.en, 4.9, 8.5)
  const e = say(s, 'open2', 8.8)
  cue('open_a1', 3.5, e + 6, 0, { norm_lufs: -18, fout: 1.5 })
  s.fin(e + 0.5)
}
// ---------- 2. title ----------
{
  const s = new Scene('s02', 0, '#000'), t = s.start
  s.video('v', 'open-a1', 3.5 + t, t, 4.4)
  s.add('<div style="position:absolute;inset:0;background:rgba(36,16,18,.88)"></div>')
  s.show(s.text('ti', 'Fifteen Lives', 'left:0;width:1920px;top:250px;text-align:center;' + big(210, C.cream)), t + 0.05, { y: 40, d: 0.6 })
  s.show(s.text('su', 'How AI agents (Claude), run by ' + N.team.name + ', built The Prompter in one night.', 'left:200px;width:1520px;top:510px;text-align:center;' + big(60, C.gold, 'font-style:italic;')), t + 0.5)
  s.show(s.text('re', 'On screen: real logs, files and numbers.<br>Made with ElevenLabs: the narrator’s voice and the sung lines.', 'left:0;width:1920px;top:760px;text-align:center;' + mono(36, '#E9DFCC')), t + 1.2)
  s.fin(4.4)
}
// ---------- 3. the memo: Touko's own voice ----------
{
  const s = new Scene('s03', 0, C.paper), t = s.start
  s.show(s.text('lb', 'VOICE MEMO · ' + N.memo.date.toUpperCase() + ' · ' + N.team.name.toUpperCase(), 'left:120px;top:90px;' + mono(38, C.burg)), t + 0.1, { y: 8 })
  const bars = peaks.all.map((p, i) => '<div style="position:absolute;left:' + (120 + i * 4.67).toFixed(1) + 'px;bottom:0;width:3px;height:' + Math.max(2, p * 120).toFixed(0) + 'px;background:' + C.ink + ';opacity:.55"></div>').join('')
  s.add('<div id="s03-wf" class="k" style="left:0;top:170px;width:1920px;height:130px">' + bars + '</div>')
  s.show('#s03-wf', t + 0.2, { y: 0 })
  say(s, 'memo', t + 0.3)
  const c1 = t + 3.0, c2 = c1 + 5.32 + 0.45
  const px = (sec) => (120 + sec / peaks.dur * 360 * 4.67).toFixed(1)
  s.add('<div id="s03-ph" class="k" style="left:0;top:160px;width:4px;height:150px;background:' + C.burg + '"></div>')
  s.tl('tl.fromTo("#s03-ph",{x:' + px(46.98) + ',opacity:1},{x:' + px(52.3) + ',duration:5.32,ease:"none"},' + r3(c1 - t) + ');tl.set("#s03-ph",{x:' + px(61.96) + '},' + r3(c2 - t) + ');tl.to("#s03-ph",{x:' + px(64.38) + ',duration:2.42,ease:"none"},' + r3(c2 - t) + ');tl.to("#s03-ph",{opacity:0,duration:.3},' + r3(c2 + 2.6 - t) + ');')
  s.words('m1', memoW[0].words.map(w => ({ w: w.w, t: c1 + w.s })), 'position:absolute;left:120px;top:400px;width:1680px;' + big(124))
  s.hide(s.q('m1'), c2 - 0.3)
  s.words('m2', memoW[1].words.map(w => ({ w: w.w, t: c2 + w.s })), 'position:absolute;left:120px;top:400px;width:1680px;' + big(124))
  cue('memo', 46.98 - 0.05, 5.32 + 0.35, c1 - 0.05, { norm_lufs: -15, fin: 0.04, fout: 0.15 })
  cue('memo', 61.96 - 0.05, 2.42 + 0.35, c2 - 0.05, { norm_lufs: -15, fin: 0.04, fout: 0.15 })
  s.fin(c2 + 2.42 + 0.7 - t)
}
// ---------- 4. the brief, the first reset, all fifteen ----------
{
  const s = new Scene('s04', 0, C.night), t = s.start
  s.show(s.text('tm', N.session.show_start + ' UTC · the brief arrives', 'left:120px;top:150px;' + big(110, C.cream)), t + 0.1, { y: 16 })
  s.add('<div id="s04-mt" style="position:absolute;left:120px;top:420px;width:1680px;height:60px;border:3px solid ' + C.gold + '"><div id="s04-mf" style="width:100%;height:100%;background:' + C.gold + ';transform-origin:0 50%;transform:scaleX(0)"></div></div>')
  s.add('<div id="s04-mc" style="position:absolute;left:120px;top:520px;' + mono(56, C.gold) + '">memory: 0 tokens</div>')
  onScreen.push('memory: ' + N.resets.first.pre_tokens + ' tokens')
  const e1 = say(s, 'brief', t + 0.4)
  s.tl('tl.fromTo("#s04-mf",{scaleX:0},{scaleX:1,duration:' + r3(e1 - t - 0.6) + ',ease:"power1.in"},0.4);')
  s.tl('const mc={v:0};tl.fromTo(mc,{v:0},{v:' + N.resets.first.pre_tokens.replace(/,/g, '') + ',duration:' + r3(e1 - t - 0.6) + ',ease:"power1.in",onUpdate:()=>{document.querySelector("#s04-mc").textContent="memory: "+Math.round(mc.v).toLocaleString("en-US")+" tokens"}},0.4);')
  s.tl('tl.to("#s04-mf",{backgroundColor:"#C8303E",duration:0.2},' + r3(e1 - t - 0.2) + ');')
  // the curtain closes one beat before the sung note
  const cAt = e1 + 0.2, sur = cAt + 0.52, open = sur + 4.42 + 0.2
  s.curtain(cAt, open, N.resets.first.utc + ' UTC', 'memory full · ' + N.resets.first.pre_tokens + ' tokens', { lineSize: 46 })
  s.surtitle('su', N.sung_note.text, 'Eleven Music re-sang the agent’s note into the game’s own Act I', sur, sur + 4.42)
  cue('sung2', 11.52 - (sur - t), 13.5, t, { norm_lufs: -17, fin: 1.0, fout: 1.0 })
  s.clearAt(open)
  s.tl('tl.set("#s04-mt",{opacity:0},' + r3(open - t) + ');tl.set("#s04-mc",{opacity:0},' + r3(open - t) + ');')
  s.add('<div id="s04-pp" class="k" style="left:0;top:0;width:1920px;height:1080px;background:' + C.paper + ';z-index:20"></div>')
  s.tl('tl.set("#s04-pp",{opacity:1},' + r3(open - t) + ');')
  s.show(s.text('x1', 'LIFE 1 · 16:54 · its note says:', 'left:120px;top:200px;z-index:30;' + mono(44, C.burg)), open + 0.1, { y: 8 })
  s.show(s.text('x2', '“' + esc('Continue per the brief: write W/requirements.md from the gathered verbatim quotes, then W/ideas.md (40+ angles…') + '”', 'left:120px;top:290px;width:1680px;z-index:30;' + big(72, C.ink, 'font-style:italic;')), open + 0.3, { y: 10 })
  cue('sfx_page', 0, 0.8, open, { gain_db: -12 })
  const e2 = say(s, 'reset', open + 0.4)
  const tc = e2 + 0.3
  s.term('rs', 'resets', tc, tc + 11.2, 36)
  const e3 = say(s, 'fifteen', tc + 6.0)
  cue('score', 0, e3 + 1.2 - t, t, { norm_lufs: -26, fin: 1.5, fout: 1.0, loop: true })
  s.fin(Math.max(e3 + 0.6, tc + 11.2) - t)
}
// ---------- 5. lives 1-4: RUNO ----------
{
  const s = new Scene('s05', 0, '#000'), t = s.start
  s.video('v', 'runo', 10, t, 9)
  s.add('<div id="s05-ch" class="k" style="left:60px;top:50px;padding:14px 24px;background:' + C.maroon + ';z-index:30;' + mono(40, C.gold) + '">LIVES 1–4 · RUNO, a rhythm game</div>')
  onScreen.push('LIVES 1–4 · RUNO, a rhythm game')
  s.show('#s05-ch', t + 0.1, { y: 0 })
  const w = [[t + 2.2, 2, '17:23'], [t + 3.9, 3, '17:45'], [t + 5.6, 4, '18:02']]
  for (const [a, n, hm] of w) { s.curtain(a, a + 0.6, 'LIFE ' + n + ' · ' + hm, '', { close: 0.2 }); cue('sfx_whisper', 0, 0.9, a + 0.1, { gain_db: -6 }) }
  const e = say(s, 'runo', t + 0.3)
  s.show(s.text('j', 'AI judge agents (Claude): ' + N.runo.judges_r1[0] + ' and ' + N.runo.judges_r1[1] + ' out of 10', 'left:60px;top:150px;padding:14px 24px;background:' + C.paper + ';z-index:30;' + mono(40, C.ink)), e - 2.6, { y: 6 })
  cue('runo', 10, 9.4, t, { norm_lufs: -19, mutes: w.map(([a]) => [a + 0.1, a + 0.6]), fout: 0.6 })
  s.fin(e + 0.8 - t)
}
// ---------- 6. Touko's note ----------
let clickTimes = []
{
  const s = new Scene('s06', 0, C.paper), t = s.start
  s.show(s.text('h', N.note.sent_utc + ' UTC · ' + N.team.name + ' types a note to his agents', 'left:120px;top:90px;' + mono(40, C.burg)), t + 0.1, { y: 8 })
  say(s, 'note', t + 0.2)
  clickTimes = s.type('q', N.note.text, t + 1.9, 36, 'position:absolute;left:120px;top:190px;width:1680px;' + big(78, C.ink, 'font-style:italic;'))
  const te = t + 1.9 + N.note.text.length / 36
  s.show(s.text('r', 'typed ' + N.note.sent_utc + ' → reached the lead agent ' + N.note.arrived_utc + ' → it acted ' + N.note.acted_utc, 'left:120px;top:760px;width:1700px;' + mono(fit('typed 18:52:51 → reached the lead agent 18:58:39 → it acted 18:58:43', 40), C.ink)), te + 0.3, { y: 8 })
  const cAt = te + 2.6
  s.curtain(cAt, cAt + 1.3, 'LIFE 5 · 18:59')
  cue('sfx_whisper', 0, 0.9, cAt + 0.1, { gain_db: -5 })
  s.clearAt(cAt + 0.4)
  s.add('<div id="s06-pp" class="k" style="left:0;top:0;width:1920px;height:1080px;background:' + C.paper + ';z-index:20"></div>')
  s.tl('tl.set("#s06-pp",{opacity:1},' + r3(cAt + 0.4 - t) + ');')
  s.show(s.text('d', N.runo.dropped_utc + ' · RUNO dropped. Back to the idea.', 'left:120px;top:420px;width:1680px;z-index:30;' + big(100)), cAt + 1.4)
  const e = say(s, 'drop', cAt + 1.5)
  cue('score', 40, e + 0.8 - t, t, { norm_lufs: -26, fin: 0.8, fout: 0.8, loop: true })
  s.fin(e + 0.6 - t)
}
cues.push({ clicks: clickTimes.filter((_, i) => N.note.text[i] !== ' '), gain_db: -24 })
// ---------- 7. 150 ideas, one survives, the trick it needs ----------
{
  const s = new Scene('s07', 0, C.paper), t = s.start
  const cols = 5, per = Math.ceil(ideas.length / cols)
  const isP = (i) => i.title === "The Prompter's Box"
  const cell = (i) => '<div style="height:33px;white-space:nowrap;overflow:hidden;' + (isP(i) ? 'color:' + C.burg + ';font-weight:700' : i.fate === 'struck' ? 'color:#A39886;text-decoration:line-through' : i.fate === 'kept' ? 'color:' + C.ink : 'color:#7d7366') + '">' + i.n + '. ' + esc(i.title) + '</div>'
  let wall = ''
  for (let c = 0; c < cols; c++) wall += '<div style="position:absolute;left:' + (60 + c * 366) + 'px;top:0;width:356px">' + ideas.slice(c * per, (c + 1) * per).map(cell).join('') + '</div>'
  s.add('<div id="s07-wall" data-layout-ignore style="position:absolute;left:0;top:0;width:1920px;height:1010px;font:400 25px/33px Garamond;transform-origin:0 0">' + wall + '</div>')
  onScreen.push(...ideas.map(i => i.n + '. ' + i.title))
  const pi = ideas.findIndex(isP), pc = Math.floor(pi / per), pr = pi % per
  const px = 60 + pc * 366 + 120, py = pr * 33 + 16 + 120
  s.tl('tl.fromTo("#s07-wall",{scale:1.6,x:0,y:-60},{scale:1,x:0,y:120,duration:4.0,ease:"power2.inOut"},0);')
  s.add(band(0, 110))
  s.show(s.text('lb', N.ideas.ideators + ' idea agents · ' + N.ideas.ideas + ' ideas · ' + N.ideas.spikes + ' spikes · ' + N.ideas.judges + ' AI judges', 'left:120px;top:30px;' + mono(42, C.burg)), t + 0.2, { y: 6 })
  const e1 = say(s, 'ideas', t + 0.3)
  s.tl('tl.to("#s07-wall",{scale:2.6,x:' + (960 - px * 2.6).toFixed(0) + ',y:' + (520 - (py - 120) * 2.6 - 0).toFixed(0) + ',duration:1.4,ease:"power3.inOut"},' + r3(e1 - 3.6 - t) + ');')
  const e2 = say(s, 'trick', e1 + 0.3)
  cue('score', 70, e2 + 0.6 - t, t, { norm_lufs: -25, fin: 0.5, fout: 0.6, loop: true })
  s.fin(e2 + 0.4 - t)
}
// ---------- 8. the real request ----------
{
  const s = new Scene('s08', 0, C.night), t = s.start
  s.term('pl', 'plan', t + 0.05, t + 20)
  const vo = VSC.find(x => x.id === 'request'), seg = VOJ.segments.find(x => x.id === 'request'), ww = J(path.join(SRC.vo, 'vo-request.words.json'))
  const a = t + 1.6, e = say(s, 'request', a)
  const sent = (k) => { let n = 0; const ss = (vo.say || vo.text).split(/(?<=[.!?])\s+/); for (let i = 0; i < k; i++) n += ss[i].split(/\s+/).length; return a + ww[n].start }
  const box = (x, top, h, from, to) => { s.add('<div id="s08-' + x + '" class="k" style="left:34px;top:' + top + 'px;width:1852px;height:' + h + 'px;border:5px solid ' + C.gold + ';background:rgba(226,192,122,.10);z-index:10"></div>'); s.show('#s08-' + x, from, { y: 0, d: 0.2 }); s.hide('#s08-' + x, to, 0.2) }
  box('b1', 116, 60, sent(1), sent(2) - 0.05)
  box('b2', 168, 320, sent(2), sent(3) - 0.05)
  box('b3', 480, 60, sent(3), e + 0.4)
  s.fin(e + 0.7 - t)
  cue('score', 100, e + 0.7 - t, t, { norm_lufs: -27, fin: 0.3, fout: 0.5, loop: true })
}
// ---------- 9. the pre-registered test ----------
{
  const s = new Scene('s09', 0, C.night), t = s.start
  s.term('pr', 'prereg', t + 0.05, t + 8.6)
  say(s, 'prereg', t + 1.4)
  const t0 = t + 8.9
  s.add('<div id="s09-pp" class="k" style="left:0;top:0;width:1920px;height:1080px;background:' + C.paper + ';z-index:20"></div>')
  s.tl('tl.set("#s09-pp",{opacity:1},' + r3(t0 - 0.3 - t) + ');')
  s.show(s.text('a', '4 seconds of music just after the changed line, three ways:', 'left:120px;top:110px;z-index:30;' + mono(40, C.burg)), t0 - 0.25, { y: 6 })
  s.add('<img id="s09-sp" class="k" src="assets/img/spec.png" style="left:160px;top:420px;width:1600px;height:420px;z-index:30">')
  s.show('#s09-sp', t0 - 0.2, { y: 0 })
  const segs = [['ORIGINAL', 0, 4], ['ONE LINE RE-SUNG', 4.375, 8.375], ['WHOLE SONG SUNG AGAIN', 8.75, 12.75]]
  segs.forEach(([lab, a, b], i) => {
    const x = 160 + a / 12.75 * 1600, w = (b - a) / 12.75 * 1600
    s.text('l' + i, lab, 'left:' + x.toFixed(0) + 'px;top:280px;width:' + w.toFixed(0) + 'px;text-align:center;z-index:31;white-space:nowrap;' + big(44, C.ink, 'font-weight:600;'))
    s.tl('tl.fromTo("' + s.q('l' + i) + '",{opacity:0.2},{opacity:1,duration:0.15},' + r3(t0 + a - t) + ');tl.to("' + s.q('l' + i) + '",{opacity:0.3,duration:0.2},' + r3(t0 + b - t) + ');')
  })
  s.add('<div id="s09-ph" class="k" style="left:160px;top:410px;width:5px;height:440px;background:' + C.burg + ';z-index:32"></div>')
  s.tl('tl.fromTo("#s09-ph",{x:0,opacity:1},{x:1600,duration:12.75,ease:"none",immediateRender:false},' + r3(t0 - t) + ');')
  cue('scoglio', 0, 12.75, t0, { norm_lufs: -17, fin: 0.02, fout: 0.1 })
  // the result, honest: the pre-registered measure first
  const R = t0 + 13.1
  s.clearAt(R)
  s.tl('tl.set("#s09-sp",{opacity:0},' + r3(R - t) + ');tl.set("#s09-ph",{opacity:0},' + r3(R - t) + ');')
  const vo = VSC.find(x => x.id === 'result'), ww = J(path.join(SRC.vo, 'vo-result.words.json'))
  const a = R + 0.2, e = say(s, 'result', a)
  const sent = (k) => { let n = 0; const ss = vo.say.split(/(?<=[.!?])\s+/); for (let i = 0; i < k; i++) n += ss[i].split(/\s+/).length; return a + ww[n].start }
  const col = (x, i, num, lab, at, color) => { s.show(s.text('n' + i, num, 'left:' + x + 'px;top:300px;width:560px;text-align:center;z-index:30;' + big(150, color, 'font-weight:600;')), at, { y: 20 }); s.show(s.text('d' + i, lab, 'left:' + x + 'px;top:500px;width:560px;text-align:center;z-index:30;' + big(46, C.ink)), at + 0.2, { y: 8 }) }
  col(60, 0, N.baseline.primary, 'pre-registered measure: the kept music, before and after the line', a + 0.2, C.burg)
  col(680, 1, N.baseline.after, 'just after the changed line', sent(1), C.ink)
  col(1300, 2, N.baseline.before_inp, 'just before it (singing it all again was closer)', sent(2), C.muted)
  s.show(s.text('f', 'log-mel correlation ' + N.baseline.primary_with + ' vs ' + N.baseline.primary_without + ' · 95% CI of the difference [' + N.baseline.primary_ci95.join(', ') + '] · cases fixed in git before any generation', 'left:160px;width:1600px;top:740px;text-align:center;z-index:30;' + mono(30, C.muted)), sent(1), { y: 6 })
  cue('sfx_page', 0, 0.8, R, { gain_db: -12 })
  cue('score', 130, e + 0.8 - t0 - 13, t0 + 13, { norm_lufs: -27, fin: 0.6, fout: 0.8, loop: true })
  s.fin(e + 0.9 - t)
}
// ---------- 10. life 6: the first wrong line, then 257 ----------
{
  const s = new Scene('s10', 0, C.paper), t = s.start
  s.show(s.text('lf', 'LIFE 6 · ' + N.plan_note.reset_utc, 'left:120px;top:80px;' + mono(44, C.burg)), t + 0.1, { y: 6 })
  const blk = (x, w, lab, sub, hl) => '<div style="position:absolute;left:' + x + 'px;top:0;width:' + w + 'px;height:170px;box-sizing:border-box;border:3px solid ' + (hl ? C.burg : C.ink) + ';background:' + (hl ? C.burg : 'transparent') + ';color:' + (hl ? C.cream : C.ink) + ';padding:22px 24px"><div style="font:500 34px/1.2 \'Plex Mono\'">' + lab + '</div><div style="font:400 30px/1.3 \'Plex Mono\';opacity:.85;margin-top:10px">' + sub + '</div></div>'
  s.add('<div id="s10-pl" class="k" style="left:120px;top:170px;width:1680px;height:170px">' + blk(0, 300, 'song', N.socks.plan.before, false) + blk(316, 640, '“' + N.socks.it + '”', 'new, ' + N.socks.plan.line, true) + blk(972, 708, 'song', N.socks.plan.after, false) + '</div>')
  onScreen.push(N.socks.plan.before, N.socks.plan.line, N.socks.plan.after)
  s.show('#s10-pl', t + 0.3, { y: 12 })
  s.show(s.text('cl', N.socks.call_utc + ' · Eleven Music · ' + N.socks.secs + ' s', 'left:120px;top:400px;' + big(96, C.burg)), t + 0.6)
  const e = say(s, 'socks', t + 0.4)
  s.show(s.text('sh', 'Scribe heard: “' + N.socks.heard + '” · every word', 'left:120px;top:540px;' + mono(44, C.ink)), e - 2.2, { y: 8 })
  const sung = e + 0.5
  s.surtitle('su', N.socks.it, N.socks.en, sung, sung + 3.44)
  cue('socks_path', 0, 9.0, sung - 4.46, { norm_lufs: -17, fin: 0.6, fout: 0.8 })
  // the wall of every wrong line in the game
  const W0 = sung + 3.8
  const per = Math.ceil(takes.length / 9)
  let wall = ''
  for (let c = 0; c < 9; c++) wall += '<div style="position:absolute;left:' + (c * 213) + 'px;top:0;width:205px">' + takes.slice(c * per, (c + 1) * per).map(t => '<div style="height:35px;white-space:nowrap;overflow:hidden"><i>' + esc(t.it) + '</i></div>').join('') + '</div>'
  onScreen.push(...takes.map(t => t.it))
  s.clearAt(W0)
  s.tl('tl.set("#s10-pl",{opacity:0},' + r3(W0 - t) + ');')
  s.add('<div id="s10-wl" class="k" style="left:0;top:0;width:1920px;height:1080px;background:' + C.paper + ';z-index:32"><div id="s10-ww" data-layout-ignore style="position:absolute;left:8px;top:12px;width:1920px;font:italic 400 19px/35px Garamond;color:' + C.ink + ';transform-origin:0 0">' + wall + '</div></div>')
  s.tl('tl.set("#s10-wl",{opacity:1},' + r3(W0 - t) + ');tl.fromTo("#s10-ww",{scale:3.2,x:-40,y:-30},{scale:1,x:0,y:0,duration:4.6,ease:"power2.inOut"},' + r3(W0 - t) + ');')
  const picks = takes.filter(x => x.act === 1).slice(1, 6)
  picks.forEach((tk, i) => cue('take_' + i, 0, 1.6, W0 + i * 0.9, { norm_lufs: -18, fin: 0.02, fout: 0.25, take: tk }))
  s.add('<div id="s10-wb" class="k" style="left:0;top:0;width:1920px;height:150px;background:rgba(36,16,18,.95);z-index:34"></div>')
  s.show('#s10-wb', W0 + 4.6, { y: 0 })
  s.show(s.text('wo', N.takes.show + ' kept: ' + N.takes.rule, 'left:120px;top:50px;width:1680px;z-index:35;' + mono(fit(N.takes.show + ' kept: ' + N.takes.rule, 38), C.gold)), W0 + 4.7, { y: 6 })
  const e2 = say(s, 'takes', W0 + 4.7)
  cue('score', 160, e2 + 0.6 - W0, W0, { norm_lufs: -27, fin: 0.5, fout: 0.6, loop: true })
  s.fin(e2 + 0.5 - t)
}
// ---------- 11. lives 7-13 on Act VI ----------
{
  const s = new Scene('s11', 0, '#000'), t = s.start
  const sh = shot('a6-run'), A = actAt(sh)
  const from = A + act6.lines[1].s_ms / 1000 - 1.15
  const notes = { 7: 'I had just read W/inputs.jsonl', 8: 'Stage 6 film. The captures were started', 9: 'I was setting up judge round 2', 10: 'I was building the v0.4 proof folder', 11: 'Judge round 3 is underway', 12: 'Acts IV–VI generation has finished', 13: 'Re-cutting the trailer' }
  const e = say(s, 'montage', t + 0.3)
  const step = 1.45, mutes = []
  N.lives_montage.forEach((L, i) => {
    const a = t + 0.6 + i * step
    s.curtain(a, a + 0.32, '', '', { close: 0.14 })
    cue('sfx_whisper', 0, 0.9, a, { gain_db: -9 })
    mutes.push([a + 0.05, a + 0.35])
    const tx = 'LIFE ' + L.life + ' · ' + L.utc + ' · “' + notes[L.life] + '…”'
    s.show(s.text('c' + i, tx, 'left:60px;top:850px;padding:14px 24px;background:' + C.maroon + ';z-index:45;' + mono(fit(tx, 40, 1700), C.gold)), a + 0.3, { y: 0, d: 0.12 })
    if (i < N.lives_montage.length - 1) s.hide(s.q('c' + i), a + step, 0.05)
  })
  const D = Math.max(e + 0.4, t + 0.6 + 7 * step + 0.6) - t
  s.video('v', 'a6-run', from, t, D)
  s.h.unshift(s.h.pop())
  cue('a6_run', from, D, t, { norm_lufs: -18, mutes, fout: 0.6 })
  s.fin(D)
}
// ---------- 12. life 14: its own memory too big to read ----------
{
  const s = new Scene('s12', 0, C.night), t = s.start
  const L = N.life14
  s.curtain(t, t + 1.1, 'LIFE 14 · ' + L.wake, '', { startClosed: true })
  cue('sfx_whisper', 0, 0.9, t + 0.05, { gain_db: -6 })
  const row = (x, top, txt, at, col = C.cream) => { s.show(s.text(x, esc(txt), 'left:120px;top:' + top + 'px;width:1700px;white-space:nowrap;' + mono(fit(txt, 40, 1700), col)), at, { y: 0, d: 0.2 }) }
  const e1 = say(s, 'l14a', t + 1.3)
  row('a', 140, L.think + '  thinking: ' + L.thought, t + 1.5, '#CFC4B2')
  row('b', 230, L.grep + '  $ grep -o \'fly deploy…\' its-own-session.jsonl  → nothing', t + 3.4)
  row('c', 320, L.read_fail + '  read its-own-session.jsonl', e1 - 0.6)
  row('d', 410, 'File content (' + L.file_mb + 'MB) exceeds maximum allowed size (' + L.limit_mb + 'MB).', e1 + 0.2, '#FF6B6B')
  cue('sfx_baton', 0, 0.8, e1 + 0.2, { gain_db: -10 })
  const e2 = say(s, 'l14b', e1 + 0.7)
  row('f', 560, L.found + '  $ ' + L.rg + ' its-own-session.jsonl  → found', e2 + 0.4)
  row('g', 650, L.deploy_window + '  $ fly deploy --remote-only -a hk-season-2', e2 + 1.8)
  const e3 = say(s, 'l14c', e2 + 0.4)
  s.show(s.text('h', L.wake_to_deploy + ' from waking up to a deploy', 'left:120px;top:770px;' + big(80, C.gold)), e3 - 1.6)
  cue('a4_run', 6.0, e3 + 0.8 - t, t, { norm_lufs: -26, fin: 0.8, fout: 0.8 })
  s.fin(e3 + 0.7 - t)
}
// ---------- 13. what it could not fix ----------
{
  const s = new Scene('s13', 0, C.night), t = s.start
  s.term('bl', 'blob', t + 0.05, t + 14)
  const a = t + 1.0, e = say(s, 'notfixed', a)
  s.show(s.text('b', 'Act I’s music: the same bytes in all ' + N.sound.tags + ' versions', 'left:860px;top:200px;width:960px;z-index:20;' + big(66, C.cream)), t + 4.0)
  s.show(s.text('c', 'AI judge agents (Claude), sound score, ' + N.sound.scores.length + ' rounds: ' + N.sound.scores.join(' · '), 'left:860px;top:420px;width:960px;z-index:20;' + big(58, C.gold)), e - 3.4)
  s.show(s.text('d', 'No person listened to the final mix.', 'left:860px;top:640px;width:960px;z-index:20;' + big(58, C.cream)), e - 0.6)
  cue('act1', 0, e + 1.4 - t, t, { norm_lufs: -24, fin: 0.6, fout: 1.0 })
  s.fin(e + 1.4 - t)
}
// ---------- 14. encore: the memo, sung back ----------
{
  const s = new Scene('s14', 0, C.paper), t = s.start
  s.show(s.text('lb', 'VOICE MEMO · ' + N.memo.date.toUpperCase() + ' · ' + N.team.name.toUpperCase(), 'left:120px;top:90px;' + mono(38, C.burg)), t + 0.1, { y: 6 })
  const c2 = t + 0.4
  s.words('m', memoW[1].words.map(w => ({ w: w.w, t: c2 + w.s })), 'position:absolute;left:120px;top:170px;width:1680px;' + big(124))
  cue('memo', 61.96 - 0.05, 2.42 + 0.35, c2 - 0.05, { norm_lufs: -15, fin: 0.04, fout: 0.15 })
  const e = say(s, 'encore', c2 + 3.0)
  const tries = N.encore.tries
  tries.slice(0, 2).forEach((tr, i) => {
    const tx = tr.utc + ' · typed “' + tr.text + '” · Scribe heard “' + tr.heard.replace(/\.$/, '') + '”'
    s.show(s.text('r' + i, esc(tx), 'left:120px;top:' + (420 + i * 90) + 'px;width:1700px;white-space:nowrap;' + mono(fit(tx, 40, 1700), C.ink)), e - 2.8 + i * 1.0, { y: 6 })
  })
  s.show(s.text('x', 'Not the memo’s words, so again.', 'left:120px;top:620px;' + mono(40, C.burg)), e - 0.6, { y: 4 })
  const vAt = e + 0.6, vFrom = 4.0, playV = N.encore.capture.play_at_s
  const on = vAt + (playV - vFrom) + 3.58, done = on + 2.9
  const D = done + 3.4 - t
  s.video('v', 'enc-memo2-4k', vFrom, vAt, t + D - vAt, 'z-index:20;transform-origin:0 0')
  s.tl('tl.fromTo("' + s.q('v') + '",{opacity:0},{opacity:1,duration:0.2},' + r3(vAt - t) + ');')
  const zoom = (at, sc, cx, cy, d = 0.8) => s.tl('tl.to("' + s.q('v') + '",{scale:' + sc + ',x:' + (960 - cx * sc).toFixed(0) + ',y:' + (540 - cy * sc).toFixed(0) + ',duration:' + d + ',ease:"power2.inOut"},' + r3(at - t) + ');')
  zoom(vAt + 0.2, 1.6, 900, 330, 1.2)
  zoom(vAt + (playV - vFrom) + 0.5, 1.9, 900, 575, 0.8)
  zoom(on - 0.4, 1.25, 960, 560, 1.0)
  s.add('<div id="s14-tag" class="k" style="right:60px;top:60px;padding:12px 22px;background:' + C.maroon + ';z-index:30;' + mono(40, C.gold) + '">' + esc(tries[2].utc + ' · third try, live in the game') + '</div>')
  onScreen.push(tries[2].utc + ' · third try, live in the game')
  s.show('#s14-tag', vAt + 0.3, { y: 0 })
  s.surtitle('su', tries[2].heard, 'Scribe heard every word', on, done + 0.6)
  cue('enc_win', 33.0, D - (vAt + playV - vFrom - t), vAt + (playV - vFrom), { norm_lufs: -16, fin: 0.05, fout: 1.2 })
  say(s, 'third', done + 0.7)
  s.fin(D)
}
// ---------- 15. team, end ----------
{
  const s = new Scene('s15', 0, C.maroon), t = s.start
  s.show(s.text('n', N.team.name, 'left:120px;top:240px;' + big(150, C.cream)), t + 0.1)
  s.show(s.text('p', N.team.place, 'left:124px;top:420px;' + mono(44, C.gold)), t + 0.4, { y: 8 })
  s.show(s.text('b', 'Built by ' + N.team.name + ' with AI agents (Claude).', 'left:120px;top:540px;width:1680px;' + big(76, C.cream, 'font-style:italic;')), t + 0.7)
  const e = say(s, 'end', t + 1.0)
  const E = e + 0.8
  s.clearAt(E)
  s.add('<div id="s15-pp" class="k" style="left:0;top:0;width:1920px;height:1080px;background:' + C.paper + ';z-index:20"></div>')
  s.tl('tl.set("#s15-pp",{opacity:1},' + r3(E - t) + ');')
  s.show(s.text('t', 'The Prompter', 'left:0;width:1920px;top:220px;text-align:center;z-index:30;' + big(170)), E + 0.05, { y: 30 })
  s.show(s.text('w', 'Whisper the line one beat early.', 'left:0;width:1920px;top:430px;text-align:center;z-index:30;' + big(80, C.burg, 'font-style:italic;')), E + 0.4)
  s.show(s.text('u', 'Play: hk-season-2.fly.dev', 'left:0;width:1920px;top:640px;text-align:center;z-index:30;' + mono(52, C.ink)), E + 0.8, { y: 6 })
  s.show(s.text('m', 'How it was made: hk-season-2-bts.fly.dev', 'left:0;width:1920px;top:730px;text-align:center;z-index:30;' + mono(44, C.muted)), E + 1.1, { y: 6 })
  cue('sfx_applause', 0, 5.0, t, { gain_db: -14, fin: 0.8, fout: 2.0 })
  cue('act1', 39.0, E + 5.5 - t, t, { norm_lufs: -21, fin: 1.0, fout: 2.5 })
  s.fin(E + 5.5 - t)
}
// room tone under everything: no digital silence anywhere
cue('roomtone', 0, r3(T), 0, { bus: 'bed', norm_lufs: -38, loop: true, fin: 0.5, fout: 1.0 })
const TOTAL = r3(T)

// ---------- write the project ----------
fs.mkdirSync(path.join(OUT, 'compositions'), { recursive: true })
for (const s of scenes) fs.writeFileSync(path.join(OUT, 'compositions', s.id + '.html'), s.html())
const hosts = scenes.map(s => '      <div id="' + s.id + '" data-composition-id="' + s.id + '" data-composition-src="compositions/' + s.id + '.html" data-start="' + s.start + '" data-duration="' + s.dur + '" data-track-index="1" data-track-kind="graphics" data-width="1920" data-height="1080"></div>')
fs.writeFileSync(path.join(OUT, 'index.html'), '<!doctype html>\n<html>\n  <head>\n    <meta charset="utf-8">\n    <title>Fifteen Lives</title>\n    <script src="https://cdn.jsdelivr.net/npm/gsap@3.14.2/dist/gsap.min.js"></script>\n    <style>html,body{margin:0;background:#000}#main{position:relative;width:1920px;height:1080px;overflow:hidden}</style>\n  </head>\n  <body>\n    <div id="main" data-composition-id="main" data-width="1920" data-height="1080" data-duration="' + TOTAL + '">\n' + hosts.join('\n') + '\n      <audio id="mix" class="clip" data-start="0" data-duration="' + TOTAL + '" data-track-index="20" data-volume="1" src="assets/a/mix.wav"></audio>\n    </div>\n    <script>\n      window.__timelines = window.__timelines || {};\n      window.__timelines["main"] = gsap.timeline({ paused: true });\n    </script>\n  </body>\n</html>\n')
// audio cue list for tools/mix.py
const sources = { ...SRC.audio, ...VOSRC }
for (const c of cues) if (c.take) { sources[c.src] = SRC.game + '/web/audio/act' + c.take.act + '/' + takeFile(c.take); c.from = 0 }
function takeFile(t) { const d = J(SRC.game + '/web/data/act' + t.act + '.json'); const L = d.lines[t.line]; const k = L.takes.findIndex(x => x && x.it === t.it); return L.takes[k].file }
// a take clip starts at start_ms of the act; begin just before the sung onset
for (const c of cues) if (c.take) { const d = J(SRC.game + '/web/data/act' + c.take.act + '.json'); const L = d.lines[c.take.line]; const tk = L.takes.find(x => x && x.it === c.take.it); c.from = r3(Math.max(0, (L.onset_ms - tk.start_ms) / 1000 - 0.08)); delete c.take }
fs.writeFileSync(path.join(OUT, 'cues.json'), JSON.stringify({ total: TOTAL, sources, cues }, null, 1))
fs.writeFileSync(path.join(OUT, 'onscreen.json'), JSON.stringify(onScreen, null, 1))
console.log(JSON.stringify({ total: TOTAL, scenes: scenes.map(s => s.id + '@' + s.start + '+' + s.dur), cues: cues.length, vo: VOJ.segments.length }))
