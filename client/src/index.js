const WebSocket = require('ws');
const EPaperDisplay = require('./display');
const { decodeBitmap, bitmapToPng } = require('./decoder');
const crypto = require('crypto');

const args = process.argv.slice(2);
const isMock = args.includes('--mock');

const DEFAULT_SERVER_URL = 'ws://localhost:8000/api/ws/device';
const serverUrl = process.env.SERVER_URL || DEFAULT_SERVER_URL;

let reconnectDelay = 1000;
const maxReconnectDelay = 30000;

let isRefreshing = false;
let currentCardId = null;
let pendingQueue = [];
const MAX_QUEUE_SIZE = 3;

console.log('墨水屏客户端启动...');
console.log(`模式: ${isMock ? '模拟' : '真实硬件'}`);
console.log(`服务器: ${serverUrl}`);

const display = new EPaperDisplay(isMock);
display.init();

function calculateChecksum(bitmapBase64) {
  return crypto.createHash('md5').update(bitmapBase64).digest('hex');
}

function validateMessage(message) {
  if (!message || typeof message !== 'object') {
    return { valid: false, error: 'Invalid message format' };
  }

  if (message.type === 'card_update') {
    const { cardId, width, height, bitmap } = message;
    
    if (!cardId || typeof cardId !== 'string') {
      return { valid: false, error: 'Missing or invalid cardId' };
    }
    if (!width || !height || typeof width !== 'number' || typeof height !== 'number') {
      return { valid: false, error: 'Missing or invalid dimensions' };
    }
    if (!bitmap || typeof bitmap !== 'string') {
      return { valid: false, error: 'Missing bitmap data' };
    }

    const expectedSize = Math.ceil((width * height) / 4);
    const actualSize = Buffer.byteLength(bitmap, 'base64');
    
    if (Math.abs(actualSize - expectedSize) > 1) {
      return { 
        valid: false, 
        error: `Bitmap size mismatch: expected ${expectedSize}, got ${actualSize}` 
      };
    }

    if (message.checksum) {
      const calculatedChecksum = calculateChecksum(bitmap);
      if (calculatedChecksum !== message.checksum) {
        return { valid: false, error: 'Checksum verification failed' };
      }
    }

    return { valid: true };
  }

  if (message.type === 'partial_update') {
    const { cardId, x, y, width, height, bitmap } = message;
    
    if (!cardId || typeof cardId !== 'string') {
      return { valid: false, error: 'Missing or invalid cardId' };
    }
    if (typeof x !== 'number' || typeof y !== 'number' || 
        typeof width !== 'number' || typeof height !== 'number') {
      return { valid: false, error: 'Missing or invalid region coordinates' };
    }
    if (!bitmap || typeof bitmap !== 'string') {
      return { valid: false, error: 'Missing bitmap data' };
    }

    const expectedSize = Math.ceil((width * height) / 4);
    const actualSize = Buffer.byteLength(bitmap, 'base64');
    
    if (Math.abs(actualSize - expectedSize) > 1) {
      return { 
        valid: false, 
        error: `Partial bitmap size mismatch: expected ${expectedSize}, got ${actualSize}` 
      };
    }

    if (message.checksum) {
      const calculatedChecksum = calculateChecksum(bitmap);
      if (calculatedChecksum !== message.checksum) {
        return { valid: false, error: 'Partial checksum verification failed' };
      }
    }

    return { valid: true };
  }

  return { valid: true };
}

async function processCard(message) {
  if (isRefreshing) {
    console.log('设备忙，消息加入队列');
    if (pendingQueue.length < MAX_QUEUE_SIZE) {
      pendingQueue.push(message);
    } else {
      console.log('队列已满，丢弃消息');
    }
    return false;
  }

  const validation = validateMessage(message);
  if (!validation.valid) {
    console.error('消息验证失败:', validation.error);
    sendError(validation.error, message.cardId);
    return false;
  }

  isRefreshing = true;
  currentCardId = message.cardId;

  try {
    console.log(`开始处理卡片: ${currentCardId}`);
    
    const { black, red } = decodeBitmap(
      message.bitmap,
      message.width,
      message.height
    );

    if (isMock) {
      console.log('[Mock] 正在生成预览图...');
    }
    
    await new Promise(resolve => setTimeout(resolve, 100));
    display.display(black, red);
    
    const refreshTime = isMock ? 500 : 6000;
    await new Promise(resolve => setTimeout(resolve, refreshTime));

    console.log(`卡片 ${currentCardId} 刷新完成`);
    
    sendAck(currentCardId, true);
    
    return true;
  } catch (error) {
    console.error('刷新屏幕失败:', error);
    sendError(error.message, currentCardId);
    return false;
  } finally {
    isRefreshing = false;
    currentCardId = null;
    
    if (pendingQueue.length > 0) {
      const nextMessage = pendingQueue.shift();
      console.log('处理队列中的下一条消息');
      if (nextMessage.type === 'partial_update') {
        processPartialUpdate(nextMessage);
      } else {
        processCard(nextMessage);
      }
    }
  }
}

async function processPartialUpdate(message) {
  if (isRefreshing) {
    console.log('设备忙，局部更新消息加入队列');
    if (pendingQueue.length < MAX_QUEUE_SIZE) {
      pendingQueue.push(message);
    } else {
      console.log('队列已满，丢弃消息');
    }
    return false;
  }

  const validation = validateMessage(message);
  if (!validation.valid) {
    console.error('局部更新消息验证失败:', validation.error);
    sendError(validation.error, message.cardId);
    return false;
  }

  isRefreshing = true;
  currentCardId = message.cardId;

  try {
    const { x, y, width, height, bitmap } = message;
    console.log(`开始局部更新卡片: ${currentCardId}，区域: (${x},${y}) ${width}x${height}`);
    
    const { black, red } = decodeBitmap(bitmap, width, height);

    if (isMock) {
      console.log('[Mock] 正在生成局部预览图...');
    }
    
    await new Promise(resolve => setTimeout(resolve, 100));
    display.displayPartial(black, red, x, y, width, height);
    
    const refreshTime = isMock ? 200 : 1500;
    await new Promise(resolve => setTimeout(resolve, refreshTime));

    console.log(`局部更新 ${currentCardId} 完成`);
    
    sendAck(currentCardId, true);
    
    return true;
  } catch (error) {
    console.error('局部更新失败:', error);
    sendError(error.message, currentCardId);
    return false;
  } finally {
    isRefreshing = false;
    currentCardId = null;
    
    if (pendingQueue.length > 0) {
      const nextMessage = pendingQueue.shift();
      console.log('处理队列中的下一条消息');
      if (nextMessage.type === 'partial_update') {
        processPartialUpdate(nextMessage);
      } else {
        processCard(nextMessage);
      }
    }
  }
}

function sendAck(cardId, success) {
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify({
      type: 'ack',
      cardId,
      success,
      timestamp: Date.now()
    }));
  }
}

function sendError(message, cardId) {
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify({
      type: 'error',
      message,
      cardId,
      timestamp: Date.now()
    }));
  }
}

function sendStatus(extra = {}) {
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify({
      type: 'status',
      connected: true,
      isRefreshing,
      currentCardId,
      queueSize: pendingQueue.length,
      ...extra
    }));
  }
}

let heartbeatInterval = null;
let ws = null;

function connect() {
  console.log('连接服务器...');
  
  ws = new WebSocket(serverUrl, {
    handshakeTimeout: 10000,
    perMessageDeflate: false
  });

  ws.on('open', () => {
    console.log('已连接到服务器');
    reconnectDelay = 1000;
    pendingQueue = [];
    isRefreshing = false;
    
    sendStatus({ connected: true });
  });

  ws.on('ping', () => {
    if (ws.readyState === WebSocket.OPEN) {
      ws.pong();
    }
  });

  ws.on('message', async (data) => {
    try {
      const message = JSON.parse(data.toString());
      
      if (message.type === 'ping') {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'pong', timestamp: Date.now() }));
        }
        return;
      }

      if (message.type === 'card_update') {
        processCard(message);
      }

      if (message.type === 'partial_update') {
        processPartialUpdate(message);
      }
    } catch (error) {
      console.error('处理消息失败:', error);
      sendError('Invalid message format');
    }
  });

  ws.on('close', (code, reason) => {
    console.log(`连接断开 (${code}: ${reason})`);
    cleanup();
    scheduleReconnect();
  });

  ws.on('error', (error) => {
    console.error('WebSocket 错误:', error.message);
  });

  return ws;
}

function cleanup() {
  if (heartbeatInterval) {
    clearInterval(heartbeatInterval);
    heartbeatInterval = null;
  }
}

function scheduleReconnect() {
  console.log(`${reconnectDelay / 1000}秒后重连...`);
  setTimeout(() => {
    reconnectDelay = Math.min(reconnectDelay * 2, maxReconnectDelay);
    connect();
  }, reconnectDelay);
}

function gracefulShutdown() {
  console.log('\n正在退出...');
  cleanup();
  
  if (ws) {
    ws.close();
  }
  
  try {
    display.sleep();
  } catch (e) {
    console.error('休眠显示失败:', e);
  }
  
  process.exit(0);
}

process.on('SIGINT', gracefulShutdown);
process.on('SIGTERM', gracefulShutdown);

process.on('uncaughtException', (error) => {
  console.error('未捕获的异常:', error);
  isRefreshing = false;
  sendError(error.message);
});

process.on('unhandledRejection', (reason, promise) => {
  console.error('未处理的 Promise 拒绝:', reason);
  isRefreshing = false;
});

connect();
