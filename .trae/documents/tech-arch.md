## 1. 架构设计

```mermaid
graph TD
    A["移动端网页前端<br/>(React + Vite)"] -->|HTTP/WebSocket| B["Python 后端服务<br/>(FastAPI + Pillow)"]
    B -->|WebSocket| C["树莓派 Node.js 客户端<br/>(Node.js + SPI)"]
    C -->|硬件驱动| D["三色墨水屏<br/>(黑白红)"]
    B -->|文件存储| E["本地文件系统<br/>(历史卡片)"]
```

---

## 2. 技术描述

### 2.1 前端技术栈
- **框架**: React 18 + TypeScript
- **构建工具**: Vite 5
- **样式方案**: TailwindCSS 3 + CSS 变量
- **状态管理**: React Hooks (useState, useEffect, useContext)
- **路由**: React Router DOM 6
- **WebSocket**: 原生 WebSocket API
- **图片处理**: Canvas API (前端压缩和预览)

### 2.2 后端技术栈 (Python)
- **Web 框架**: FastAPI (高性能异步，支持 WebSocket)
- **图片处理**: Pillow (PIL) + NumPy
- **抖动算法**: Floyd-Steinberg 抖动 (自定义实现)
- **字体渲染**: Pillow ImageFont + 复古中文字体
- **WebSocket**: FastAPI WebSocket
- **静态文件**: FastAPI StaticFiles
- **CORS**: FastAPI CORSMiddleware

### 2.3 客户端技术栈 (Node.js)
- **运行时**: Node.js 18+
- **硬件驱动**: `rpio` (GPIO/SPI) 或 `wiring-pi`
- **墨水屏驱动**:  Waveshare e-Paper 驱动库 (自定义封装)
- **WebSocket**: `ws` 库
- **图片解码**: `pngjs` 或自定义位图解析
- **进程管理**: `pm2` (开机自启)

### 2.4 墨水屏规格假设
- 分辨率: 400x300 像素 (7.5英寸常见规格)
- 颜色: 黑白红三色
- 通信: SPI 接口
- 刷新时间: 约 4-8 秒

---

## 3. 目录结构

```
bc1/
├── frontend/              # 移动端网页前端
│   ├── src/
│   │   ├── components/    # React 组件
│   │   ├── pages/         # 页面组件
│   │   ├── hooks/         # 自定义 Hooks
│   │   ├── utils/         # 工具函数
│   │   ├── types/         # TypeScript 类型定义
│   │   └── App.tsx
│   ├── public/
│   ├── package.json
│   └── vite.config.ts
├── backend/               # Python 后端
│   ├── app/
│   │   ├── main.py        # FastAPI 入口
│   │   ├── api/           # API 路由
│   │   ├── services/      # 业务逻辑
│   │   ├── image/         # 图像处理模块
│   │   └── websocket/     # WebSocket 管理
│   ├── fonts/             # 复古字体文件
│   ├── storage/           # 历史卡片存储
│   └── requirements.txt
├── client/                # Node.js 墨水屏客户端
│   ├── src/
│   │   ├── index.js       # 入口文件
│   │   ├── display.js     # 墨水屏驱动封装
│   │   ├── websocket.js   # WebSocket 客户端
│   │   └── decoder.js     # 位图解码器
│   └── package.json
└── .trae/documents/
```

---

## 4. 路由定义 (前端)

| 路由 | 页面 | 描述 |
|-----|------|-----|
| `/` | 首页 | 照片上传、文字编辑、发送 |
| `/history` | 历史记录 | 查看和重新发送历史卡片 |
| `/settings` | 设置 | 设备参数配置 |

---

## 5. API 定义 (后端)

### 5.1 HTTP 接口

#### 上传照片并生成卡片
```typescript
// POST /api/card
// Request (multipart/form-data)
interface CreateCardRequest {
  image: File;          // 原始照片
  text: string;         // 心情文字 (1-50字)
}

// Response
interface CreateCardResponse {
  cardId: string;       // 卡片ID
  previewUrl: string;   // 预览图URL
  status: 'processing' | 'ready';
}
```

#### 获取历史卡片列表
```typescript
// GET /api/cards
interface CardResponse {
  id: string;
  previewUrl: string;
  text: string;
  createdAt: number;
}
```

#### 重新发送卡片
```typescript
// POST /api/cards/:id/send
// Response: { success: boolean }
```

#### 获取设备状态
```typescript
// GET /api/status
interface DeviceStatus {
  connected: boolean;   // 树莓派是否在线
  lastUpdate: number;
  displayWidth: number;
  displayHeight: number;
}
```

### 5.2 WebSocket 接口

#### 后端 → 客户端 (树莓派)
```typescript
// 推送新卡片数据
interface CardPushMessage {
  type: 'card_update';
  cardId: string;
  width: number;
  height: number;
  // 400x300 点阵数据，每个像素 2 bits:
  // 00 = 白色, 01 = 黑色, 10 = 红色
  bitmap: Uint8Array;   // Base64 编码
}
```

#### 客户端 → 后端 (状态上报)
```typescript
interface StatusMessage {
  type: 'status';
  connected: boolean;
  refreshComplete?: boolean;
}
```

---

## 6. 图像处理算法流程

```mermaid
flowchart TD
    A["原始照片<br/>(任意尺寸)"] --> B["等比缩放<br/>(400x300 内)"]
    B --> C["居中裁剪<br/>(400x300)"]
    C --> D["亮度/对比度调整"]
    D --> E["Floyd-Steinberg 抖动<br/>(3色量化: 黑白红)"]
    E --> F["右下角添加文字<br/>(复古字体, 红色)"]
    F --> G["生成点阵位图<br/>(2 bits per pixel)"]
    G --> H["Base64 编码<br/>WebSocket 推送"]
```

### 6.1 像素编码格式
- 每个字节存储 4 个像素
- 像素从左到右，从上到下排列
- 颜色编码: `00`=白, `01`=黑, `10`=红, `11`=保留

---

## 7. 数据模型

### 7.1 卡片数据模型
```mermaid
erDiagram
    CARD {
        string id PK "卡片ID (UUID)"
        string text "心情文字"
        string image_path "原图路径"
        string preview_path "预览图路径"
        number created_at "创建时间戳"
    }
```

### 7.2 存储结构
```
storage/
├── cards.json           # 卡片元数据 (JSON 数组)
├── originals/           # 原始照片
│   └── {cardId}.jpg
└── previews/            # 处理后的预览图
    └── {cardId}.png
```

---

## 8. 关键技术点

### 8.1 Floyd-Steinberg 抖动算法 (3色)
- 标准 Floyd-Steinberg 误差扩散算法
- 调色板限定为 3 色: 白(255,255,255), 黑(0,0,0), 红(179,60,60)
- 误差扩散系数: 右 7/16, 左下 3/16, 下 5/16, 右下 1/16

### 8.2 文字渲染
- 使用「ZCOOL KuaiLe」或「Ma Shan Zheng」复古中文字体
- 文字位置: 右下角，距边框 15px
- 最大 2 行，超出自动省略
- 文字颜色: 复古红 (#b33c3c)

### 8.3 WebSocket 重连机制
- Node.js 客户端实现指数退避重连
- 连接成功后上报设备状态
- 心跳包每 30 秒一次

### 8.4 部署方案
- 前端: 由 Python 后端统一提供静态文件服务
- 后端: systemd 服务开机自启
- 客户端: pm2 管理，开机自启
- 网络: 同一 WiFi 局域网内访问
