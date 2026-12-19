# Self-host (VPS / PC / WSL)

```
git clone https://github.com/mk9939516314-art/viaproxy-deploy
cd viaproxy-deploy/selfhost && ./setup.sh
```

- Open **TCP + UDP** on PORT (default 25518) in your firewall/router. Bedrock and Java players connect to the **same address:port**.
- Java players are allowlisted via console: type `java allow <name>`.
- ViaProxy needs a Microsoft account for the Bedrock backend (AUTH_METHOD=account, default). Add one via ViaProxy's own account command once it's running, or set AUTH_METHOD=none to test without it.

## Pinned versions (important)

ViaProxy's Bedrock support (ViaBedrock) only understands specific Bedrock protocol
versions. If the real `bedrock_server` you run is a **newer** version than what
ViaProxy supports, Java players can fail to connect even though Bedrock players
connect fine.

This script pins both to a matched pair by default:

- `VIAPROXY_VERSION=3.4.14` (latest as of Dec 2026, added Bedrock 1.26.51 support)
- `BEDROCK_VERSION=1.26.51.1` (the exact build that version string maps to)

Override both together only if a newer ViaProxy release adds support for a newer
Bedrock version — check https://github.com/ViaVersion/ViaProxy/releases first.
`VIA_VERSION` (what Mux passes to ViaProxy as `--backend-version`) defaults to
`Bedrock 1.26.51` to match.

**If your world was created on a different Bedrock version** (e.g. from the panel
server), copy the `worlds/` folder over so players keep their progress — just run
the `bedrock_server` version this script pins, not whatever "latest" would be.
