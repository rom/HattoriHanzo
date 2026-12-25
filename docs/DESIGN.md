# Hattori Hanzo: design

What the game is, why it plays as it does, and how its pictures and sounds are
made. How the parts fit together is in [ARCHITECTURE.md](ARCHITECTURE.md).

## 1. The game

Forty chapters, told as one story: the last man the shogun trusts walks from a
bamboo sword in the dojo of Iga to the eight-headed serpent Yamata no Orochi.
A chapter takes from half a minute to four minutes, so it fits both a phone on
a bus and an evening by the TV.

| Asked for | Where |
|---|---|
| One-on-one duels | 4 First Blood, 14 Tengu, 34 The Black General |
| Duels in a castle | 8 Duel in the Castle, 24 The White Champion |
| Battles in the fields | 9 Rice Fields, 19 The Siege, 28 Battle in the Snow, 38 The Great Plain |
| Ninjas | 6 Shadows in the Bamboo, 16 Rooftop Shadows, 29 Night of a Hundred Knives |
| Dragons | 18 Lake, 20 Storm (boss), 35 Fire |
| Monsters | 7 Kappa, 10 Red Oni (boss), 14 and 32 Tengu, 23 Earth Spider, 27 Two Demons, 30 Gashadokuro (boss), 40 Orochi (megaboss) |
| Ronin on country roads | 3 The Country Road, 12 Bandits at the Pass, 37 The Last Road |
| Protecting the shogun | 13 Guard the Shogun, 33 The Shogun's Escape |
| Protecting the emperor | 21 The Emperor's Road, 26 The Palace Burns, 39 The Emperor's Shield |
| Training with bamboo swords | 1 The Way of Bamboo, 11 Blades of the School, 31 Teaching the Ronin |
| Training ronin hand to hand | 2 Empty Hands, 17 The Iron Fist |
| Mind games between samurai | 5 Five Rings, 15 Minds in the Snow, 25 Rings of Water, 36 The Mind of the Shogun |

### The sword

Everything rests on one question: *do you dare to wait?*

- **Quick cuts** chain into a combo of four. The last is the strongest.
- **A heavy cut** is slow and breaks a guard; at a run it becomes a thrust.
- **Guard** costs balance (poise). When balance runs out, the guard breaks.
- **A parry** is a guard raised just before the blow. It costs nothing and
  takes balance from the enemy. An enemy without balance takes over twice the
  damage.
- **A dodge** through a blow at the last moment slows time.
- **危** marks an attack that no guard stops. Red shapes on the ground show
  where a monster will strike.
- Hits, parries and late dodges fill the **spirit**, which pays for one secret
  technique.

Enemies take turns: only a few hold a "token" that lets them attack, and the
difficulty sets how many.

### The five rings

A game of the mind has no strength in it. Both choose earth, water, fire, wind
or void in secret. Every ring beats two and loses to two. What makes it a game
is that opponents have habits (Jinsai goes in order, Tomoe copies, the shogun
remembers) and that their bodies show, truthfully or not, what they intend.

### Growing

The first victory in a chapter gives experience and, for good, 5 health, 3
stamina and 4.5 % of the starting strength. Playing it again gives a fifth of
the experience. Points come from the chapter, the health left, speed, combo,
parries and how well the lord is, times the difficulty. The top 10 adds the
best result of every chapter, one row per player and difficulty.

### Difficulty

| | Enemy health | Damage | Speed | Parry window | Points |
|---|---|---|---|---|---|
| Super easy | 55 % | 28 % | 78 % | 0.30 s | × 0.5 |
| Easy | 75 % | 45 % | 88 % | 0.24 s | × 0.75 |
| Normal | 100 % | 66 % | 100 % | 0.19 s | × 1 |
| Hard | 120 % | 78 % | 108 % | 0.16 s | × 1.5 |
| Super hard | 135 % | 92 % | 116 % | 0.13 s | × 2.1 |
| Insane | 155 % | 104 % | 125 % | 0.10 s | × 3 |

`make balance` lets a computer player fight every chapter on all six. It was
used to tune the numbers: on Normal and Hard the computer wins nearly every fight,
on Super hard some, on Insane few of the late ones.

## 2. Characters

The characters are the heart of the pictures, and they are made in two steps.

**Baked in advance** (`tools/bake`, Python). A human body from the MakeHuman
project is shaped into each person: age, build, bones of the face. Around it
come the clothes and the armour, built the way the real thing is: rows of
lacquered plates laced with silk (`do`, `sode`, `kusazuri`), mail sleeves,
greaves, helmets with ribs, neck guard and crest, war masks, pleated hakama.
Every part is bound to one shared skeleton and stored in two levels of detail.
Skin, cloth, lacing and lacquer get their own colour, normal and roughness
maps. Dragons, the giant skeleton, oni, kappa, tengu and spider are modelled
by the same tools.

**Animated in the browser** (`web/js/gfx/fighter.js`). There are no recorded
clips. A move is a path of the *sword* (`core/moves.js`); the body follows:

- both hands are placed on the grip and the arms solved backwards from them;
- feet stay planted and step when the body has moved past them, so nobody
  slides;
- hips, spine and shoulders share the turn of the cut; the head keeps its eyes
  on the opponent;
- blows push the upper body like a spring; falls depend on where the blow came
  from;
- faces blink, breathe, shout and show pain; crests, sleeves, capes and hair
  swing.

Because the fight and the picture use the same paths, what you see is what
hits.

## 3. Places, light and films

Twenty-two places (dojo, castle hall, shore, road, bamboo grove, rooftops, graves,
volcano ...) are built from parts by `gfx/stage.js`, under seven kinds of sky.
Light comes from the sky picture, a sun with shadows, and lanterns; a final
pass adds glow, tone and colour. Rain, snow, petals, embers and mist belong to
the place.

Films use the same characters and places with a camera on rails: a prologue,
an opening for each chapter, an interlude after every boss and an epilogue.
They can be skipped, or turned off in the settings.

## 4. Sound

All music and all effects are synthesised in the browser: koto, shamisen,
flute, taiko, bells, brass and choir. Every kind of chapter has its mood and
scale, every chapter its own seed, so all forty have their own piece. The music
grows with the danger.

## 5. Accessible by choice

Six difficulties and a separate help for beginners; all keys can be changed;
blood can be red, ink, petals or off; a high contrast theme, larger text, no
camera shake; touch buttons that can be scaled and swapped; the menus work with
keyboard, gamepad, mouse and touch.
