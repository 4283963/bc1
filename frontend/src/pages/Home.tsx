import { useState, useRef, useCallback } from 'react';
import { 
  Camera, Send, Loader2, CheckCircle, Wifi, WifiOff, 
  Clock, AlertTriangle, RefreshCw, X 
} from 'lucide-react';
import { useWebSocket } from '../hooks/useWebSocket';
import { uploadCard, compressImage } from '../utils/api';
import type { CreateCardResponse } from '../types';

export default function Home() {
  const [image, setImage] = useState<string | null>(null);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [text, setText] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [queuePosition, setQueuePosition] = useState<number | null>(null);
  const [isPartialUpdate, setIsPartialUpdate] = useState(false);
  
  const fileInputRef = useRef<HTMLInputElement>(null);
  const isSubmittingRef = useRef(false);

  const { 
    deviceConnected, 
    deviceBusy, 
    queueSize, 
    currentSending,
    currentIsPartial,
    lastError,
    reconnect 
  } = useWebSocket();

  const handleImageSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setError('请选择图片文件');
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      setError('图片大小不能超过 10MB');
      return;
    }

    setError(null);
    setImageFile(file);
    setPreviewUrl(null);
    setSuccess(false);

    const reader = new FileReader();
    reader.onload = (event) => {
      setImage(event.target?.result as string);
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = useCallback(async () => {
    if (isSubmittingRef.current) {
      return;
    }

    if (!imageFile) {
      setError('请选择一张照片');
      return;
    }

    if (!deviceConnected) {
      setError('墨水屏未连接，请检查设备');
      return;
    }

    if (queueSize >= 5) {
      setError('队列已满，请稍后再试');
      return;
    }

    isSubmittingRef.current = true;
    setIsProcessing(true);
    setIsUploading(false);
    setError(null);
    setSuccess(false);
    setQueuePosition(null);

    try {
      const compressedBlob = await compressImage(imageFile);
      const compressedFile = new File([compressedBlob], imageFile.name, {
        type: 'image/jpeg',
      });

      setIsProcessing(false);
      setIsUploading(true);

      const result = (await uploadCard(compressedFile, text)) as CreateCardResponse;
      
      setPreviewUrl(result.previewUrl);
      setIsPartialUpdate(result.isPartial);
      
      if (result.error) {
        setError(result.error);
      } else if (result.queued) {
        setQueuePosition(result.position ?? 1);
        setSuccess(true);
        
        setTimeout(() => {
          setSuccess(false);
          setQueuePosition(null);
          setIsPartialUpdate(false);
        }, 4000);
      }

    } catch (e) {
      setError(e instanceof Error ? e.message : '发送失败');
    } finally {
      setIsProcessing(false);
      setIsUploading(false);
      isSubmittingRef.current = false;
    }
  }, [imageFile, text, deviceConnected, queueSize]);

  const resetForm = useCallback(() => {
    setImage(null);
    setImageFile(null);
    setText('');
    setPreviewUrl(null);
    setSuccess(false);
    setError(null);
    setQueuePosition(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }, []);

  const isButtonDisabled = isProcessing || isUploading || !imageFile || !deviceConnected || queueSize >= 5;

  const getButtonText = () => {
    if (isProcessing) return '处理图片...';
    if (isUploading) return '上传中...';
    if (deviceBusy && queueSize > 0) return `等待中 (${queueSize})`;
    if (currentSending) return currentIsPartial ? '局部更新中...' : '屏幕刷新中...';
    if (!deviceConnected) return '设备未连接';
    if (queueSize >= 5) return '队列已满';
    return '发送到桌面';
  };

  return (
    <div className="min-h-screen bg-ink-white paper-texture">
      <header className="px-6 pt-8 pb-4">
        <div className="flex items-center justify-between">
          <div className="overflow-hidden">
            <h1 className="font-serif text-2xl font-bold text-ink-black tracking-wide animate-typing whitespace-nowrap">
              今日桌面
            </h1>
            <p className="text-sm text-ink-black/60 mt-1 font-hand">
              给今天拍张照吧
            </p>
          </div>
          <div className="flex items-center gap-2">
            {deviceConnected ? (
              <div className="flex items-center gap-1.5 text-xs text-green-600 font-hand">
                <Wifi className="w-5 h-5" />
                <span>已连接</span>
              </div>
            ) : (
              <button
                onClick={reconnect}
                className="flex items-center gap-1.5 text-xs text-ink-black/40 font-hand hover:text-ink-red transition-colors"
              >
                <WifiOff className="w-5 h-5" />
                <span>重连</span>
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="px-6 pb-8">
        {(deviceBusy || queueSize > 0) && (
          <div className="mb-4 p-3 rounded-lg bg-amber-50 border border-amber-200 animate-fade-in">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-amber-600" />
                <span className="text-sm text-amber-700 font-hand">
                  {currentSending 
                    ? '墨水屏正在刷新...' 
                    : queueSize > 0 
                      ? `队列中还有 ${queueSize} 张卡片`
                      : '设备忙，请稍候'
                  }
                </span>
              </div>
              {queuePosition && (
                <span className="text-sm text-amber-600 font-hand">
                  第 {queuePosition} 位
                </span>
              )}
            </div>
          </div>
        )}

        {lastError && (
          <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 animate-fade-in">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-red-600" />
                <span className="text-sm text-red-700 font-hand">{lastError}</span>
              </div>
              <button onClick={() => reconnect()} className="text-red-500 hover:text-red-700">
                <RefreshCw className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        <div className="mb-6">
          <label className="block">
            <div
              className={`
                aspect-[4/3] bg-ink-paper rounded-lg border-2 border-dashed
                flex flex-col items-center justify-center cursor-pointer
                transition-all duration-300 frame-shadow overflow-hidden relative
                ${image ? 'border-ink-border' : 'border-ink-border/50 hover:border-ink-red'}
                ${isProcessing || isUploading ? 'opacity-70 pointer-events-none' : ''}
              `}
              onClick={() => !isProcessing && !isUploading && fileInputRef.current?.click()}
            >
              {image ? (
                <div className="relative w-full h-full">
                  <img
                    src={image}
                    alt="预览"
                    className="w-full h-full object-cover"
                  />
                  {previewUrl && (
                    <div className="absolute inset-0 flex items-center justify-center bg-black/40 backdrop-blur-sm">
                      <div className="relative">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setPreviewUrl(null);
                          }}
                          className="absolute -top-2 -right-2 w-6 h-6 bg-white rounded-full flex items-center justify-center shadow-lg z-10"
                        >
                          <X className="w-4 h-4 text-ink-black" />
                        </button>
                        <img
                          src={previewUrl}
                          alt="处理后预览"
                          className="w-64 h-48 object-contain rounded-lg shadow-2xl ink-preview"
                        />
                        <p className="text-center text-white text-xs font-hand mt-2">
                          墨水屏预览效果
                        </p>
                      </div>
                    </div>
                  )}
                  {(isProcessing || isUploading) && (
                    <div className="absolute inset-0 bg-black/30 flex items-center justify-center">
                      <div className="text-center text-white">
                        <Loader2 className="w-8 h-8 animate-spin mx-auto mb-2" />
                        <p className="font-hand text-sm">
                          {isProcessing ? '正在处理图片...' : '正在上传...'}
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="text-center animate-pulse-soft">
                  <Camera className="w-12 h-12 text-ink-black/40 mx-auto mb-2" />
                  <p className="text-ink-black/60 font-hand">点击选择照片</p>
                  <p className="text-ink-black/40 font-hand text-xs mt-1">支持 JPG、PNG 格式</p>
                </div>
              )}
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleImageSelect}
            />
          </label>
        </div>

        <div className="mb-6">
          <label className="block mb-2">
            <span className="text-ink-black/80 font-serif text-sm">今日心情</span>
          </label>
          <div className="relative">
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value.slice(0, 50))}
              placeholder="写下今天的一句话..."
              rows={4}
              disabled={isProcessing || isUploading}
              className="
                w-full px-4 py-2 rounded-lg border border-ink-border
                bg-ink-paper text-ink-black placeholder-ink-black/40
                focus:outline-none focus:border-ink-red/50 font-hand
                textarea-paper resize-none
                disabled:opacity-50 disabled:cursor-not-allowed
              "
              style={{ paddingTop: '6px' }}
            />
            <div className={`absolute bottom-2 right-3 text-xs font-hand ${
              text.length >= 45 ? 'text-ink-red' : 'text-ink-black/40'
            }`}>
              {text.length}/50
            </div>
          </div>
        </div>

        {error && (
          <div className="mb-4 p-3 rounded-lg bg-red-50 text-red-600 text-sm font-hand animate-fade-in flex items-center justify-between">
            <span>{error}</span>
            <button onClick={() => setError(null)}>
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {success && (
          <div className="mb-4 p-3 rounded-lg bg-green-50 text-green-700 text-sm font-hand flex items-center gap-2 animate-fade-in">
            <CheckCircle className="w-4 h-4" />
            {queuePosition ? (
              <span>已加入队列{isPartialUpdate ? '（无感更新）' : ''}，当前第 {queuePosition} 位</span>
            ) : (
              <span>已送达桌面{isPartialUpdate ? '（无感局部更新）' : ''}！</span>
            )}
          </div>
        )}

        <div className="flex gap-3">
          <button
            onClick={resetForm}
            disabled={isProcessing || isUploading}
            className="
              flex-1 py-3 px-4 rounded-lg border border-ink-border
              text-ink-black/70 font-serif text-sm
              hover:bg-ink-black/5 transition-colors btn-press
              disabled:opacity-50 disabled:cursor-not-allowed
            "
          >
            重置
          </button>
          <button
            onClick={handleSubmit}
            disabled={isButtonDisabled}
            className="
              flex-1 py-3 px-4 rounded-lg bg-ink-red text-white
              font-serif text-sm flex items-center justify-center gap-2
              hover:bg-ink-red/90 transition-all btn-press
              disabled:opacity-50 disabled:cursor-not-allowed
            "
          >
            {(isProcessing || isUploading || currentSending) ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                {getButtonText()}
              </>
            ) : (
              <>
                <Send className="w-4 h-4" />
                {getButtonText()}
              </>
            )}
          </button>
        </div>

        <div className="mt-8 pt-6 border-t border-ink-border/30">
          <p className="text-xs text-ink-black/40 text-center font-hand">
            照片将被处理为黑白红三色的复古风格
          </p>
          <div className="flex justify-center gap-2 mt-2">
            <div className="w-6 h-6 rounded-full bg-white border border-ink-border" />
            <div className="w-6 h-6 rounded-full bg-ink-black" />
            <div className="w-6 h-6 rounded-full bg-ink-red" />
          </div>
        </div>
      </main>
    </div>
  );
}
