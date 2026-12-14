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
# ViaProxy
if [ ! -f viaproxy.jar ]; then
  JOB=https://ci.viaversion.com/job/ViaProxy/lastSuccessfulBuild
  p=$(curl -fsSL "$JOB/api/json" | jq -r '[.artifacts[].relativePath | select(endswith(".jar") and (contains("java8") | not))][0]')
  curl -fsSL "$JOB/artifact/$p" -o viaproxy.jar
fi
# Bedrock dedicated server (official download)
if [ ! -f bedrock_server ]; then
  url=$(curl -fsSL -A 'Mozilla/5.0' "https://net-secondary.web.minecraft-services.net/api/v1.0/download/links" \
        | jq -r '.result.links[] | select(.downloadType=="serverBedrockLinux") | .downloadUrl')
  [ -n "${BEDROCK_VERSION:-}" ] && url="https://www.minecraft.net/bedrockdedicatedserver/bin-linux/bedrock-server-$BEDROCK_VERSION.zip"
  curl -fsSL -A 'Mozilla/5.0' "$url" -o bedrock.zip
  unzip -qn bedrock.zip && rm bedrock.zip && chmod +x bedrock_server
fi
echo "Open TCP+UDP $PORT in your firewall. Starting..."
export SERVER_PORT="$PORT" BEDROCK_CMD="env LD_LIBRARY_PATH=. ./bedrock_server"
exec java -Xmx128M Mux.java
