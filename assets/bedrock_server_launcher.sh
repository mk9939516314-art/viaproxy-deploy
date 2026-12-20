#!/bin/sh
# This file replaces the real bedrock_server so we can run Mux (Java) alongside it.
# The real native binary lives at ./bedrock_server_real (unchanged, just renamed).
cd "$(dirname "$0")"
export BEDROCK_CMD="env LD_LIBRARY_PATH=. ./bedrock_server_real"
export SERVER_PORT="25518"
export VIA_VERSION="Bedrock 1.26.51"
export AUTH_METHOD="NONE"
export FRONTEND_ONLINE="false"
export JAVA_BIN="jre/bin/java"
exec ./jre/bin/java -Djdk.lang.Process.launchMechanism=VFORK Mux
