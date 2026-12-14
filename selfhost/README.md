# Self-host (VPS / PC / WSL)
    git clone <this repo> && cd viaproxy-deploy/selfhost && ./setup.sh
- Open **TCP + UDP** on PORT (default 25518). Bedrock and Java players use the same address:port.
- Java players are allowlisted: in the server console type `java allow <name>`.
- ViaProxy needs a Microsoft account for the Bedrock backend (AUTH_METHOD=account, default). Add it once via ViaProxy's GUI, or set AUTH_METHOD=none to test.
