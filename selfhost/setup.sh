#!/usr/bin/env bash
# Java + Bedrock on ONE port (Linux VPS / PC / WSL). Usage: ./setup.sh   (env: PORT=25518 BEDROCK_VERSION=<x.y.z.w>)
set -euo pipefail
cd "$(dirname "$0")"
PORT="${PORT:-25518}"
if ! command -v java >/dev/null || ! java -version 2>&1 | grep -qE '"(2[1-9]|[3-9][0-9])'; then
  command -v apt-get >/dev/null || { echo "Install Java 21+ first, then re-run."; exit 1; }
  sudo apt-get update -y && sudo apt-get install -y openjdk-21-jre-headless
fi
command -v apt-get >/dev/null && sudo apt-get install -y curl jq unzip >/dev/null
# ViaProxy — pinned to v3.4.14 (ViaBedrock's newest supported backend is Bedrock 1.26.51;
# a newer bedrock_server will likely fail the ViaProxy<->bedrock_server handshake, so this
# script pins bedrock_server itself to a matching version by default. Override both together
# if a newer ViaProxy release adds support for a newer Bedrock version.
VIAPROXY_VERSION="${VIAPROXY_VERSION:-3.4.14}"
if [ ! -f viaproxy.jar ]; then
  curl -fsSL "https://github.com/ViaVersion/ViaProxy/releases/download/v${VIAPROXY_VERSION}/ViaProxy-${VIAPROXY_VERSION}.jar" -o viaproxy.jar
fi
# Bedrock dedicated server (official download), pinned to match ViaProxy's supported version
BEDROCK_VERSION="${BEDROCK_VERSION:-1.26.51.1}"
if [ ! -f bedrock_server ]; then
  url="https://www.minecraft.net/bedrockdedicatedserver/bin-linux/bedrock-server-$BEDROCK_VERSION.zip"
  curl -fsSL -A 'Mozilla/5.0' "$url" -o bedrock.zip
  unzip -qn bedrock.zip && rm bedrock.zip && chmod +x bedrock_server
fi
echo "Open TCP+UDP $PORT in your firewall. Starting..."
export SERVER_PORT="$PORT" BEDROCK_CMD="env LD_LIBRARY_PATH=. ./bedrock_server"
export VIA_VERSION="${VIA_VERSION:-Bedrock 1.26.51}"
exec java -Xmx128M Mux.java
