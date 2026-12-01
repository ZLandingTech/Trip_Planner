#!/usr/bin/env bash
set -euo pipefail

PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$PROJECT_DIR"

if [[ ! -f .env || ! -f backend/.env ]]; then
  echo "缺少 .env 或 backend/.env，请先按 docs/deployment.md 准备环境变量。" >&2
  exit 1
fi

if ! docker info >/dev/null 2>&1; then
  echo "Docker 未运行，正在启动 Docker Desktop..."
  open -a Docker
  for _ in $(seq 1 60); do
    if docker info >/dev/null 2>&1; then
      break
    fi
    sleep 2
  done
fi

if ! docker info >/dev/null 2>&1; then
  echo "Docker 仍未就绪，请手动打开 Docker Desktop 后重试。" >&2
  exit 1
fi

PORT="$(awk -F= '/^APP_PORT=/{print $2; exit}' .env)"
PORT="${PORT:-8080}"

docker compose up -d

for _ in $(seq 1 40); do
  if curl -fsS --max-time 2 "http://127.0.0.1:${PORT}/api/health" >/dev/null; then
    echo "演示已启动：http://localhost:${PORT}"
    exit 0
  fi
  sleep 1
done

echo "健康检查超时，请执行：docker compose logs backend" >&2
exit 1
