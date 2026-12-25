// The mind game of the five rings. Both swordsmen choose in secret; each ring
// beats two others and loses to two. Opponents have habits, and their body
// tells a little of what they are about to do, if you look.
import { rng } from './rng.js';
export const RINGS = ['earth', 'water', 'fire', 'wind', 'void'];
export const RING_INFO = {
  earth: { kanji: '地', name: 'Earth', act: 'Hold your ground', beats: ['fire', 'wind'], stance: 'gedan', move: 'dou' },
  water: { kanji: '水', name: 'Water', act: 'Flow around the cut', beats: ['earth', 'fire'], stance: 'waki', move: 'gyaku' },
  fire: { kanji: '火', name: 'Fire', act: 'Attack at once', beats: ['wind', 'void'], stance: 'jodan', move: 'men' },
  wind: { kanji: '風', name: 'Wind', act: 'Strike from the side', beats: ['void', 'water'], stance: 'hasso', move: 'kesa' },
  void: { kanji: '空', name: 'Void', act: 'Do nothing, and see', beats: ['water', 'earth'], stance: 'chudan', move: 'tsuki' },
};
/** 1 when a beats b, -1 when it loses, 0 when they are the same. */
export const judge = (a, b) => (a === b ? 0 : RING_INFO[a].beats.includes(b) ? 1 : -1);
export const counters = (r) => RINGS.filter((x) => judge(x, r) === 1);

export class MindGame {
  constructor({ style = 'cycle', points = 5, seed = 1, react = 1 }) { Object.assign(this, { style, points, react, r: rng(seed), me: 0, foe: 0, round: 0, log: [], streak: 0 }); this.order = [...RINGS].sort(() => this.r() - 0.5); this.k = this.r.int(0, 4); this.next(); }
  get over() { return this.me >= this.points || this.foe >= this.points; }
  get won() { return this.me >= this.points; }
  /** The habit behind the choice; how often it is followed falls with difficulty. */
  habit() {
    const last = this.log.at(-1), r = this.r;
    switch (this.style) {
      case 'cycle': return this.order[(this.k + this.round) % 5];
      case 'mirror': return last ? last.me : this.order[0]; // copies what you did
      case 'avenger': return last ? (last.result > 0 ? r.pick(counters(last.me)) : last.foe) : this.order[0]; // answers your last winner, keeps his own
      default: { // deep: counts what you like most and answers it
        const n = {}; for (const l of this.log.slice(-6)) n[l.me] = (n[l.me] || 0) + 1; const fav = Object.entries(n).sort((a, b) => b[1] - a[1])[0]; return fav ? r.pick(counters(fav[0])) : r.pick(RINGS);
      }
    }
  }
  next() {
    const keep = Math.max(0.45, 0.92 - 0.14 * this.react); this.choice = this.r.chance(keep) ? this.habit() : this.r.pick(RINGS);
    // the tell: his stance leans to the truth, less surely the harder it gets
    const truth = Math.max(0.42, 0.86 - 0.12 * this.react); this.tell = this.r.chance(truth) ? this.choice : this.r.pick(RINGS);
  }
  play(ring) {
    const foe = this.choice, result = judge(ring, foe); this.round++;
    if (result > 0) { this.me++; this.streak++; } else if (result < 0) { this.foe++; this.streak = 0; }
    const e = { me: ring, foe, result, round: this.round, streak: this.streak }; this.log.push(e); if (!this.over) this.next(); return e;
  }
}
