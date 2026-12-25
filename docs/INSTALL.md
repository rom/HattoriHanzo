# Hattori Hanzo: installation

## Try it

You need Go 1.24 or newer.

```bash
make build
```

```bash
./bin/hattorihanzo
```

Open <http://localhost:8400/>. Another port: `./bin/hattorihanzo -port 9000`.
The binary holds everything, so it can be copied to another Linux machine and
started there. `make release` builds for amd64 and arm64.

The browser needs WebGL 2: any Chrome, Edge, Firefox or Safari from recent
years.

## As a service

```bash
make build
```

```bash
sudo ./scripts/install.sh
```

This creates the user `hattorihanzo`, installs the binary, the configuration
`/etc/hattorihanzo/config.json`, the hardened systemd unit and, where the system
uses them, the SELinux module or the AppArmor profile. `--dry-run` shows what it
would do. Run it again to upgrade; configuration and scores are kept.
`scripts/uninstall.sh` removes it.

```bash
sudo systemctl status hattorihanzo
```

```bash
journalctl -u hattorihanzo -f
```

**Another port:** change `port` in the configuration, `SocketBindAllow=` in the
unit (`systemctl edit hattorihanzo`) and, with SELinux,
`deploy/selinux/build.sh -p PORT`. Ports below 1024 need the lines that are
commented out in the unit.

## Certificates

**Self-signed**, for a home network or a test:

```bash
sudo ./scripts/gen-selfsigned.sh -n game.lan,192.168.1.20
```

**Let's Encrypt**, for a public name. Needs `certbot`, and port 80 reachable
from the internet. Try with `--staging` first:

```bash
sudo ./scripts/letsencrypt.sh -d game.example.org -m you@example.org --standalone
```

`--webroot` renews without stopping the server, which must then run with
`-http-redirect-port 80`. A hook installs renewed certificates.

Both write `/etc/hattorihanzo/tls/cert.pem` and `key.pem`. Point the
configuration at them and restart; later changes are picked up by themselves:

```json
"tlsCert": "/etc/hattorihanzo/tls/cert.pem",
"tlsKey": "/etc/hattorihanzo/tls/key.pem"
```

## Behind a reverse proxy

Give the proxy's address in `-trusted-proxies` so that limits count players and
not the proxy. The game works under its own host name or port, not under a path.

## In arcadelauncher

1. Add the content of `deploy/arcade/catalog-entry.json` to `games` in the
   launcher's `configs/arcade.json`.
2. Copy `deploy/arcade/hattorihanzo.jpg` to the launcher's folder of covers.
3. Build it with the launcher's `scripts/build-games.sh hattorihanzo`, or put
   the binary in `games/hattorihanzo/hattorihanzo`.

Language, scores, gamepad and the way back work without further settings.

## Building the pictures and the models again

Not needed to run the game; all results are in the repository. See *Tools* in
[ARCHITECTURE.md](ARCHITECTURE.md).
