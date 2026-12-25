// Finds every text the game can show: t('…') and N_('…') in the source, and
// the tables of the core.
import fs from 'node:fs'; import path from 'node:path';
import { LEVELS, DIFFICULTIES, RANKS } from '../js/core/levels.js'; import { RING_INFO } from '../js/core/mind.js';
const js = path.resolve(import.meta.dirname, '../js'); export const files = fs.readdirSync(js).filter((f) => f.endsWith('.js')).map((f) => path.join(js, f));
export function texts() { const s = new Set(); for (const f of files) for (const m of fs.readFileSync(f, 'utf8').matchAll(/\b(?:t|N_)\('((?:[^'\\]|\\.)*)'/g)) s.add(m[1].replace(/\\(.)/g, '$1')); for (const l of LEVELS) s.add(l.title).add(l.story); for (const d of DIFFICULTIES) s.add(d.name); for (const r of RANKS) s.add(r); for (const r of Object.values(RING_INFO)) s.add(r.name).add(r.act); for (const m of fs.readFileSync(path.join(js, 'core/fight.js'), 'utf8').matchAll(/'([A-Z][a-z]+ [^'\\]*\.)'/g)) s.add(m[1]); s.add('Your opponent saw through you.'); return [...s].filter((x) => /\p{L}{2}/u.test(x)); }
if (process.argv[2] === 'list') for (const x of texts()) console.log(JSON.stringify(x));
