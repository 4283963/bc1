# 桌面智能墨水屏相册

结合树莓派与三色电子墨水屏的个性化桌面摆件。

## 项目结构

```
bc1/
├── frontend/          # 手机网页前端 (React + Vite)
├── backend/           # Python 后端 (FastAPI + Pillow)
├── client/            # Node.js 墨水屏客户端
└── .trae/documents/   # 项目文档
```

## 快速开始

### 1. 启动后端服务

```bash
chmod +x start.sh
./start.sh backend
```

后端服务将在 `http://localhost:8000` 启动。

### 2. 启动墨水屏客户端（模拟模式）

```bash
./start.sh client
```

### 3. 或两者一起启动

```bash
./start.sh all
```

## 功能说明

### 网页前端
- **首页**: 选择照片、输入心情文字、发送到墨水屏
- **历史记录**: 查看已发送的卡片，支持重新发送
- **设置**: 查看设备状态和使用说明

### 图像处理流程
1. 照片等比缩放并裁剪到 400x300
2. 亮度/对比度调整
3. Floyd-Steinberg 抖动算法 (3色: 黑白红)
4. 右下角添加复古风格文字
5. 生成点阵位图推送到墨水屏

## 部署到树莓派

### 后端服务（树莓派上运行）

```bash
cd backend
pip3 install -r requirements.txt
python3 -m uvicorn app.main:app --host 0.0.0.0 --port 8000
```

### 墨水屏客户端（树莓派上运行）

```bash
cd client
npm install
SERVER_URL=ws://localhost:8000/api/ws/device npm start
```

### 设置开机自启

使用 `systemd` 或 `pm2` 设置服务开机自启。

## API 接口

### POST /api/card
上传照片并生成卡片

**请求**: `multipart/form-data`
- `image`: 图片文件
- `text`: 心情文字 (可选)

**响应**:
```json
{
  "cardId": "uuid",
  "previewUrl": "/api/previews/{id}",
  "status": "ready",
  "deviceReceived": true
}
```

### GET /api/cards
获取历史卡片列表

### POST /api/cards/{id}/send
重新发送指定卡片

### GET /api/status
获取设备连接状态

## WebSocket 接口

### /api/ws/device (树莓派客户端)
接收卡片更新推送

### /api/ws/frontend (网页前端)
接收设备状态更新

## 技术栈

- **前端**: React 18 + TypeScript + Vite + TailwindCSS
- **后端**: FastAPI + Pillow + NumPy
- **客户端**: Node.js + ws
- **显示**: 400x300 三色电子墨水屏
