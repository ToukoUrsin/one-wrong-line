#!/usr/bin/env node
// check.mjs: fails (exit 1) when a number shown in the film is not in numbers.json or in a real excerpt (film/data).
//   node film/check.mjs PROJECT_DIR
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.resolve(HERE, '..')
const P = path.resolve(process.argv[2] || 'project')
const shown = JSON.parse(fs.readFileSync(path.join(P, 'onscreen.json'), 'utf8'))
const N = JSON.parse(fs.readFileSync(path.join(ROOT, 'numbers.json'), 'utf8'))
const vals = []
const walk = (o, k) => { if (o && typeof o === 'object') { for (const [kk, v] of Object.entries(o)) if (kk !== 'src' && kk !== '_about') walk(v, kk) } else vals.push(String(o)) }
walk(N)
const data = fs.readdirSync(path.join(HERE, 'data')).filter(f => f.endsWith('.json')).map(f => fs.readFileSync(path.join(HERE, 'data', f), 'utf8')).join('\n')
const ideas = JSON.parse(fs.readFileSync(path.join(HERE, 'data', 'ideas.json'), 'utf8'))
const strip = (s) => String(s).replace(/<[^>]+>/g, ' ').replace(/&[a-z]+;/g, ' ')
// structural numbers allowed without a source: life numbers (1..lives) and version tags
const lives = N.resets.lives
const bad = []
for (const raw of shown) {
  const s = strip(raw)
  if (data.includes(JSON.stringify(s).slice(1, -1))) continue          // verbatim excerpt of a real file
  const parts = s.split(/\s{2,}/); if (parts.length > 2 && parts.every(p => data.includes(JSON.stringify(p)) || (/^\d+$/.test(p) && new RegExp(':\\s*' + p + '[,}\\s]').test(data)))) continue   // a row of a real file, fields shown verbatim
  const im = s.match(/^(\d+)\. (.+)$/); if (im && ideas.some(i => i.n === +im[1] && i.title === im[2])) continue   // a row of the 150-idea list
  for (const m of s.matchAll(/\d[\d,.:]*\d|\d/g)) {
    const tok = m[0]
    const ctx = s.slice(Math.max(0, m.index - 6), m.index)
    if (/(life|lives) ?$|(to|–) ?$/i.test(ctx) && +tok <= lives) continue
    if (/v$/.test(ctx) || /^\d+\.\d+\.\d+$/.test(tok)) continue
    if (/[A-Za-z_]$/.test(ctx)) continue          // part of an identifier such as w05_t2_k1 (shown verbatim from film/data)
    if (vals.some(v => v.includes(tok))) continue
    bad.push(tok + '  in: ' + s.slice(0, 90))
  }
}
if (bad.length) { console.error('numbers not in numbers.json:\n  ' + [...new Set(bad)].join('\n  ')); process.exit(1) }
console.log('check: every number on screen is in numbers.json or a real excerpt (' + shown.length + ' text items)')
