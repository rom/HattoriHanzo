# Hattori Hanzo: how to play and run it

Installation, certificates and the launcher are in [INSTALL.md](INSTALL.md).
The game has the same help built in: **Help** on the title screen, or `H`.

## Playing

Pick a language flag in the top right corner, give a name, and begin. The first
chapter teaches the moves.

| | Keyboard | Mouse | Gamepad | Touch |
|---|---|---|---|---|
| Move | WASD / arrows | | left stick | stick |
| Quick cut (repeat: combo) | J, Space | left | X | 斬 |
| Heavy cut | K | middle | Y | 剛 |
| Guard, parry | L, right Shift | right | RB | 守 |
| Dodge | left Shift, I | | A | 避 |
| Secret technique | U | | B | 奥 |
| Next opponent | Tab, O | | LB | 的 |
| Rings in a mind game | 1 to 5 | click | stick + A | tap |
| Change view, turn it | C / V, Q / E | | Back, right stick | |
| Pause | Esc, P | | Start | ⏸ |

All keys can be changed under **Settings → Keys**. Other settings: language,
difficulty, view, films, help for beginners, eight themes, nine colours of
armour, blood / ink / petals / nothing, graphics quality, resolution, glow,
shake, music and sounds, size and side of the touch buttons.

**Views:** from behind, from the side, from above, own eyes.
**Demo:** starts from the menu, or by itself after a minute on the title screen.
Any key stops it. `/?demo=9` opens chapter 9 as a demo, `/?lang=sv` opens the
game in Swedish.

**Slow?** Leave the quality on *Automatic* (the game then lowers its own
resolution) or choose *Low*. *Ultra* is meant for a real graphics card and a 4K
screen.

## Settings of the server

Settings are read from the defaults, then a JSON file (`-config`), then
environment variables (`HATTORIHANZO_PORT` and so on), then flags. The last one
wins. `hattorihanzo -print-config` shows the result, `-check-config` tests it.

```bash
./bin/hattorihanzo -port 9000 -default-lang sv -default-difficulty easy
```

| Flag | Default | |
|---|---|---|
| `-acme-webroot` |  | directory served at /.well-known/acme-challenge/ on the redirect port (certbot --webroot) |
| `-check-config` |  | validate the configuration and exit |
| `-config` |  | JSON configuration file |
| `-data-dir` | `data` | directory for scores.json and profiles.json |
| `-default-blood` | `red` | hit effects for new players: red, ink, petals or off |
| `-default-camera` | `chase` | 3D view for new players: chase, side, top or first |
| `-default-difficulty` | `normal` | for new players: supereasy, easy, normal, hard, superhard or insane |
| `-default-lang` |  | language for new players: en, sv or empty (as the browser) |
| `-default-quality` |  | graphics for new players: low, medium, high, ultra or empty (chosen by the speed of the device) |
| `-default-theme` | `lacquer` | menu theme for new players: lacquer, indigo, jade, sakura, sumi, snow, gold or contrast |
| `-demo-seconds` | `60` | start the demo after this many idle seconds on the title screen (0 = never) |
| `-drop-caps` | `true` | drop all Linux capabilities after the listeners are open |
| `-exit-url` |  | where the Exit button goes when the game is not running inside the arcade launcher (empty = hide) |
| `-frame-ancestors` | `'self'` | space separated origins allowed to frame the game (CSP frame-ancestors), e.g. the arcade launcher |
| `-game-ttl` | `3h0m0s` | idle games are dropped after this long |
| `-group` |  | group for -user (default: the user's primary group) |
| `-http-redirect-port` |  | with TLS: plain HTTP port that redirects to HTTPS and serves ACME challenges (0 = off) |
| `-landlock` | `true` | restrict file system and network access with Landlock |
| `-listen` | `0.0.0.0` | address to listen on (0.0.0.0 = all IPv4, :: = all) |
| `-log-format` | `text` | text or json |
| `-log-level` | `info` | debug, info, warn or error |
| `-max-games` | `2000` | maximum number of games kept in memory |
| `-max-games-per-ip` | `16` | maximum number of live games per client address |
| `-max-profiles` | `5000` | player profiles (XP) kept |
| `-max-scores` | `100` | high score entries kept per difficulty |
| `-min-level-seconds` | `4` | a chapter won in less time than this is rejected as implausible |
| `-no-new-privs` | `true` | set no_new_privs |
| `-port` | `8400` | TCP port of the game |
| `-print-config` |  | print the effective configuration as JSON and exit |
| `-rate-limit` | `20` | API requests per second allowed per client address (burst = 4x) |
| `-sandbox` | `true` | confine the process (master switch for the options below) |
| `-sandbox-strict` |  | refuse to start if any sandbox mechanism cannot be applied |
| `-seccomp` | `true` | install a seccomp filter against dangerous system calls |
| `-static-dir` |  | serve the web client from this directory instead of the embedded copy (development) |
| `-title` | `Hattori Hanzo` | name shown in the browser title |
| `-tls-cert` |  | TLS certificate (PEM, full chain); enables HTTPS together with tlsKey |
| `-tls-key` |  | TLS private key (PEM) |
| `-top-n` | `10` | entries in the top list |
| `-trusted-proxies` |  | comma separated CIDRs of reverse proxies whose X-Forwarded-For is trusted |
| `-unlock-all` |  | open all chapters for everybody from the start |
| `-user` |  | when started as root: switch to this user after opening the listeners |
| `-version` |  | print the version and exit |

In the JSON file the names are written in camel case (`defaultLang`); see
[configs/hattorihanzo.json](../configs/hattorihanzo.json).

## Data

`-data-dir` holds `scores.json` and `profiles.json`. Copy them for a backup;
delete them with the server stopped to start again from nothing. Settings of a
player (keys, colours, sound) live in that player's browser.
