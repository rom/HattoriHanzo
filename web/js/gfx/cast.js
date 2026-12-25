// Who wears what: recipes that put baked heads, clothes and armour together
// with a palette. Used by the game, the films and the viewer.
const STEEL = { gold: '#d9a441', steel: '#b9bec6', horn: '#e6d9bd', cord: '#241a14', straw: '#c8a45e', skin2: '#7a3b20', glow: '#ff5a1e' };
const P = (o) => ({ ...STEEL, hair: '#14100e', skin: '#c08c66', crest: '#e0b050', ...o });

export const PALETTES = {
  hanzo: P({ lacquer: '#0b0b10', lace: '#8e1220', lace2: '#c98a1e', cloth: '#14141c', cloth2: '#3a0f16', pattern: '#b8892c' }),
  red: P({ lacquer: '#4a0a0c', lace: '#b01818', lace2: '#e8e0d0', cloth: '#251010', cloth2: '#5e1a14', pattern: '#c89a3c' }),
  blue: P({ lacquer: '#0c1220', lace: '#1e3f8c', lace2: '#d8dce4', cloth: '#101a30', cloth2: '#22386a', pattern: '#a9b6cc', gold: '#cfc9b4' }),
  green: P({ lacquer: '#0e1512', lace: '#1f6a45', lace2: '#d9c27a', cloth: '#12241b', cloth2: '#2e4a34', pattern: '#c4a657' }),
  white: P({ lacquer: '#2b2c30', lace: '#d9d4c6', lace2: '#a11d2a', cloth: '#c8c3b6', cloth2: '#6d6a66', pattern: '#8e8878', gold: '#c7b27a' }),
  purple: P({ lacquer: '#140c1c', lace: '#5a2a86', lace2: '#d3a63a', cloth: '#1e1230', cloth2: '#3c1f58', pattern: '#c89a3c' }),
  gold: P({ lacquer: '#7a5312', lace: '#1d2a58', lace2: '#b3202a', cloth: '#20233c', cloth2: '#6c1520', pattern: '#dcb24c', gold: '#f0c050' }),
  black: P({ lacquer: '#08080a', lace: '#26262c', lace2: '#7d1018', cloth: '#0d0d10', cloth2: '#1c1c22', pattern: '#5a5a66', gold: '#8e8a80', crest: '#c02020' }),
  orange: P({ lacquer: '#1a100a', lace: '#c4581a', lace2: '#1f1a18', cloth: '#2a1a10', cloth2: '#6a3414', pattern: '#d8a24a' }),
  ronin: P({ cloth: '#4a4a42', cloth2: '#23262e', pattern: '#6d6a5c', lacquer: '#16110e' }),
  ronin2: P({ cloth: '#5d2f22', cloth2: '#2b241f', pattern: '#8c6a44', lacquer: '#120e0c' }),
  ronin3: P({ cloth: '#2c4252', cloth2: '#4c4438', pattern: '#7c8a90', lacquer: '#141210' }),
  ninja: P({ cloth: '#12141c', cloth2: '#20232e', pattern: '#2c3040', lacquer: '#0a0a0c', lace: '#12141c', straw: '#1a1a20', steel: '#6d727c' }),
  ninjaRed: P({ cloth: '#2a0b10', cloth2: '#14080a', pattern: '#5a1a20', lacquer: '#0a0607', lace: '#3a0d12', straw: '#1a1214', steel: '#6d727c' }),
  dojo: P({ cloth: '#e6e0d0', cloth2: '#1c2338', pattern: '#c0b8a4', lacquer: '#111114' }),
  dojo2: P({ cloth: '#2b3350', cloth2: '#171a28', pattern: '#55608a', lacquer: '#0f0f12' }),
  sensei: P({ cloth: '#d8d2c2', cloth2: '#5a5248', pattern: '#a99f8a', hair: '#d9d5cc', lacquer: '#231a14' }),
  shogun: P({ lacquer: '#120f14', lace: '#3b1a5c', lace2: '#e0b040', cloth: '#251238', cloth2: '#8a1f2a', pattern: '#e0b553', gold: '#f0c050', hair: '#2a2420' }),
  emperor: P({ cloth: '#d8a21c', cloth2: '#8c1c1c', pattern: '#f3dc8c', lacquer: '#0c0a0c', lace: '#e9e2d2', gold: '#f5cf60' }),
  tengu: P({ cloth: '#d9cfb8', cloth2: '#7a4a1c', pattern: '#a98c58', hair: '#e8e4da', skin: '#a02318', skin2: '#1b1a20', horn: '#1a1416', lacquer: '#141014' }),
};
const armour = ['under', 'kobakama', 'do', 'sode', 'kote', 'haidate', 'suneate', 'tabi', 'hands'];
const light = ['under', 'kobakama', 'do_ashigaru', 'kote_light', 'suneate', 'tabi', 'hands'];
const R = (head, items, palette, o = {}) => ({ head, items, palette, skin: `skin_${head}`, weapon: 'katana', saya: true, ...o });

export const CAST = {
  hanzo: R('hanzo', [...armour, 'kabuto', 'crest_crescent'], 'hanzo', { hair: false }),
  hanzo_bare: R('hanzo', armour, 'hanzo'),
  hanzo_kimono: R('hanzo', ['kimono', 'hakama', 'tabi', 'hands'], 'hanzo'),
  hanzo_dojo: R('hanzo', ['gi', 'hakama', 'arms'], 'dojo', { feet: true, saya: false }),
  samurai: R('hanzo', [...armour, 'kabuto_suji', 'crest_kuwagata', 'menpo'], 'red', { hair: false }),
  samurai2: R('hanzo', [...armour, 'kabuto', 'crest_horns', 'menpo'], 'blue', { hair: false }),
  samurai3: R('hanzo', [...armour, 'kabuto_suji', 'crest_sun', 'menpo'], 'green', { hair: false }),
  general: R('hanzo', [...armour, 'kabuto', 'crest_antlers', 'menpo', 'cape'], 'black', { hair: false, scale: 1.08 }),
  champion: R('hanzo', [...armour, 'kabuto', 'crest_horns', 'menpo', 'cape'], 'white', { hair: false, scale: 1.04 }),
  ashigaru: R('bandit', [...light, 'jingasa'], 'red', { hair: false, weapon: 'yari', saya: false }),
  bannerman: R('bandit', [...light, 'jingasa', 'banner'], 'red', { hair: false }),
  ronin: R('ronin', ['kimono_tied', 'hakama', 'tabi', 'arms'], 'ronin'),
  ronin_hat: R('ronin', ['kimono_tied', 'hakama', 'tabi', 'arms', 'straw_hat', 'cloak'], 'ronin2', { hair: false }),
  bandit: R('bandit', ['kimono_tied', 'monpe', 'leggings', 'tabi', 'arms', 'headband', 'beads'], 'ronin3', { weapon: 'nodachi', saya: false }),
  ninja: R('hanzo', ['ninja_top', 'monpe', 'tabi', 'hands', 'ninja_hood'], 'ninja', { hair: false, weapon: 'ninjato', saya: 'back' }),
  ninja_red: R('hanzo', ['ninja_top', 'monpe', 'tabi', 'hands', 'ninja_hood', 'kote_light'], 'ninjaRed', { hair: false, weapon: 'ninjato', saya: 'back' }),
  sensei: R('sensei', ['kimono', 'hakama', 'tabi', 'hands'], 'sensei', { weapon: 'shinai', saya: false }),
  student: R('ronin', ['gi', 'hakama', 'arms', 'headband'], 'dojo2', { feet: true, weapon: 'shinai', saya: false }),
  student2: R('bandit', ['gi', 'hakama', 'arms', 'headband'], 'dojo', { feet: true, weapon: 'shinai', saya: false }),
  tomoe: R('tomoe', [...armour, 'headband'], 'purple', { weapon: 'naginata', saya: false }),
  tomoe_dojo: R('tomoe', ['gi', 'hakama', 'arms', 'headband'], 'dojo2', { feet: true, weapon: 'shinai', saya: false }),
  shogun: R('shogun', ['under', 'kobakama', 'do_shogun', 'sode', 'kote', 'haidate', 'suneate', 'tabi', 'hands', 'cape', 'eboshi'], 'shogun', { weapon: 'fan', hair: false }),
  emperor: R('emperor', ['robe_train', 'kimono_wide', 'hands', 'court_hat'], 'emperor', { weapon: 'none', saya: false, hair: false }),
  tengu: R('tengu', ['kimono', 'hakama', 'wings', 'tabi', 'beads'], 'tengu', { creature: 'tengu', weapon: 'staff', saya: false, scale: 1.12 }),
  oni: { creature: 'oni', palette: P({ skin: '#a32018', skin2: '#c98a2a', lacquer: '#15100e', cord: '#4a2a18', horn: '#d8c49a', hair: '#1a1012' }), skin: 'skin_oni', eye: 'eye_oni', weapon: 'kanabo', scale: 1 },
  oni_blue: { creature: 'oni', palette: P({ skin: '#2a4c80', skin2: '#c9b48a', lacquer: '#15100e', cord: '#3a2a20', horn: '#d8c49a', hair: '#d8d4c8' }), skin: 'skin_oni', skinTint: '#6f8fd0', eye: 'eye_oni', weapon: 'kanabo', scale: 1 },
  kappa: { creature: 'kappa', palette: P({ skin: '#4a6a30', skin2: '#8a9a50', lacquer: '#2a3018', horn: '#d0a83c', hair: '#20180f', cloth: '#5a4a2a' }), skin: 'skin_kappa', eye: 'eye_oni', weapon: 'none', scale: 1 },
  skeleton: { creature: 'gashadokuro', palette: P({ skin: '#d8cba8', horn: '#d8cba8', skin2: '#6a5a3c', glow: '#40d0ff', hair: '#1b1814', cloth: '#2a2622' }), weapon: 'none', scale: 1 },
  spider: { creature: 'spider', palette: P({ skin2: '#8a4a1c', lacquer: '#120d0c', horn: '#c8b48a', hair: '#1a100c', glow: '#ff3a10' }), weapon: 'none', scale: 1 },
  dragon: { creature: 'dragon', palette: P({ skin: '#1f5a4c', skin2: '#c9a040', horn: '#d9c79a', hair: '#8a2a1a', lace: '#8c2430' }), eye: 'eye_dragon', weapon: 'none', scale: 1 },
  dragon_fire: { creature: 'dragon', palette: P({ skin: '#8a1c12', skin2: '#e0a030', horn: '#efe0b8', hair: '#e8862a', lace: '#6c1018' }), eye: 'eye_dragon', weapon: 'none', scale: 1 },
  dragon_storm: { creature: 'dragon', palette: P({ skin: '#1c3a6a', skin2: '#b8c8dc', horn: '#dfe6ee', hair: '#dfe8f4', lace: '#803040' }), eye: 'eye_dragon', weapon: 'none', scale: 1 },
  orochi: { creature: 'orochi', palette: P({ skin: '#26352a', skin2: '#9a8a3a', horn: '#cbb98a', hair: '#5a1420', lace: '#8c1830' }), eye: 'eye_dragon', weapon: 'none', scale: 1 },
};
