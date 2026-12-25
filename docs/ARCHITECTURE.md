# Hattori Hanzo: architecture

```
 browser                                             server (one static Go binary)
 ┌──────────────────────────────────────────┐       ┌───────────────────────────────┐
 │ main.js    screens, films, demo, clock   │       │ cmd/hattorihanzo   start, TLS │
 │   │                                      │ JSON  │ internal/server    HTTP, API  │
 │   ├─ core/   the fight (no pictures)     │◄─────►│ internal/game      rules twin │
 │   ├─ gfx/    three.js: world, fighters   │       │ internal/store     JSON files │
 │   ├─ hud.js, ui.js, settings.js, help.js │       │ internal/config    settings   │
 │   └─ audio.js, music.js                  │       │ internal/sandbox   hardening  │
 └──────────────────────────────────────────┘       │ web/ (embedded)               │
                                                    └───────────────────────────────┘
```

## The client

Plain ES modules without a build step. The only library is three.js, vendored
in `web/vendor`.

| Module | Job |
|---|---|
| `core/levels.js` | chapters, difficulties, ranks, growth |
| `core/fight.js` | the fight: a fixed step of 1/60 s, no pictures, no clock, a seed for chance. The same seed and input give the same fight |
| `core/moves.js`, `core/kinds.js` | the move book and the opponents |
| `core/mind.js`, `core/mindfight.js` | the five rings, with the same outside as a fight |
| `core/pilot.js` | the computer player, for the demo and the balance tests |
| `gfx/world.js` | shows a fight: loads, follows, cameras, effects |
| `gfx/fighter.js`, `rig.js`, `model.js`, `cast.js` | the animated people |
| `gfx/beasts.js` | dragons, giant skeleton, spider, Orochi |
| `gfx/stage.js`, `kit.js`, `surfaces.js` | places and materials |
| `gfx/post.js`, `fx.js` | final picture, particles |
| `film.js` | films: scenes and camera rails |
| `i18n.js`, `lang/sv.js` | the English text is the key |

The fight reports what happens as events (`hit`, `parry`, `roar` ...); pictures,
sound, HUD and rumble listen to them. On automatic quality `main.js` lowers the
resolution when frames come too slowly.

### Another language

Copy `web/js/lang/sv.js`, translate the right-hand side, add the language to
`LANGS` in `i18n.js`, a flag in `flags.js` and css, and the code to
`-default-lang` in `internal/config`. `web/test/client.test.mjs` fails when a
text lacks its translation.

## The server

Standard library plus `golang.org/x/sys`. It serves the embedded client and a
small API, keeps running fights in memory and results in two JSON files.

| Request | Answer |
|---|---|
| `GET /healthz` | `ok` |
| `GET /api/info` | title, version, defaults for new players |
| `GET /api/profile?name=` | rank, experience, health, stamina, strength, best results |
| `POST /api/games` `{name, level, difficulty}` | `{id, player}`; 403 if the chapter is closed |
| `POST /api/games/{id}/finish` (the report) | points, experience, what grew, place in the list |
| `POST /api/scores` `{game, name, score, difficulty}` | sent when the player leaves; the server uses its own sum, not `score` |
| `GET /api/scores?difficulty=all&limit=` | the top list |

`internal/game` holds the Go twin of the client's points and growth. Its table
of chapters (`catalog.json`) and 300 sums to compare with
(`testdata/parity.json`) are written by `node tools/catalog.mjs`; tests on both
sides fail when they drift apart. How a report is checked is in
[SECURITY.md](SECURITY.md).

## In the arcade launcher

The launcher starts the binary with an address, a port and a data directory,
checks `/healthz`, and shows the game in a frame.

- **Language:** the launcher writes the `lang` field of
  `hattorihanzo.settings.v1` in localStorage before the game starts.
- **Exit:** the title screen shows *Back to the arcade*, which posts
  `{source: 'arcade-bridge', type: 'exit'}` to the launcher. Holding Esc and
  Select + Start work as in every other game there.
- **Scores:** the launcher sees `POST /api/scores` and then reads
  `/api/scores?difficulty=all`.
- **Gamepad:** the game reads it itself (`nativeGamepad`).

`deploy/arcade/catalog-entry.json` is the entry for the launcher's
`configs/arcade.json`, and `hattorihanzo.jpg` the cover.

## Tools

| | |
|---|---|
| `make test` | Go tests, and the client tests in Node |
| `make balance` | the computer plays all chapters |
| `make catalog` | writes the server's tables from the client's |
| `make art` | chapter pictures and the pictures in these documents |
| `tools/fetch-assets.py`, `tools/bake/` | make `web/tex`, `web/sky`, `web/models` |
| `tools/vendor.sh`, `tools/kanji.py` | three.js, fonts |

## Where things come from

| What | From | Licence |
|---|---|---|
| three.js | threejs.org | MIT |
| Shippori Mincho, Yuji Boku, Inter | Google Fonts, via Fontsource | SIL OFL 1.1 (`web/fonts/OFL-*.txt`) |
| Textures and skies | Poly Haven | CC0 |
| Base mesh and shapes of the human body | MakeHuman / MPFB, as packed in the Python package `anny` | CC0 |
| Face shapes ("faceunits01") | MakeHuman community, contributed by Mika Suominen | CC0 |
| Armour, clothes, weapons, monsters, places, music, sounds | made by the code in this repository | GPL-3.0 |
