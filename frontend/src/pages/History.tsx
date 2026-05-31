import { useState, useEffect } from 'react';
import { Repeat2, Trash2, Clock, ArrowLeft } from 'lucide-react';
import { Link } from 'react-router-dom';
import { getCards, resendCard } from '../utils/api';
import type { Card } from '../types';

export default function History() {
  const [cards, setCards] = useState<Card[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [sendingId, setSendingId] = useState<string | null>(null);
  const [successId, setSuccessId] = useState<string | null>(null);

  useEffect(() => {
    loadCards();
  }, []);

  const loadCards = async () => {
    try {
      const data = await getCards();
      setCards(data);
    } catch (e) {
      console.error('加载历史记录失败:', e);
    } finally {
      setIsLoading(false);
    }
  };

  const handleResend = async (cardId: string) => {
    setSendingId(cardId);
    try {
      await resendCard(cardId);
      setSuccessId(cardId);
      setTimeout(() => setSuccessId(null), 2000);
    } catch (e) {
      console.error('重新发送失败:', e);
    } finally {
      setSendingId(null);
    }
  };

  const formatDate = (timestamp: number) => {
    const date = new Date(timestamp);
    const now = new Date();
    const diff = now.getTime() - date.getTime();
    const days = Math.floor(diff / (1000 * 60 * 60 * 24));

    if (days === 0) {
      return `今天 ${date.getHours().toString().padStart(2, '0')}:${date.getMinutes().toString().padStart(2, '0')}`;
    } else if (days === 1) {
      return `昨天 ${date.getHours().toString().padStart(2, '0')}:${date.getMinutes().toString().padStart(2, '0')}`;
    } else if (days < 7) {
      return `${days}天前`;
    } else {
      return `${date.getMonth() + 1}月${date.getDate()}日`;
    }
  };

  return (
    <div className="min-h-screen bg-ink-white paper-texture">
      <header className="px-6 pt-8 pb-4">
        <div className="flex items-center gap-4">
          <Link to="/" className="p-1 -ml-1 hover:bg-ink-black/5 rounded">
            <ArrowLeft className="w-6 h-6 text-ink-black" />
          </Link>
          <div>
            <h1 className="font-serif text-xl font-bold text-ink-black">
              历史记录
            </h1>
            <p className="text-sm text-ink-black/60 font-hand">
              共 {cards.length} 张卡片
            </p>
          </div>
        </div>
      </header>

      <main className="px-6 pb-8">
        {isLoading ? (
          <div className="flex items-center justify-center py-20">
            <Clock className="w-8 h-8 text-ink-black/30 animate-spin" />
          </div>
        ) : cards.length === 0 ? (
          <div className="text-center py-20">
            <div className="w-20 h-20 mx-auto mb-4 rounded-full bg-ink-paper flex items-center justify-center">
              <Clock className="w-10 h-10 text-ink-black/30" />
            </div>
            <p className="text-ink-black/60 font-hand">还没有卡片哦</p>
            <Link
              to="/"
              className="inline-block mt-4 text-ink-red font-hand text-sm hover:underline"
            >
              去制作第一张 →
            </Link>
          </div>
        ) : (
          <div className="space-y-4">
            {cards.map((card, index) => (
              <div
                key={card.id}
                className={`
                  bg-white rounded-xl overflow-hidden polaroid-shadow
                  transition-all duration-300
                  animate-slide-up
                `}
                style={{ animationDelay: `${index * 50}ms` }}
              >
                <div className="aspect-[4/3] bg-ink-paper overflow-hidden">
                  <img
                    src={card.previewUrl}
                    alt={card.text || '卡片预览'}
                    className="w-full h-full object-cover ink-preview"
                  />
                </div>
                <div className="p-4">
                  <p className="font-hand text-ink-black text-sm line-clamp-2 mb-3">
                    {card.text || '（无文字）'}
                  </p>
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-ink-black/50 font-hand">
                      {formatDate(card.createdAt)}
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => handleResend(card.id)}
                        disabled={sendingId === card.id}
                        className={`
                          flex items-center gap-1 px-3 py-1.5 rounded-lg text-sm
                          transition-all btn-press
                          ${successId === card.id
                            ? 'bg-green-100 text-green-700'
                            : 'bg-ink-paper text-ink-black/70 hover:bg-ink-red hover:text-white'
                          }
                          disabled:opacity-50
                        `}
                      >
                        {sendingId === card.id ? (
                          <Clock className="w-4 h-4 animate-spin" />
                        ) : successId === card.id ? (
                          '已发送'
                        ) : (
                          <>
                            <Repeat2 className="w-4 h-4" />
                            再发一次
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
