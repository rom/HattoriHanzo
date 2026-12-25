// The computer plays every chapter N times on five settings. A table of wins,
// mean time and health left. node tools/balance.mjs [N]
import { Fight } from '../web/js/core/fight.js'; import { LEVELS, heroStats } from '../web/js/core/levels.js'; import { Pilot } from '../web/js/core/pilot.js';
const N = +process.argv[2] || 5, cols = [['supereasy', .1], ['easy', .35], ['normal', .6], ['hard', .85], ['superhard', .92], ['insane', .97]];
console.log('chapter'.padEnd(40), cols.map(([d, s]) => `${d} ${s}`.padEnd(16)).join('| '));
for (const l of LEVELS) { if (l.mode === 'mind') continue; const out = []; for (const [d, skill] of cols) { let w = 0, T = 0, hp = 0; for (let s = 1; s <= N; s++) { const f = new Fight(l, heroStats(l.n - 1, 0), d, s * 77), p = new Pilot(f, { skill, seed: s }); let i = 0; while (!f.over && i++ < 24000) { f.step(p.input()); f.events.length = 0; } w += f.over?.won ? 1 : 0; T += f.time; hp += f.report().health; } out.push(`${w}/${N} ${(T / N).toFixed(0)}s hp${(hp / N).toFixed(0)}`.padEnd(16)); } console.log(String(l.n).padStart(2), l.mode.padEnd(8), l.title.padEnd(28), out.join('| ')); }
