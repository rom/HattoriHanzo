# Hattori Hanzo

Forty chapters. One sword.

A samurai game in 3D for the browser. You are the last man the shogun trusts,
and you walk from a bamboo sword in an old dojo to the eight-headed serpent
Yamata no Orochi. It runs on phones, tablets, computers and TVs. The server is
one static Go binary with everything inside, on its own or as a game in
[arcadelauncher](https://github.com/rom/arcadelauncher).

![Hattori Hanzo by the sea](docs/images/title.jpg)

## What is in it

- **Duels** at sunset, in the castle, against a tengu and the Black General.
- **Battles** between armies in the fields, a siege, a war in the snow.
- **Ninjas** in the bamboo and on the roofs; **ronin** and bandits on the
  country roads.
- **Dragons and monsters:** three dragons, oni, a kappa, an earth spider, the
  giant skeleton Gashadokuro. A boss every tenth chapter, a megaboss in the
  fortieth.
- **Guard** the shogun and the emperor, at home and on the road.
- **Training** with bamboo swords and with bare hands.
- **Mind games:** five rings, a master with a habit, and a body that may lie.
- **Growing:** every chapter you win gives experience, health, stamina and
  strength.
- **Six difficulties,** from Super easy to Insane, and a top 10.
- **Four 3D views,** film sequences, a demo mode and built-in help.
- **Music for every chapter** and sound effects, all made in the browser.
- **English and Swedish.** Pick a flag in the top right corner, or in the
  settings.
- **Settings** for keys, eight themes, the colour of your armour, blood (or
  petals), graphics, sound and touch buttons.
- **A hardened server:** Landlock, seccomp, no capabilities, a locked-down
  systemd unit, SELinux and AppArmor profiles, a strict CSP and TLS.

## Pictures

**The people**

| | |
|---|---|
| ![The captain of the guard](docs/images/captain.jpg) | ![The Black General](docs/images/general.jpg) |

**The road**

| | |
|---|---|
| ![A duel at sunset](docs/images/duel.jpg) | ![A duel in the castle](docs/images/castle.jpg) |
| ![Battle of the rice fields](docs/images/battle.jpg) | ![Ronin on the country road](docs/images/road.jpg) |
| ![Ninjas in the bamboo](docs/images/ninja.jpg) | ![Guarding the emperor](docs/images/emperor.jpg) |
| ![Hand-to-hand training](docs/images/fists.jpg) | ![The game of five rings](docs/images/mind.jpg) |

**What lives in the dark**

| | |
|---|---|
| ![The Red Oni](docs/images/oni.jpg) | ![The tengu of Mount Kurama](docs/images/tengu.jpg) |
| ![The storm dragon](docs/images/dragon.jpg) | ![Gashadokuro](docs/images/skeleton.jpg) |

![Yamata no Orochi](docs/images/orochi.jpg)

**Films, views and menus**

| | |
|---|---|
| ![A film: before the shogun](docs/images/film.jpg) | ![The chapters](docs/images/chapters.jpg) |
| ![Through his own eyes](docs/images/first.jpg) | ![From above](docs/images/top.jpg) |
| ![Settings: the keys](docs/images/settings.jpg) | ![Built-in help](docs/images/help.jpg) |

**Phones, tablets and a 4K TV**

<p>
  <img src="docs/images/phone-title.jpg" alt="The title on a phone, in Swedish" width="220">
  <img src="docs/images/phone-fight.jpg" alt="A duel on a phone" width="220">
</p>

![A phone on its side](docs/images/phone-wide.jpg)

![A tablet](docs/images/tablet.jpg)

![A 4K TV](docs/images/tv.jpg)

## Quick start

You need Go 1.24 or newer.

```bash
make build
```

```bash
./bin/hattorihanzo
```

Open <http://localhost:8400/>. To use another port:

```bash
./bin/hattorihanzo -port 9000
```

To install it as a hardened systemd service:

```bash
sudo ./scripts/install.sh
```

Every setting can be given as a flag, in a JSON file (`-config`) or as an
environment variable; `./bin/hattorihanzo -help` lists them.

## Controls

| | Keyboard | Gamepad | Touch |
|---|---|---|---|
| Move | WASD or arrows | stick | stick |
| Quick cut | J or Space | X | 斬 |
| Heavy cut | K | Y | 剛 |
| Guard, parry | L | RB | 守 |
| Dodge | Shift | A | 避 |
| Secret technique | U | B | 奥 |
| Pause | Esc | Start | ⏸ |

The mouse works too, and all keys can be changed.

## Documentation

- [docs/INSTALL.md](docs/INSTALL.md): installation, certificates (self-signed
  and Let's Encrypt), the arcade launcher
- [docs/USAGE.md](docs/USAGE.md): playing, and every setting of the server
- [docs/DESIGN.md](docs/DESIGN.md): the game, the characters, sound
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): how it is built, HTTP API,
  sources of all assets
- [docs/SECURITY.md](docs/SECURITY.md): threat model and hardening

## Licence

GPL-3.0, see [LICENSE](LICENSE). The game includes
[three.js](https://threejs.org) (MIT), the fonts Shippori Mincho, Yuji Boku and
Inter (SIL OFL 1.1), textures and skies from
[Poly Haven](https://polyhaven.com) (CC0) and a human base mesh from
[MakeHuman](https://static.makehumancommunity.org) (CC0). The rest, from the
armour to the music, is made by the code in this repository.
