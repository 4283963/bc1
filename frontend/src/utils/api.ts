const API_BASE = '/api';

export async function uploadCard(image: File, text: string) {
  const formData = new FormData();
  formData.append('image', image);
  formData.append('text', text);

  const response = await fetch(`${API_BASE}/card`, {
    method: 'POST',
    body: formData,
  });

  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.detail || '上传失败');
  }

  return response.json();
}

export async function getCards() {
  const response = await fetch(`${API_BASE}/cards`);
  if (!response.ok) {
    throw new Error('获取历史记录失败');
  }
  return response.json();
}

export async function resendCard(cardId: string) {
  const response = await fetch(`${API_BASE}/cards/${cardId}/send`, {
    method: 'POST',
  });
  if (!response.ok) {
    throw new Error('重新发送失败');
  }
  return response.json();
}

export async function getDeviceStatus() {
  const response = await fetch(`${API_BASE}/status`);
  if (!response.ok) {
    throw new Error('获取设备状态失败');
  }
  return response.json();
}

export function createWebSocket(): WebSocket {
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  const wsUrl = `${protocol}//${window.location.host}/api/ws/frontend`;
  return new WebSocket(wsUrl);
}

export function compressImage(file: File, maxWidth = 1200): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        let width = img.width;
        let height = img.height;

        if (width > maxWidth) {
          height = (maxWidth * height) / width;
          width = maxWidth;
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;

        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas not supported'));
          return;
        }

        ctx.drawImage(img, 0, 0, width, height);
        canvas.toBlob(
          (blob) => {
            if (blob) {
              resolve(blob);
            } else {
              reject(new Error('压缩失败'));
            }
          },
          'image/jpeg',
          0.85
        );
      };
      img.onerror = () => reject(new Error('图片加载失败'));
      img.src = e.target?.result as string;
    };
    reader.onerror = () => reject(new Error('文件读取失败'));
    reader.readAsDataURL(file);
  });
}
