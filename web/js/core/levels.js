// The forty chapters. text keys are English and translated by the language file.
// mode: duel | waves | battle | protect | escort | mind | points | boss
// foes: [kind, count] per wave. hp/pow scale on top of the level's own growth.
const L = (title, place, mode, story, o) => ({ title, place, mode, story, ...o });
export const LEVELS = [
  L('The Way of Bamboo', 'dojo', 'points', 'Every blade begins as bamboo. Old master Jinsai looks on while a student tests your basics in the dojo of Iga.', { weapon: 'shinai', foes: [['student', 1]], points: 3, music: 'dojo', tutorial: 1, sky: 'day' }),
  L('Empty Hands', 'yard', 'duel', 'A sword can be lost. A ronin who seeks a new lord must first learn to fight without one: teach him.', { weapon: 'fists', foes: [['roninFist', 1]], music: 'dojo', sky: 'day' }),
  L('The Country Road', 'road', 'waves', 'Masterless men wait where the road bends. They want your purse, your sword and your life.', { foes: [['ronin', 1], ['ronin', 2], ['ronin', 2]], music: 'road', sky: 'day' }),
  L('First Blood', 'shore', 'duel', 'A wandering swordsman has asked for a duel at sunset. It would be rude to be late.', { foes: [['ronin2', 1]], hp: 1.7, music: 'duel', sky: 'sunset' }),
  L('Five Rings', 'dojo', 'mind', 'Strength loses to a mind that sees ahead. Read your master, and be water when he is fire.', { foe: 'sensei', mind: 'cycle', points: 5, music: 'mind', sky: 'golden' }),
  L('Shadows in the Bamboo', 'bamboo', 'waves', 'The lanterns went out one by one. Something moves between the stems.', { foes: [['ninja', 2], ['ninja', 2], ['ninja', 3]], music: 'night', sky: 'night' }),
  L('The Kappa of Iga River', 'river', 'waves', 'Horses vanish at the ford. The farmers say that the river has hands.', { foes: [['kappa', 1], ['kappa', 2]], music: 'monster', sky: 'mist' }),
  L('Duel in the Castle', 'hall', 'duel', 'The captain of the guard doubts you before the whole court. Let steel answer him.', { foes: [['captain', 1]], music: 'duel', sky: 'golden' }),
  L('Battle of the Rice Fields', 'field', 'battle', 'Two armies meet where the rice should grow. Hold the line and break theirs.', { foes: [['ashigaru', 14], ['samurai', 5]], allies: [['allySpear', 7], ['ally', 4]], music: 'war', sky: 'day' }),
  L('The Red Oni', 'shrine', 'boss', 'He came down from the mountain with an iron club and the hunger of a hundred years.', { foes: [['oni', 1]], hp: 0.9, power: 0.75, music: 'boss', sky: 'sunset' }),
  L('Blades of the School', 'dojo', 'points', 'Two against one, says Tomoe, is only unfair to the two.', { weapon: 'shinai', foes: [['student2', 1], ['tomoeS', 1]], points: 6, together: 1, music: 'dojo', sky: 'golden' }),
  L('Bandits at the Pass', 'pass', 'waves', 'The mountain road is closed, says the big one with the long sword. The toll is everything.', { foes: [['bandit', 1], ['ronin', 2], ['bandit', 2], ['ronin2', 2]], music: 'road', sky: 'overcast' }),
  L('Guard the Shogun', 'court', 'protect', 'The shogun walks in his garden tonight, and there are too many shadows on the wall.', { vip: 'shogun', foes: [['ninja', 2], ['ninja', 3], ['ninja', 3]], music: 'night', sky: 'dusk' }),
  L('Tengu of Mount Kurama', 'shrine', 'duel', 'The red face laughs in the cedars. It has taught swordsmen before, and buried most of them.', { foes: [['tengu', 1]], music: 'monster', sky: 'mist' }),
  L('Minds in the Snow', 'snow', 'mind', 'Tomoe never strikes the same way twice. Or does she?', { foe: 'tomoe_dojo', mind: 'mirror', points: 5, music: 'mind', sky: 'overcast' }),
  L('Rooftop Shadows', 'roof', 'waves', 'They came over the roofs. So will you.', { foes: [['ninja', 2], ['ninjaRed', 1], ['ninja', 3], ['ninjaRed', 2]], music: 'night', sky: 'night' }),
  L('The Iron Fist', 'yard', 'waves', 'Three ronin want a place in your guard. Test them, one after the other, with your bare hands.', { weapon: 'fists', foes: [['roninFist', 1], ['roninFist2', 1], ['roninFist', 2]], music: 'dojo', sky: 'golden' }),
  L('Dragon of the Lake', 'river', 'duel', 'The fishermen woke it. It is not angry yet, only curious. That is bad enough.', { foes: [['dragon', 1]], hp: .8, music: 'monster', sky: 'mist' }),
  L('The Siege', 'gate', 'battle', 'They have ladders, fire and three men for each of ours. We have the gate, and you.', { foes: [['ashigaru', 18], ['samurai', 6], ['bandit', 3]], allies: [['allySpear', 6], ['ally', 5]], hp: 0.85, power: 0.8, music: 'war', sky: 'sunset' }),
  L('The Storm Dragon', 'cliff', 'boss', 'Thunder has a name, and tonight it has seen you.', { foes: [['dragonStorm', 1]], music: 'boss', sky: 'overcast', storm: 1 }),
  L("The Emperor's Road", 'road', 'escort', 'The emperor travels to Ise without his army. Walk beside him, and let nobody else come so near.', { vip: 'emperor', foes: [['ronin', 2], ['ninja', 2], ['ronin2', 2], ['bandit', 2]], music: 'road', sky: 'sunset' }),
  L('The Wall of Spears', 'field', 'waves', 'A spear is a long opinion. Get inside it.', { foes: [['spear', 3], ['spear', 3], ['tomoe', 1]], hp: 0.85, power: 0.8, music: 'war', sky: 'mist' }),
  L('The Earth Spider', 'cave', 'duel', 'Forty warriors walked into the cave. The threads are still warm.', { foes: [['spider', 1]], hp: 0.85, power: 0.75, music: 'monster', sky: 'night' }),
  L("The White Champion", 'hall', 'duel', 'He has fought sixty duels and remembers none of the names.', { foes: [['champion', 1]], music: 'duel', sky: 'night' }),
  L('Rings of Water', 'garden', 'mind', 'The master smiles at your open hand. He has waited all year to stop being gentle.', { foe: 'sensei', mind: 'avenger', points: 6, music: 'mind', sky: 'sunset' }),
  L('The Palace Burns', 'palace', 'protect', 'Smoke in the paper halls. Stand between the throne and all of them.', { vip: 'emperor', foes: [['ronin2', 2], ['ninja', 3], ['samurai', 2], ['ninjaRed', 2]], music: 'war', sky: 'night' }),
  L('Two Demons', 'volcano', 'duel', 'Red brother, blue brother. They argue about who gets to eat you.', { foes: [['oni', 1], ['oniBlue', 1]], together: 1, hp: 0.34, power: 0.6, music: 'monster', sky: 'dusk' }),
  L('Battle in the Snow', 'snowfield', 'battle', 'Red on white. Nobody will sing of this one, so be quick.', { foes: [['samurai', 9], ['ashigaru', 12], ['tomoe', 1], ['bandit', 3]], allies: [['allySpear', 6], ['ally', 6]], hp: 0.72, power: 0.7, music: 'war', sky: 'overcast' }),
  L('Night of a Hundred Knives', 'bamboo', 'waves', 'They sent the whole village of assassins. It was a small village.', { foes: [['ninja', 4], ['ninjaRed', 2], ['ninja', 5], ['ninjaRed', 4]], hp: 0.72, power: 0.68, music: 'night', sky: 'night' }),
  L('Gashadokuro', 'graves', 'boss', 'The dead of a lost battle were never buried. They have stood up together.', { foes: [['giant', 1]], hp: 0.62, power: 0.68, music: 'boss', sky: 'night' }),
  L('Teaching the Ronin', 'yard', 'points', 'Your new guard thinks it is ready. Take all three at once and correct them.', { weapon: 'shinai', foes: [['student', 1], ['student2', 1], ['tomoeS', 1]], points: 8, together: 1, music: 'dojo', sky: 'golden' }),
  L('Wings over the Pass', 'pass', 'waves', 'The old one from Kurama has brought his brother, and neither is laughing.', { foes: [['tengu', 1], ['tengu', 2]], hp: .7, music: 'monster', sky: 'mist' }),
  L("The Shogun's Escape", 'gate', 'escort', 'The castle has fallen. Take the shogun out through the night, and do not stop.', { vip: 'shogun', foes: [['samurai', 2], ['ninjaRed', 2], ['bandit', 2], ['samurai3', 3]], music: 'war', sky: 'night' }),
  L('The Black General', 'shore', 'duel', 'He burned the castle. He waits on the beach alone, because he has never needed help.', { foes: [['general', 1]], hp: 0.78, power: 0.64, music: 'duel', sky: 'sunset' }),
  L('Dragon of Fire', 'volcano', 'duel', 'The mountain opens one eye.', { foes: [['dragonFire', 1]], music: 'monster', sky: 'dusk' }),
  L('The Mind of the Shogun', 'hall', 'mind', 'The shogun sends the servants away and lays out five rings. Nobody has ever been allowed to win. Win.', { foe: 'shogun', mind: 'deep', points: 7, music: 'mind', sky: 'golden' }),
  L('The Last Road', 'road', 'waves', 'Every sword without a master has been bought with the same gold. They know your face.', { foes: [['ronin2', 3], ['bandit', 2], ['ninjaRed', 3], ['swordsman', 2]], hp: 0.62, power: 0.62, music: 'road', sky: 'dusk' }),
  L('The Great Plain', 'field', 'battle', 'A hundred thousand men, one morning, one country. Find their general.', { foes: [['samurai', 11], ['spear', 13], ['bandit', 4], ['general', 1]], allies: [['allySpear', 9], ['ally', 12]], hp: 0.8, power: 0.68, music: 'war', sky: 'sunset' }),
  L("The Emperor's Shield", 'palace', 'protect', 'Men, shadows and demons, all for one old man on a mat. You are the last door.', { vip: 'emperor', foes: [['samurai3', 3], ['ninjaRed', 4], ['oniBlue', 1], ['champion', 1]], hp: 0.8, power: 0.8, music: 'war', sky: 'night' }),
  L('Yamata no Orochi', 'abyss', 'boss', 'Eight heads, eight tails, and eight valleys long. The storm god needed a trick. You have only your sword.', { foes: [['orochi', 8]], hp: 0.85, power: 0.62, music: 'mega', sky: 'dusk', storm: 1, mega: 1 }),
].map((l, i) => ({ n: i + 1, boss: (i + 1) % 10 === 0, ...l }));

/** The six difficulties. ehp/edmg: foes; pace: their speed; react: skill; tokens: how many attack at once. */
export const DIFFICULTIES = [
  { id: 'supereasy', name: 'Super easy', ehp: 0.55, edmg: 0.28, pace: 0.78, react: 0.35, tokens: 1, parry: 0.30, score: 0.5, wait: 1.7 },
  { id: 'easy', name: 'Easy', ehp: 0.75, edmg: 0.45, pace: 0.88, react: 0.65, tokens: 1, parry: 0.24, score: 0.75, wait: 1.35 },
  { id: 'normal', name: 'Normal', ehp: 1, edmg: 0.66, pace: 1, react: 1, tokens: 2, parry: 0.19, score: 1, wait: 1 },
  { id: 'hard', name: 'Hard', ehp: 1.2, edmg: 0.78, pace: 1.08, react: 1.3, tokens: 2, parry: 0.16, score: 1.5, wait: 0.8 },
  { id: 'superhard', name: 'Super hard', ehp: 1.35, edmg: 0.92, pace: 1.16, react: 1.6, tokens: 2, parry: 0.13, score: 2.1, wait: 0.62 },
  { id: 'insane', name: 'Insane', ehp: 1.55, edmg: 1.04, pace: 1.25, react: 2, tokens: 3, parry: 0.10, score: 3, wait: 0.45 },
];
export const difficulty = (id) => DIFFICULTIES.find((d) => d.id === id) || DIFFICULTIES[2];

/** Growth. Every chapter won for the first time gives experience, stamina and strength. */
export const xpFor = (n) => 100 + 20 * n + (n % 10 === 0 ? 300 : 0) + (n === 40 ? 1000 : 0);
export const rankAt = (xp) => { let l = 1, need = 150; while (xp >= need) { xp -= need; l++; need = Math.round(need * 1.12 + 20); } return { level: l, into: xp, need }; };
export const RANKS = ['Novice', 'Student', 'Retainer', 'Swordsman', 'Samurai', 'Blade of Iga', 'Captain', 'Sword master', 'Demon slayer', 'Legend'];
/** won: number of different chapters won, xp: total experience. */
export function heroStats(won, xp = 0) {
  const r = rankAt(xp); return { won, xp, rank: r.level, title: RANKS[Math.min(RANKS.length - 1, Math.floor((r.level - 1) / 2))], hp: 120 + won * 5, stamina: 100 + won * 3, strength: 1 + won * 0.045 };
}
