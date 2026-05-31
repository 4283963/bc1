#!/bin/bash

cd "$(dirname "$0")"

echo "========================================"
echo "  墨水屏相册 - 启动脚本"
echo "========================================"

case "$1" in
  backend)
    echo "启动 Python 后端服务..."
    cd backend
    python3 -m uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
    ;;
  client)
    echo "启动 Node.js 墨水屏客户端..."
    cd client
    npm install
    npm run dev
    ;;
  client-real)
    echo "启动 Node.js 墨水屏客户端（真实硬件）..."
    cd client
    npm install
    npm start
    ;;
  all)
    echo "启动后端和模拟客户端..."
    
    cd backend
    python3 -m uvicorn app.main:app --host 0.0.0.0 --port 8000 &
    BACKEND_PID=$!
    
    sleep 3
    
    cd ../client
    npm install
    npm run dev &
    CLIENT_PID=$!
    
    wait $BACKEND_PID $CLIENT_PID
    ;;
  *)
    echo "用法: $0 {backend|client|client-real|all}"
    echo ""
    echo "  backend     - 启动 Python 后端服务"
    echo "  client      - 启动模拟模式的墨水屏客户端"
    echo "  client-real - 启动真实硬件模式的墨水屏客户端"
    echo "  all         - 启动后端和模拟客户端"
    ;;
esac
