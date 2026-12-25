// Plays the hero: for the demo mode and for the balance tests. skill 0..1.
import { rng, wrap, clamp } from './rng.js';
const D = Math.hypot;
export class Pilot {
  constructor(fight, { skill = 0.7, seed = 5 } = {}) { this.f = fight; this.skill = skill; this.r = rng(seed); this.seen = new Map(); this.wait = 0; }
  input() {
    const f = this.f, p = f.player, i = { mx: 0, mz: 0 }; if (!p.alive || f.over) return i; this.wait -= 1 / 60;
    const know = (k, chance) => { if (!this.seen.has(k)) this.seen.set(k, this.r() < chance); return this.seen.get(k); };
    // ground marks: leave them, roll when late
    for (const m of f.marks) {
      const owner = f.all.find((e) => e.id === m.by); if (owner?.team === 0) continue; const dx = p.x - m.x, dz = p.z - m.z, d = D(dx, dz), left = m.dur - m.t; let inside, ex, ez;
      if (m.shape === 'circle') { inside = d < m.r + .5; ex = dx / (d || 1); ez = dz / (d || 1); } else { const a = wrap(Math.atan2(dx, dz) - m.a), s = Math.sign(a || 1); inside = m.shape === 'lane' ? Math.abs(Math.sin(a) * d) < m.r + .6 && Math.cos(a) > 0 : d < m.r + .6 && Math.abs(a) < m.arc + .25; ex = Math.cos(m.a) * s; ez = -Math.sin(m.a) * s; if (m.shape === 'cone' && d > m.r * .7) { ex = dx / d; ez = dz / d; } }
      if (inside && know('m' + m.id, .35 + .65 * this.skill)) { i.mx = ex; i.mz = ez; if (left < .30) i.dodge = true; return i; }
    }
    for (const e of f.all) if (e.breathing && e.team === 1) { const a = wrap(Math.atan2(p.x - e.hx, p.z - e.hz) - e.face); if (Math.abs(a) < .8) { const s = Math.sign(a || 1); i.mx = Math.cos(e.face) * s; i.mz = -Math.sin(e.face) * s; if (Math.abs(a) < .5) i.dodge = true; return i; } }
    // blades on their way
    let guard = false;
    for (const e of f.all) {
      if (e.team === 0 || !e.alive || e.state !== 'attack' || e.move.proj === 'wind' && e.ph > 1.2) continue; const m = e.move, big = e.def.scale > 1.2 ? e.def.scale * .78 : 1, d = D(p.x - e.x, p.z - e.z); if (m.proj ? d > 12 : d > m.reach * big + m.adv + .6) continue; if (Math.abs(wrap(Math.atan2(p.x - e.x, p.z - e.z) - e.face)) > m.arc + .7) continue; const left = (1 - e.ph) * m.w / (e.rate || 1); if (e.ph > 1.9) continue;
      if (m.unb || m.proj === 'wind') { if (left < .16 && left > -.12 && know(`${e.id}:${e.t < .1 ? f.time.toFixed(1) : ''}u${m.id}${Math.round(f.time - e.t)}`, .3 + .65 * this.skill)) { const a = e.face, s = this.r.sign(); i.mx = Math.cos(a) * s; i.mz = -Math.sin(a) * s; i.dodge = true; return i; } } else if (left < .42 && know(`${e.id}g${Math.round((f.time - e.t) * 4)}`, .25 + .7 * this.skill)) { const late = know(`${e.id}p${Math.round((f.time - e.t) * 4)}`, .6 * this.skill); if (!late || left < f.diff.parry * .8) guard = true; }
    }
    for (const s of f.shots) if (s.by.team === 1 && D(s.x - p.x, s.z - p.z) < 2.4 && know('s' + s.id, .3 + .6 * this.skill)) guard = true;
    if (guard && p.state === 'free') { i.guard = true; return i; }
    const t = f.target(p); if (!t) return i; const s = t.spot || t, dx = s.x - p.x, dz = s.z - p.z, d = D(dx, dz) || 1, gap = d - (t.spot ? t.spot.r : t.r); if (t.def.boss && !t.reach) { const c = D(p.x, p.z); if (c > f.R * .6) { i.mx = -p.x / c; i.mz = -p.z / c; } return i; }
    const reach = (p.w.idle === 'fists' ? 1.35 : 2.1), low = p.st < 22 && t.state !== 'broken'; const crowd = f.all.filter((e) => e.team === 1 && e.alive && D(e.x - p.x, e.z - p.z) < 3).length;
    if (low) { i.mx = -dx / d + dz / d * .6; i.mz = -dz / d - dx / d * .6; return i; }
    if (gap > reach - .15) { i.mx = dx / d; i.mz = dz / d; if (p.w.idle !== 'fists' && gap < 3.4 && gap > 2.5 && this.r() < .02) i.heavy = true; return i; }
    if (f.level.mode === 'points' && t.inv > 0) return i;
    if (p.ki >= 100 && (t.hp > 40 || crowd > 1)) { i.special = true; return i; }
    if (this.wait <= 0 && t.state !== 'dodge') { const open = t.state === 'broken' || t.state === 'stun' || t.state === 'stuck' || (t.state === 'attack' && t.ph > 2); if (open || this.r() < .30 + .3 * this.skill) { if (t.state === 'broken' && this.r() < .4) i.heavy = true; else i.light = true; } this.wait = p.state === 'attack' ? .06 : open ? .05 : .30 - .15 * this.skill; } else if (!t.def.boss) { i.mx = dz / d * .5; i.mz = -dx / d * .5; }
    return i;
  }
}
