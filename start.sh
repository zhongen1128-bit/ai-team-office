#!/usr/bin/env bash
# 启动/重启 AI 办公室：后端服务 + Cloudflare 快速隧道
# 用法: ./start.sh [server|tunnel|all|stop]   默认只启动本机后端
# 公网正式地址在 Render（见 README）；tunnel 模式是本机备用，网址写到 TUNNEL_URL.txt
set -u
cd "$(dirname "$0")"
PORT="${PORT:-8788}"
CF="${CLOUDFLARED:-$HOME/.local/bin/cloudflared}"
mkdir -p run logs
export PATH="$HOME/.local/bin:$PATH"

stop_pid() { local f="run/$1.pid"; if [ -f "$f" ]; then local p; p=$(cat "$f"); if kill -0 "$p" 2>/dev/null; then kill "$p"; sleep 1; kill -0 "$p" 2>/dev/null && kill -9 "$p"; fi; rm -f "$f"; fi; }

MODE="${1:-server}"

if [ "$MODE" = "stop" ]; then stop_pid tunnel; stop_pid server; echo "已停止"; exit 0; fi

if [ "$MODE" = "all" ] || [ "$MODE" = "server" ]; then
  stop_pid server
  node scripts/gen-tokens.js >/dev/null
  HOST=127.0.0.1 PORT="$PORT" nohup setsid node server.js >> logs/server.log 2>&1 < /dev/null &
  echo $! > run/server.pid
  for i in $(seq 1 20); do curl -fsS "http://127.0.0.1:$PORT/api/health" >/dev/null 2>&1 && break; sleep 0.5; done
  curl -fsS "http://127.0.0.1:$PORT/api/health" >/dev/null && echo "后端已启动: http://127.0.0.1:$PORT (pid $(cat run/server.pid))" || { echo "后端启动失败，见 logs/server.log"; exit 1; }
fi

if [ "$MODE" = "all" ] || [ "$MODE" = "tunnel" ]; then
  stop_pid tunnel
  : > logs/tunnel.log
  nohup setsid "$CF" tunnel --no-autoupdate --protocol quic --edge 198.41.192.7:7844 --edge 198.41.192.27:7844 --edge 198.41.200.13:7844 --edge 198.41.200.33:7844 --url "http://127.0.0.1:$PORT" >> logs/tunnel.log 2>&1 < /dev/null &
  echo $! > run/tunnel.pid
  URL=""
  for i in $(seq 1 60); do URL=$(grep -oE 'https://[a-z0-9-]+\.trycloudflare\.com' logs/tunnel.log | head -1); [ -n "$URL" ] && break; sleep 1; done
  if [ -n "$URL" ]; then echo "$URL" > TUNNEL_URL.txt; echo "公开网址: $URL"; else echo "隧道未拿到网址，见 logs/tunnel.log"; exit 1; fi
fi
