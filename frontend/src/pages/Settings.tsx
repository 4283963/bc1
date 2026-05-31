import { ArrowLeft, Info, Monitor, Cpu } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useWebSocket } from '../hooks/useWebSocket';

export default function Settings() {
  const { deviceConnected } = useWebSocket();

  return (
    <div className="min-h-screen bg-ink-white paper-texture">
      <header className="px-6 pt-8 pb-4">
        <div className="flex items-center gap-4">
          <Link to="/" className="p-1 -ml-1 hover:bg-ink-black/5 rounded">
            <ArrowLeft className="w-6 h-6 text-ink-black" />
          </Link>
          <h1 className="font-serif text-xl font-bold text-ink-black">
            设置
          </h1>
        </div>
      </header>

      <main className="px-6 pb-8 space-y-6">
        <div className="bg-white rounded-xl overflow-hidden frame-shadow">
          <div className="p-4 border-b border-ink-border/20">
            <h2 className="font-serif text-sm font-semibold text-ink-black/60 mb-3">
              设备状态
            </h2>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className={`w-3 h-3 rounded-full ${deviceConnected ? 'bg-green-500' : 'bg-gray-400'}`} />
                <span className="font-hand text-ink-black">
                  {deviceConnected ? '墨水屏已连接' : '墨水屏未连接'}
                </span>
              </div>
            </div>
          </div>

          <div className="p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-ink-black/70 font-hand text-sm">屏幕分辨率</span>
              <span className="text-ink-black/50 font-hand text-sm">400 × 300</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-ink-black/70 font-hand text-sm">显示颜色</span>
              <div className="flex gap-1">
                <div className="w-4 h-4 rounded border border-ink-border bg-white" />
                <div className="w-4 h-4 rounded bg-ink-black" />
                <div className="w-4 h-4 rounded bg-ink-red" />
              </div>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-xl overflow-hidden frame-shadow">
          <div className="p-4 border-b border-ink-border/20">
            <h2 className="font-serif text-sm font-semibold text-ink-black/60 mb-1">
              关于
            </h2>
          </div>
          <div className="p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-ink-black/70 font-hand text-sm">版本</span>
              <span className="text-ink-black/50 font-hand text-sm">1.0.0</span>
            </div>
            <div className="pt-2">
              <p className="text-ink-black/50 font-hand text-xs leading-relaxed">
                桌面墨水屏相册
                <br />
                让每一天都值得被记录
              </p>
            </div>
          </div>
        </div>

        <div className="bg-ink-paper rounded-xl p-4 border border-ink-border/30">
          <div className="flex items-start gap-3">
            <Info className="w-5 h-5 text-ink-black/40 flex-shrink-0 mt-0.5" />
            <div className="text-xs text-ink-black/50 font-hand leading-relaxed">
              <p className="mb-2">使用提示：</p>
              <ul className="list-disc list-inside space-y-1">
                <li>确保手机和树莓派在同一 WiFi 下</li>
                <li>墨水屏刷新需要几秒钟，请耐心等待</li>
                <li>建议使用对比度较高的照片效果更好</li>
              </ul>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
