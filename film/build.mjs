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
  html() {
    return '<template>\n<style>\n' + FONTS + '\n#root{position:absolute;inset:0;overflow:hidden;background:' + this.bg + ';color:' + C.ink + '}\n' +
      '.k{position:absolute;opacity:0}.w{display:inline-block;opacity:0}.ch{opacity:0}\n' +
      '.cur{position:absolute;top:0;width:962px;height:1080px;z-index:40;background:repeating-linear-gradient(90deg,#5e0c16 0 26px,#86151f 26px 54px,#6c0f19 54px 80px);box-shadow:inset 0 -120px 160px rgba(0,0,0,.45)}\n' +
      '.curL{left:0;box-shadow:inset -40px 0 70px rgba(0,0,0,.55),inset 0 -120px 160px rgba(0,0,0,.45)}.curR{right:0;box-shadow:inset 40px 0 70px rgba(0,0,0,.55),inset 0 -120px 160px rgba(0,0,0,.45)}\n' +
      '.sur{position:absolute;left:0;bottom:0;width:1920px;height:170px;background:' + C.maroon + 'F2;opacity:0;z-index:45;text-align:center;padding-top:30px;box-sizing:border-box}\n' +
      '.sur i{display:block;font:italic 500 66px/1.05 Garamond;color:' + C.gold + '}.sur span{display:block;margin-top:10px;font:400 30px/1 Garamond;color:#E9DFCC}\n' +
      '.mono{font-family:"Plex Mono",monospace}\n' + this.c.join('\n') + '\n</style>\n' +
      '<div id="root" data-composition-id="' + this.id + '" data-width="1920" data-height="1080">\n<div id="' + this.id + '-cam" style="position:absolute;left:0;top:0;width:1920px;height:1080px;transform-origin:50% 50%">\n' + this.h.join('\n') + '\n</div>\n</div>\n' +
      '<script>\n(function(){\nconst tl = gsap.timeline({ paused: true });\ntl.fromTo("#' + this.id + '-cam",{scale:1},{scale:' + (this.drift ?? 1.025) + ',duration:' + this.dur + ',ease:"none"},0);\n' + this.a.join('\n') + '\ntl.set({}, {}, ' + this.dur + ');\nwindow.__timelines["' + this.id + '"] = tl;\n})();\n</script>\n</template>\n'
  }
}
const cue = (src, from, dur, at, o = {}) => cues.push({ src, from: r3(from), dur: r3(dur), at: r3(at), ...o })
const big = (size = 100, color = C.ink, extra = '') => 'font:400 ' + size + 'px/1.08 Garamond;color:' + color + ';' + extra
const mono = (size = 34, color = C.muted, extra = '') => 'font:400 ' + size + 'px/1.35 \'Plex Mono\',monospace;color:' + color + ';' + extra
const band = (top, h, color = '#F2EADB') => '<div style="position:absolute;left:0;top:' + top + 'px;width:1920px;height:' + h + 'px;background:' + color + '"></div>'

// ---------- 1. open: the game itself (0-14) ----------
{
  const s = new Scene('s01', 14, '#000')
  const sh = shot('open-a1'), from = 3.5
  s.video('v', 'open-a1', from, 0, 14)
  s.tl('tl.fromTo("' + s.q('v') + '",{scale:1.0},{scale:1.08,duration:14,ease:"none",transformOrigin:"50% 55%"},0);')
  s.add('<div id="s01-bd" class="k" style="left:0;top:0;width:1920px;height:330px;background:linear-gradient(rgba(242,234,219,.97) 72%,rgba(242,234,219,0))"></div>')
  s.tl('tl.fromTo("#s01-bd",{opacity:1},{opacity:1,duration:0.01},0);')
  const w1 = 'A game about an opera singer who forgets her lines.'.split(' ').map((w, i) => ({ w, t: 0.05 + i * 0.16 }))
  s.words('t1', w1, 'position:absolute;left:120px;top:50px;width:1680px;' + big(104))
  s.hide(s.q('t1'), 4.3)
  const w2 = 'You whisper each line to her one beat early.'.split(' ').map((w, i) => ({ w, t: 9.7 + i * 0.2 }))
  s.words('t2', w2, 'position:absolute;left:120px;top:50px;width:1680px;' + big(104))
  // audio: the capture's own rebuilt game audio
  cue('open_a1', from, 21, 0, { norm_lufs: -18, env: [[0, 0], [13.6, 0], [14.6, -7], [21, -7]], fout: 1.8 })
}
// ---------- 2. title (14-21) ----------
{
  const s = new Scene('s02', 7, '#000')
  s.video('v', 'open-a1', 17.5, 14, 7)
  s.add('<div style="position:absolute;inset:0;background:rgba(36,16,18,.86)"></div>')
  s.show(s.text('ti', 'Fifteen Lives', 'left:0;width:1920px;top:300px;text-align:center;' + big(210, C.cream)), 14.05, { y: 40, d: 0.7 })
  s.show(s.text('su', 'How AI agents (Claude) built The Prompter in one night, run by one person.', 'left:260px;width:1400px;top:560px;text-align:center;' + big(62, C.gold, 'font-style:italic;')), 14.9)
  s.show(s.text('re', 'Every log line, file, voice and sound in this film is real.', 'left:0;width:1920px;top:800px;text-align:center;' + mono(32, '#CDBFA8')), 16.4)
}
// ---------- 3. the memo (21-34) ----------
{
  const s = new Scene('s03', 13, C.paper)
  s.show(s.text('lb', 'VOICE MEMO · ' + N.memo.date.toUpperCase() + ' · ' + N.team.name.toUpperCase(), 'left:120px;top:90px;' + mono(34, C.burg)), 21.1, { y: 8 })
  const bars = peaks.all.map((p, i) => '<div style="position:absolute;left:' + (120 + i * 4.67).toFixed(1) + 'px;bottom:0;width:3px;height:' + Math.max(2, p * 120).toFixed(0) + 'px;background:' + C.ink + ';opacity:.55"></div>').join('')
  s.add('<div id="s03-wf" class="k" style="left:0;top:160px;width:1920px;height:130px">' + bars + '</div>')
  s.show('#s03-wf', 21.2, { y: 0 })
  const px = (sec) => (120 + sec / peaks.dur * 360 * 4.67).toFixed(1)
  s.add('<div id="s03-ph" class="k" style="left:0;top:150px;width:4px;height:150px;background:' + C.burg + '"></div>')
  s.tl('tl.fromTo("#s03-ph",{x:' + px(46.98) + ',opacity:1},{x:' + px(52.3) + ',duration:5.32,ease:"none"},1.0);tl.set("#s03-ph",{x:' + px(61.96) + '},7.2);tl.to("#s03-ph",{x:' + px(64.38) + ',duration:2.42,ease:"none"},7.2);tl.to("#s03-ph",{opacity:0,duration:.3},9.8);')
  const c1 = 22.0, c2 = 28.2
  s.words('m1', memoW[0].words.map(w => ({ w: w.w, t: c1 + w.s })), 'position:absolute;left:120px;top:380px;width:1680px;' + big(128))
  s.hide(s.q('m1'), 27.9)
  s.words('m2', memoW[1].words.map(w => ({ w: w.w, t: c2 + w.s })), 'position:absolute;left:120px;top:380px;width:1680px;' + big(128))
  s.hide(s.q('m2'), 30.9)
  s.show(s.text('c', 'Five days later, a lead agent (Claude) started work on it.', 'left:120px;top:380px;width:1680px;' + big(112)), 31.1)
  s.show(s.text('cd', '6 Dec 2026 · ' + N.session.show_start + ' UTC', 'left:124px;top:680px;' + mono(44, C.burg)), 31.6, { y: 8 })
  cue('memo', 46.98 - 0.05, 5.32 + 0.35, c1 - 0.05, { norm_lufs: -16, fin: 0.04, fout: 0.15 })
  cue('memo', 61.96 - 0.05, 2.42 + 0.35, c2 - 0.05, { norm_lufs: -16, fin: 0.04, fout: 0.15 })
  cue('sfx_page', 0, 0.8, 31.05, { gain_db: -14 })
}
// ---------- 4. life 1 and the first wipe (34-52) ----------
{
  const s = new Scene('s04', 18, C.night)
  const l1 = logAll.filter(l => l.t >= '16:40:53' && l.t < '16:54:26')
  s.add('<div id="s04-log" data-layout-ignore style="position:absolute;left:120px;top:0;width:1700px;' + mono(26, '#B9AE9C') + 'opacity:.5;white-space:nowrap">' + l1.map(l => esc(l.t + '  ' + l.a)).join('<br>') + '</div>')
  const lh = 26 * 1.35, hgt = l1.length * lh
  s.tl('tl.fromTo("#s04-log",{y:1080},{y:' + (-hgt + 700).toFixed(0) + ',duration:7,ease:"none"},0);')
  s.add('<div style="position:absolute;left:0;top:0;width:1920px;height:330px;background:linear-gradient(' + C.night + ' 75%,rgba(18,13,12,0))"></div>')
  s.show(s.text('lf', 'LIFE 1', 'left:120px;top:70px;' + big(130, C.cream)), 34.05, { y: 20 })
  s.show(s.text('tm', N.session.show_start + ' UTC · the brief arrives', 'left:124px;top:220px;' + mono(36, C.gold)), 34.3, { y: 8 })
  // memory meter
  s.add('<div id="s04-mt" style="position:absolute;left:1100px;top:120px;width:700px;height:26px;border:2px solid ' + C.gold + '"><div id="s04-mf" style="width:100%;height:100%;background:' + C.gold + ';transform-origin:0 50%;transform:scaleX(0)"></div></div>')
  s.add('<div id="s04-mc" style="position:absolute;left:1100px;top:165px;' + mono(30, C.gold) + '">memory: 0 tokens</div>')
  s.tl('tl.fromTo("#s04-mf",{scaleX:0},{scaleX:1,duration:6.4,ease:"power1.in"},0.2);')
  s.tl('const mc={v:0};tl.fromTo(mc,{v:0},{v:' + N.resets.first.pre_tokens.replace(/,/g, '') + ',duration:6.4,ease:"power1.in",onUpdate:()=>{document.querySelector("#s04-mc").textContent="memory: "+Math.round(mc.v).toLocaleString("en-US")+" tokens"}},0.2);')
  s.tl('tl.to("#s04-mf",{backgroundColor:"#C8303E",duration:0.2},6.4);')
  onScreen.push('memory: ' + N.resets.first.pre_tokens + ' tokens')
  // curtain one beat before the sung line
  s.curtain(41.0, 46.1, N.resets.first.utc + ' UTC', 'memory full · ' + N.resets.first.pre_tokens + ' tokens', { lineSize: 40 })
  s.surtitle('su', N.sung_note.text, '', 41.52, 45.94)
  s.show(s.text('nt', 'Eleven Music re-sang the agent’s note into the game’s own Act I.', 'left:260px;width:1400px;top:640px;text-align:center;' + big(40, '#E9DFCC', 'font-style:italic;') + 'z-index:42'), 42.0, { y: 6 })
  s.hide(s.q('nt'), 45.95, 0.2)
  s.show(s.text('sm', '“' + N.resets.summary_string + '”', 'left:260px;width:1400px;top:740px;text-align:center;' + mono(30, C.cream) + 'z-index:42'), 43.0, { y: 6 })
  s.hide(s.q('sm'), 45.95, 0.2)
  // after the wipe: the explainer on paper
  s.clearAt(46.3)
  s.tl('tl.set("#s04-log",{opacity:0},12.1);tl.set("#s04-mt",{opacity:0},12.1);tl.set("#s04-mc",{opacity:0},12.1);')
  s.add('<div id="s04-pp" class="k" style="left:0;top:0;width:1920px;height:1080px;background:' + C.paper + ';z-index:20"></div>')
  s.tl('tl.set("#s04-pp",{opacity:1},12.05);')
  s.show(s.text('x1', 'Its memory was full. It wrote a summary for its next self, kept about ' + N.resets.show_kept.replace('about ', '') + ', and carried on from the note.', 'left:120px;top:80px;width:1680px;z-index:30;' + big(82)), 46.4)
  s.show(s.text('x2', '<span style="color:' + C.burg + '">LIFE 2 · 16:54 · its note says:</span><br>“' + esc('Continue per the brief: write W/requirements.md, then W/ideas.md (40+ angles…)') + '”', 'left:120px;top:430px;width:1680px;z-index:30;' + mono(32, C.ink)), 47.4, { y: 10 })
  s.show(s.text('x3', 'That night it happened ' + N.resets.show + ' times.', 'left:120px;top:740px;width:1680px;z-index:30;' + big(120, C.burg)), 49.6)
  cue('sung2', 4.0, 17.0, 34.0, { norm_lufs: -17, fin: 0.2, fout: 1.2 })
}
// ---------- 5. RUNO, lives 2-5 (52-66) ----------
{
  const s = new Scene('s05', 14, '#000')
  s.video('v', 'runo', 10, 52, 14)
  s.add(band(0, 190))
  s.show(s.text('t', 'Lives 2 to 5 built RUNO, a rhythm game.', 'left:120px;top:40px;width:1680px;' + big(100)), 52.1)
  const w = [[55.3, 3, '17:23'], [58.3, 4, '17:45'], [61.3, 5, '18:02']]
  for (const [t, n, hm] of w) { s.curtain(t, t + 0.75, 'LIFE ' + n + ' · ' + hm, '', { close: 0.22 }); cue('sfx_whisper', 0, 0.9, t + 0.12, { gain_db: -4 }) }
  s.add('<div id="s05-bb" class="k" style="left:0;top:820px;width:1920px;height:260px;background:rgba(242,234,219,.96)"></div>')
  s.show('#s05-bb', 62.6, { y: 0 })
  s.show(s.text('n', N.runo.show_calls + ' tool calls in ' + N.runo.show_min + ' minutes. Judges: ' + N.runo.judges_r1[0] + ' and ' + N.runo.judges_r1[1] + ' out of 10.', 'left:120px;top:860px;width:1680px;' + big(76)), 62.8)
  cue('runo', 10, 14, 52, { norm_lufs: -19, mutes: w.map(([t]) => [t + 0.1, t + 0.7]), fout: 0.6 })
}
// ---------- 6. the 18:52 note (66-84) ----------
let clickTimes = []
{
  const s = new Scene('s06', 18, C.paper)
  s.show(s.text('h', N.note.sent_utc + ' UTC · ' + N.team.name + ' types a note to his agents', 'left:120px;top:90px;' + mono(36, C.burg)), 66.2, { y: 8 })
  clickTimes = s.type('q', N.note.text, 67.2, 22, 'position:absolute;left:120px;top:190px;width:1680px;' + big(82, C.ink, 'font-style:italic;'))
  s.show(s.text('w', N.note.words + ' words', 'left:120px;top:680px;' + mono(34, C.muted)), 75.6, { y: 8 })
  s.show(s.text('r', N.note.sent_utc + ' typed → ' + N.note.arrived_utc + ' reached the lead agent (' + N.note.relay + ') → ' + N.note.acted_utc + ' it acted (' + N.note.react_s + ' s)', 'left:120px;top:750px;width:1700px;' + mono(38, C.ink)), 76.4, { y: 8 })
  s.curtain(79.6, 81.4, 'LIFE 6 · 18:59')
  s.clearAt(80.0)
  s.add('<div id="s06-pp" class="k" style="left:0;top:0;width:1920px;height:1080px;background:' + C.paper + ';z-index:20"></div>')
  s.tl('tl.set("#s06-pp",{opacity:1},' + r3(80.0 - 66) + ');')
  s.show(s.text('d', N.runo.dropped_utc + ' · RUNO dropped. Back to the idea.', 'left:120px;top:440px;width:1680px;z-index:30;' + big(100)), 81.6)
  cue('sfx_baton', 0, 0.8, 79.6, { gain_db: -6 })
}
cues.push({ clicks: clickTimes.filter((_, i) => N.note.text[i] !== ' '), gain_db: -26 })
// ---------- 7. 150 ideas (84-96) ----------
{
  const s = new Scene('s07', 12, C.paper)
  const cols = 5, per = Math.ceil(ideas.length / cols)
  const cell = (i) => '<div style="height:33px;white-space:nowrap;overflow:hidden;' + (i.title.includes('Prompter') ? 'color:' + C.burg + ';font-weight:700' : i.fate === 'struck' ? 'color:#A39886;text-decoration:line-through' : i.fate === 'kept' ? 'color:' + C.ink : 'color:#7d7366') + '">' + i.n + '. ' + esc(i.title) + '</div>'
  let wall = ''
  for (let c = 0; c < cols; c++) wall += '<div style="position:absolute;left:' + (c * 384) + 'px;top:0;width:370px">' + ideas.slice(c * per, (c + 1) * per).map(cell).join('') + '</div>'
  s.add('<div id="s07-wall" data-layout-ignore style="position:absolute;left:0;top:0;width:1920px;height:1010px;font:400 25px/33px Garamond;transform-origin:0 0">' + wall + '</div>')
  onScreen.push(...ideas.map(i => i.n + '. ' + i.title))
  const pi = ideas.findIndex(i => i.title === "The Prompter's Box"), pc = Math.floor(pi / per), pr = pi % per
  const px = pc * 384 + 120, py = pr * 33 + 16
  s.tl('tl.fromTo("#s07-wall",{scale:1.9,x:-200,y:-120},{scale:1,x:0,y:35,duration:5.5,ease:"power2.inOut"},0);')
  s.tl('tl.to("#s07-wall",{scale:2.6,x:' + (960 - px * 2.6).toFixed(0) + ',y:' + (520 - py * 2.6).toFixed(0) + ',duration:1.6,ease:"power3.inOut"},' + r3(93.4 - 84) + ');')
  s.add(band(0, 100))
  s.show(s.text('lb', N.ideas.ideators + ' ideators · ' + N.ideas.ideas + ' ideas · ' + N.ideas.spikes + ' spikes · ' + N.ideas.judges + ' judges', 'left:120px;top:26px;' + mono(38, C.burg)), 84.2, { y: 6 })
  s.surtitle('su', 'One hundred fifty ideas, one survived', '', 89.24, 93.34)
  cue('ideas', 16.0, 12.0, 84.0, { norm_lufs: -17, fin: 0.3, fout: 1.0 })
}
// ---------- 8. the test (96-117) ----------
{
  const s = new Scene('s08', 21, C.paper)
  s.show(s.text('a', 'Before building it, one test.', 'left:120px;top:80px;width:1680px;' + big(100)), 96.1)
  s.show(s.text('b', N.quiet.from + '–' + N.quiet.to + ' · ' + N.quiet.minutes + ' minutes · ' + N.quiet.calls + ' tool calls · ' + N.baseline.n + ' test lines fixed in git first', 'left:124px;top:210px;' + mono(34, C.burg)), 96.6, { y: 8 })
  s.show(s.text('c', 'Can Eleven Music re-sing one line and keep the music after it?', 'left:120px;top:300px;width:1680px;' + big(72)), 97.6)
  s.add('<img id="s08-sp" class="k" src="assets/img/spec.png" style="left:160px;top:560px;width:1600px;height:360px">')
  s.show('#s08-sp', 99.6, { y: 0 })
  const seg = [['ORIGINAL', 0, 4], ['RE-SING ONE LINE', 4.375, 8.375], ['SING IT ALL AGAIN', 8.75, 12.75]], t0 = 100.0
  seg.forEach(([lab, a, b], i) => {
    const x = 160 + a / 12.75 * 1600, w = (b - a) / 12.75 * 1600
    s.text('l' + i, lab, 'left:' + x.toFixed(0) + 'px;top:500px;width:' + w.toFixed(0) + 'px;text-align:center;' + mono(34, C.ink, 'font-weight:500;'))
    s.tl('tl.fromTo("' + s.q('l' + i) + '",{opacity:0.25},{opacity:1,duration:0.15},' + r3(t0 + a - 96) + ');tl.to("' + s.q('l' + i) + '",{opacity:0.35,duration:0.2},' + r3(t0 + b - 96) + ');')
  })
  s.show(s.text('d', '4 seconds of music just after the changed line, three ways:', 'left:160px;top:940px;' + mono(30, C.muted)), 99.8, { y: 6 })
  s.add('<div id="s08-ph" class="k" style="left:160px;top:555px;width:4px;height:370px;background:' + C.burg + '"></div>')
  s.tl('tl.fromTo("#s08-ph",{x:0,opacity:1},{x:1600,duration:12.75,ease:"none"},' + r3(t0 - 96) + ');')
  // the peak: 27 of 30 on the hit
  const P = 113.5
  s.clearAt(P)
  s.tl('tl.set("#s08-sp",{opacity:0},' + r3(P - 96) + ');tl.set("#s08-ph",{opacity:0},' + r3(P - 96) + ');')
  s.add('<div id="s08-pp" class="k" style="left:0;top:0;width:1920px;height:1080px;background:' + C.paper + ';z-index:20"></div>')
  s.tl('tl.set("#s08-pp",{opacity:1},' + r3(P - 96) + ');')
  s.text('pk', N.baseline.show, 'left:0;width:1920px;top:180px;text-align:center;z-index:30;' + big(260, C.burg, 'font-weight:600;'))
  s.tl('tl.fromTo("' + s.q('pk') + '",{opacity:0,scale:1.25},{opacity:1,scale:1,duration:0.35,ease:"power4.out"},' + r3(P - 96) + ');')
  s.show(s.text('pe', 'test lines where re-singing one line kept the music after it closer to the original than singing it all again', 'left:260px;width:1400px;top:520px;text-align:center;z-index:30;' + big(54)), P + 0.5)
  s.show(s.text('pf', 'log-mel correlation ' + N.baseline.after_with + ' vs ' + N.baseline.after_without + ' · before the changed line, singing it all again was closer in ' + N.baseline.before_rr, 'left:260px;width:1400px;top:760px;text-align:center;z-index:30;' + mono(28, C.muted)), P + 1.2, { y: 6 })
  cue('scoglio', 0, 12.75, t0, { norm_lufs: -17 })
  cue('act1', 43.85 - 0.05, 3.6, P - 0.05, { norm_lufs: -15, fin: 0.02, fout: 1.4 })
  cue('sfx_applause_polite', 0, 3.2, P + 0.15, { gain_db: -9, fout: 1.0 })
}
// ---------- 9. life 7 and the socks line (117-142) ----------
{
  const s = new Scene('s09', 25, C.paper)
  s.curtain(117.0, 120.1, 'LIFE 7 · ' + N.plan_note.reset_utc, N.plan_note.utc + ' · ' + N.plan_note.gap + ' earlier it wrote plan.md, headed “' + N.plan_note.header + '”.', { lineSize: 38 })
  cue('sfx_whisper', 0, 0.9, 117.15, { gain_db: -4 })
  s.show(s.text('fn', 'content-raw/act1/plan_w00_t1_k1.json · the first wrong line', 'left:120px;top:90px;' + mono(34, C.burg)), 120.3, { y: 6 })
  const blk = (x, w, lab, sub, hl) => '<div style="position:absolute;left:' + x + 'px;top:0;width:' + w + 'px;height:170px;box-sizing:border-box;border:3px solid ' + (hl ? C.burg : C.ink) + ';background:' + (hl ? C.burg : 'transparent') + ';color:' + (hl ? C.cream : C.ink) + ';padding:22px 24px"><div style="font:500 30px/1.2 \'Plex Mono\'">' + lab + '</div><div style="font:400 26px/1.3 \'Plex Mono\';opacity:.8;margin-top:10px">' + sub + '</div></div>'
  s.add('<div id="s09-pl" class="k" style="left:120px;top:190px;width:1680px;height:170px">' + blk(0, 300, 'song', N.socks.plan.before, false) + blk(316, 640, '“' + N.socks.it + '”', 'new, ' + N.socks.plan.line, true) + blk(972, 708, 'song', N.socks.plan.after, false) + '</div>')
  s.show('#s09-pl', 120.5, { y: 12 })
  s.show(s.text('cl', N.socks.call_utc + ' · Eleven Music · ' + N.socks.secs + ' s', 'left:120px;top:420px;' + big(90, C.burg)), 123.6)
  s.show(s.text('sh', 'Scribe heard: “' + N.socks.heard + '” · every word', 'left:120px;top:560px;' + mono(38, C.ink)), 126.4, { y: 8 })
  s.surtitle('su', N.socks.it, N.socks.en, 124.46, 127.9)
  s.show(s.text('ls', 'Keep the song. Re-sing one line. Let a machine ear check the words.', 'left:120px;top:680px;width:1680px;' + big(70)), 128.6)
  s.clearAt(131.6)
  s.tl('tl.set("#s09-pl",{opacity:0},' + r3(131.6 - 117) + ');')
  s.add('<div id="s09-gl" class="k" style="left:0;top:0;width:1920px;height:1080px;background:' + C.night + ';z-index:20"></div>')
  s.show('#s09-gl', 131.6, { y: 0, d: 0.2 })
  s.show(s.text('cm', '$ git log --reverse | head -1', 'left:120px;top:330px;z-index:30;' + mono(40, '#9A8F7E')), 131.8, { y: 0 })
  s.show(s.text('cn', N.first_commit.sha + '  ' + N.first_commit.utc + '  ' + N.first_commit.msg, 'left:120px;top:400px;width:1700px;z-index:30;' + mono(44, C.cream)), 132.3, { y: 0, d: 0.2 })
  s.show(s.text('co', 'The Prompter’s first commit.', 'left:120px;top:560px;z-index:30;' + big(100, C.gold)), 132.9)
  // the wall of every wrong line in the game
  const per = Math.ceil(takes.length / 9)
  let wall = ''
  for (let c = 0; c < 9; c++) wall += '<div style="position:absolute;left:' + (c * 213) + 'px;top:0;width:205px">' + takes.slice(c * per, (c + 1) * per).map(t => '<div style="height:35px;white-space:nowrap;overflow:hidden"><i>' + esc(t.it) + '</i></div>').join('') + '</div>'
  onScreen.push(...takes.map(t => t.it))
  s.clearAt(135.0)
  s.add('<div id="s09-wl" class="k" style="left:0;top:0;width:1920px;height:1080px;background:' + C.paper + ';z-index:32"><div id="s09-ww" data-layout-ignore style="position:absolute;left:8px;top:12px;width:1920px;font:italic 400 19px/35px Garamond;color:' + C.ink + ';transform-origin:0 0">' + wall + '</div></div>')
  s.tl('tl.set("#s09-wl",{opacity:1},' + r3(135.0 - 117) + ');tl.fromTo("#s09-ww",{scale:3.2,x:-40,y:-30},{scale:1,x:0,y:0,duration:4.2,ease:"power2.inOut"},' + r3(135.0 - 117) + ');')
  s.add('<div id="s09-wb" class="k" style="left:0;top:820px;width:1920px;height:260px;background:rgba(36,16,18,.95);z-index:34"></div>')
  s.show('#s09-wb', 139.0, { y: 0 })
  s.show(s.text('wn', N.takes.kept + ' wrong lines in the game, each re-sung into the real song', 'left:120px;top:850px;width:1680px;z-index:35;' + big(66, C.cream)), 139.1)
  s.show(s.text('wo', N.takes.show + ' kept: ' + N.takes.rule, 'left:124px;top:960px;width:1680px;z-index:35;' + mono(30, C.gold)), 139.6, { y: 6 })
  cue('socks_path', 0, 12.0, 120.0, { norm_lufs: -17, fout: 0.8 })
  cue('sfx_page', 0, 0.8, 131.7, { gain_db: -12 })
  // five wrong takes, back to back
  const picks = takes.filter(t => t.act === 1).slice(1, 6)
  picks.forEach((t, i) => cue('take_' + i, 0, 1.6, 135.0 + i * 0.9, { norm_lufs: -18, fin: 0.02, fout: 0.25, take: t }))
}
// ---------- 10. lives 8-14 on Act VI (142-166) ----------
{
  const s = new Scene('s10', 24, '#000')
  const sh = shot('a6-run'), A = actAt(sh)
  const lineV = (k) => A + act6.lines[k].s_ms / 1000            // video seconds of line k
  const firstWipe = 142.9, from = lineV(1) - (firstWipe + 0.25 - 142)   // line 1 lands 0.25 s after the first close
  s.video('v', 'a6-run', from, 142, 24)
  const notes = { 8: 'I had just read W/inputs.jsonl', 9: 'Stage 6 film. The captures were started', 10: 'I was setting up judge round 2', 11: 'I was building the v0.4 proof folder', 12: 'Judge round 3 is underway', 13: 'Acts IV–VI generation has finished', 14: 'Re-cutting the trailer' }
  const mutes = []
  N.lives_montage.forEach((L, i) => {
    const t = 142 + (lineV(1 + i) - from) - 0.25     // one beat early: close just before the line
    s.curtain(t, t + 1.45, 'LIFE ' + L.life + ' · ' + L.utc, '“' + notes[L.life] + '…”', { close: 0.2, lineDelay: 0.05, lineSize: 42 })
    cue('sfx_whisper', 0, 0.9, t + 0.05, { gain_db: -5 })
    mutes.push([t + 0.15, t + 0.55])
  })
  s.add(band(0, 150))
  s.show(s.text('t', 'Lives 8 to 14 each began from the last one’s note.', 'left:120px;top:30px;width:1680px;' + big(80)), 142.1)
  cue('a6_run', from, 24, 142, { norm_lufs: -18, mutes, fout: 0.8 })
}
// ---------- 11. life 15 (166-188) ----------
{
  const s = new Scene('s11', 22, C.night)
  const L = N.life15
  s.curtain(166, 167.4, 'LIFE 15 · ' + L.wake, '', { startClosed: true })
  const row = (x, top, html, at, col = C.cream, size = 34) => { s.show(s.text(x, html, 'left:120px;top:' + top + 'px;width:1700px;' + mono(size, col)), at, { y: 0, d: 0.2 }) }
  row('a', 120, L.think + '  thinking: ' + esc(L.thought), 167.9, '#CFC4B2')
  row('b', 230, L.grep + '  $ grep -o \'fly deploy…\' its-own-session.jsonl   → nothing', 170.0)
  row('c', 300, L.read_fail + '  read its-own-session.jsonl', 172.0)
  row('d', 370, 'File content (' + L.file_mb + 'MB) exceeds maximum allowed size (' + L.limit_mb + 'MB).', 173.0, '#FF6B6B')
  s.show(s.text('e', 'Its own memory was too big for it to read.', 'left:120px;top:500px;width:1680px;' + big(100, C.gold)), 174.6)
  row('f', 760, L.found + '  $ ' + L.rg + ' its-own-session.jsonl   → found', 179.4)
  row('g', 830, L.deploy + '  $ fly deploy --remote-only -a hk-season-2', 181.6)
  s.show(s.text('h', L.wake_to_deploy + ' from waking up to a deploy.', 'left:120px;top:930px;' + big(76, C.cream)), 183.4)
  cue('a4_run', 6.0, 22, 166, { norm_lufs: -24, mutes: [[172.95, 178.9]], fin: 0.8, fout: 1.0 })
  cue('sfx_baton', 0, 0.8, 172.95, { gain_db: -8 })
}
// ---------- 12. what it could not fix (188-200) ----------
{
  const s = new Scene('s12', 12, C.paper)
  s.show(s.text('a', 'What fifteen lives did not fix.', 'left:120px;top:70px;width:1680px;' + big(96)), 188.1)
  const rows = N.sound.tag_list.map(t => t.padEnd(8) + ' web/audio/act1/orig.mp3  ' + N.sound.blob).join('<br>')
  onScreen.push(...N.sound.tag_list)
  s.show(s.text('t', rows, 'left:124px;top:220px;' + mono(28, C.muted, 'line-height:1.25;')), 188.6, { y: 0 })
  s.show(s.text('b', 'Act I’s music: the same bytes in all ' + N.sound.tags + ' versions.', 'left:820px;top:260px;width:1000px;' + big(64)), 190.2)
  s.show(s.text('c', 'Sound score from the judges, ' + N.sound.scores.length + ' rounds: ' + N.sound.scores.join(' · '), 'left:820px;top:520px;width:1000px;' + big(64, C.burg)), 192.6)
  s.show(s.text('d', 'No person listened to the final mix.', 'left:820px;top:780px;width:1000px;' + big(64)), 195.4)
  cue('act1', 0, 11.6, 188.2, { norm_lufs: -26, fin: 0.6, fout: 1.5 })
}
// ---------- 13. encore: the memo, sung back (200-228) ----------
{
  const s = new Scene('s13', 28, C.paper)
  s.show(s.text('lb', 'VOICE MEMO · ' + N.memo.date.toUpperCase(), 'left:120px;top:90px;' + mono(34, C.burg)), 200.1, { y: 6 })
  const c2 = 200.6
  s.words('m', memoW[1].words.map(w => ({ w: w.w, t: c2 + w.s })), 'position:absolute;left:120px;top:170px;width:1680px;' + big(104))
  cue('memo', 61.96 - 0.05, 2.42 + 0.35, c2 - 0.05, { norm_lufs: -16, fin: 0.04, fout: 0.15 })
  s.show(s.text('e', 'Typed into the game’s Encore: the Countess sings your words.', 'left:120px;top:330px;width:1680px;' + mono(36, C.ink)), 202.6, { y: 6 })
  const tries = N.encore.tries, ON = 36.58, CF = 35.8
  const at1 = 203.6, at2 = 209.2
  ;[[tries[0], at1, 'enc_a'], [tries[1], at2, 'enc_be']].forEach(([t, at, src], i) => {
    const y = 430 + i * 190
    s.show(s.text('r' + i, t.utc + ' · “' + t.text + '” → Scribe heard: “' + t.heard + '”', 'left:120px;top:' + y + 'px;width:1700px;' + mono(36, C.ink)), at, { y: 6 })
    s.show(s.text('x' + i, 'sung in ' + t.sung_s + ' s · Scribe read back other words, so again', 'left:120px;top:' + (y + 60) + 'px;' + mono(30, C.burg)), at + 3.0, { y: 4 })
    s.surtitle('su' + i, t.heard.replace(/\.$/, ''), '', at + (ON - CF), at + (ON - CF) + 3.6)
    cue(src, CF, 5.4, at, { norm_lufs: -17, fin: 0.1, fout: 0.4 })
  })
  // third try: the live capture
  const vAt = 214.6, vFrom = 4.0, playV = N.encore.capture.play_at_s
  s.video('v', 'enc-memo2-4k', vFrom, vAt, 228 - vAt, 'z-index:20;transform-origin:0 0')
  s.tl('tl.fromTo("' + s.q('v') + '",{opacity:0},{opacity:1,duration:0.2},' + r3(vAt - 200) + ');')
  const zoom = (at, sc, cx, cy, d = 0.8) => s.tl('tl.to("' + s.q('v') + '",{scale:' + sc + ',x:' + (960 - cx * sc).toFixed(0) + ',y:' + (540 - cy * sc).toFixed(0) + ',duration:' + d + ',ease:"power2.inOut"},' + r3(at - 200) + ');')
  zoom(vAt + 0.2, 1.6, 900, 330, 1.2)
  zoom(vAt + (playV - vFrom) + 0.5, 1.9, 900, 575, 0.8)
  zoom(vAt + (playV - vFrom) + 3.0, 1.25, 960, 760, 1.0)
  s.add('<div id="s13-tag" class="k" style="left:60px;top:40px;padding:10px 18px;background:' + C.maroon + ';z-index:30;' + mono(30, C.gold) + '">' + esc(tries[2].utc + ' · third try, live in the game') + '</div>')
  onScreen.push(tries[2].utc + ' · third try, live in the game')
  s.show('#s13-tag', vAt + 0.3, { y: 0 })
  cue('enc_win', 33.0, 9.0, vAt + (playV - vFrom), { norm_lufs: -16, fin: 0.05, fout: 1.2 })
}
// ---------- 14. team (228-233) ----------
{
  const s = new Scene('s14', 5, C.maroon)
  s.show(s.text('n', N.team.name, 'left:120px;top:250px;' + big(140, C.cream)), 228.1)
  s.show(s.text('p', N.team.place, 'left:124px;top:420px;' + mono(40, C.gold)), 228.4, { y: 8 })
  s.show(s.text('w', N.team.line2 + ' · ' + N.team.line3, 'left:124px;top:490px;' + mono(40, C.gold)), 228.6, { y: 8 })
  s.show(s.text('b', 'Built by ' + N.team.name + ' with AI agents (Claude).', 'left:120px;top:640px;width:1680px;' + big(76, C.cream, 'font-style:italic;')), 229.0)
  cue('sfx_applause', 0, 5.0, 228.0, { gain_db: -10, fin: 0.5, fout: 2.0 })
}
// ---------- 15. end (233-240) ----------
{
  const s = new Scene('s15', 7, '#000')
  s.video('v', 'open-a1', 14.0, 233, 7)
  s.add('<div style="position:absolute;inset:0;background:rgba(242,234,219,.9)"></div>')
  s.show(s.text('t', 'The Prompter', 'left:0;width:1920px;top:220px;text-align:center;' + big(170)), 233.05, { y: 30 })
  s.show(s.text('p', 'Whisper the line one beat early.', 'left:0;width:1920px;top:430px;text-align:center;' + big(80, C.burg, 'font-style:italic;')), 233.5)
  s.show(s.text('u', 'Play: hk-season-2.fly.dev', 'left:0;width:1920px;top:640px;text-align:center;' + mono(48, C.ink)), 234.0, { y: 6 })
  s.show(s.text('m', 'How it was made: hk-season-2-bts.fly.dev', 'left:0;width:1920px;top:720px;text-align:center;' + mono(40, C.muted)), 234.3, { y: 6 })
  cue('act1', 39.0, 12.0, 228.0, { norm_lufs: -19, fin: 1.0, fout: 2.5 })
}
const TOTAL = r3(T)

// ---------- write the project ----------
fs.mkdirSync(path.join(OUT, 'compositions'), { recursive: true })
for (const s of scenes) fs.writeFileSync(path.join(OUT, 'compositions', s.id + '.html'), s.html())
const hosts = scenes.map(s => '      <div id="' + s.id + '" data-composition-id="' + s.id + '" data-composition-src="compositions/' + s.id + '.html" data-start="' + s.start + '" data-duration="' + s.dur + '" data-track-index="1" data-track-kind="graphics" data-width="1920" data-height="1080"></div>')
fs.writeFileSync(path.join(OUT, 'index.html'), '<!doctype html>\n<html>\n  <head>\n    <meta charset="utf-8">\n    <title>Fifteen Lives</title>\n    <script src="https://cdn.jsdelivr.net/npm/gsap@3.14.2/dist/gsap.min.js"></script>\n    <style>html,body{margin:0;background:#000}#main{position:relative;width:1920px;height:1080px;overflow:hidden}</style>\n  </head>\n  <body>\n    <div id="main" data-composition-id="main" data-width="1920" data-height="1080" data-duration="' + TOTAL + '">\n' + hosts.join('\n') + '\n      <audio id="mix" class="clip" data-start="0" data-duration="' + TOTAL + '" data-track-index="20" data-volume="1" src="assets/a/mix.wav"></audio>\n    </div>\n    <script>\n      window.__timelines = window.__timelines || {};\n      window.__timelines["main"] = gsap.timeline({ paused: true });\n    </script>\n  </body>\n</html>\n')
// audio cue list for tools/mix.py
const sources = { ...SRC.audio }
for (const c of cues) if (c.take) { sources[c.src] = SRC.game + '/web/audio/act' + c.take.act + '/' + takeFile(c.take); c.from = 0 }
function takeFile(t) { const d = J(SRC.game + '/web/data/act' + t.act + '.json'); const L = d.lines[t.line]; const k = L.takes.findIndex(x => x && x.it === t.it); return L.takes[k].file }
// a take clip starts at start_ms of the act; begin just before the sung onset
for (const c of cues) if (c.take) { const d = J(SRC.game + '/web/data/act' + c.take.act + '.json'); const L = d.lines[c.take.line]; const tk = L.takes.find(x => x && x.it === c.take.it); c.from = r3(Math.max(0, (L.onset_ms - tk.start_ms) / 1000 - 0.08)); delete c.take }
fs.writeFileSync(path.join(OUT, 'cues.json'), JSON.stringify({ total: TOTAL, sources, cues }, null, 1))
fs.writeFileSync(path.join(OUT, 'onscreen.json'), JSON.stringify(onScreen, null, 1))
console.log(JSON.stringify({ total: TOTAL, scenes: scenes.map(s => s.id + '@' + s.start + '+' + s.dur), cues: cues.length, peak_pct: +(113.5 / TOTAL * 100).toFixed(1) }))
