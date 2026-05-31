import { useState, useEffect, useRef, useCallback } from 'react';
import { createWebSocket } from '../utils/api';
import type { WebSocketStatusMessage } from '../types';

interface UseWebSocketReturn {
  isConnected: boolean;
  deviceConnected: boolean;
  deviceBusy: boolean;
  queueSize: number;
  currentSending: boolean;
  currentIsPartial: boolean;
  lastError: string | null;
  reconnect: () => void;
}

export function useWebSocket(): UseWebSocketReturn {
  const [isConnected, setIsConnected] = useState(false);
  const [deviceConnected, setDeviceConnected] = useState(false);
  const [deviceBusy, setDeviceBusy] = useState(false);
  const [queueSize, setQueueSize] = useState(0);
  const [currentSending, setCurrentSending] = useState(false);
  const [currentIsPartial, setCurrentIsPartial] = useState(false);
  const [lastError, setLastError] = useState<string | null>(null);
  
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimeoutRef = useRef<number | null>(null);
  const reconnectAttemptsRef = useRef(0);

  const connect = useCallback(() => {
    try {
      setLastError(null);
      const ws = createWebSocket();
      wsRef.current = ws;

      ws.onopen = () => {
        setIsConnected(true);
        reconnectAttemptsRef.current = 0;
      };

      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data) as WebSocketStatusMessage;
          
          if (data.type === 'status') {
            setDeviceConnected(data.connected ?? false);
            setDeviceBusy(data.deviceBusy ?? false);
            setQueueSize(data.queueSize ?? 0);
            
            if (data.sending !== undefined) {
              setCurrentSending(data.sending);
            }
            
            if (data.isPartial !== undefined) {
              setCurrentIsPartial(data.isPartial);
            }
            
            if (data.error) {
              setLastError(data.error);
              setTimeout(() => setLastError(null), 5000);
            }
          }
        } catch (e) {
          console.error('WebSocket message error:', e);
        }
      };

      ws.onclose = () => {
        setIsConnected(false);
        setDeviceConnected(false);
        setDeviceBusy(false);
        setQueueSize(0);
        setCurrentSending(false);
        setCurrentIsPartial(false);
        
        if (!reconnectTimeoutRef.current) {
          const delay = Math.min(1000 * Math.pow(2, reconnectAttemptsRef.current), 30000);
          reconnectAttemptsRef.current++;
          
          reconnectTimeoutRef.current = window.setTimeout(() => {
            reconnectTimeoutRef.current = null;
            connect();
          }, delay);
        }
      };

      ws.onerror = () => {
        ws.close();
      };
    } catch (e) {
      console.error('WebSocket connection error:', e);
      setLastError('连接失败，正在重试...');
    }
  }, []);

  const reconnect = useCallback(() => {
    if (wsRef.current) {
      wsRef.current.close();
    }
    if (reconnectTimeoutRef.current) {
      clearTimeout(reconnectTimeoutRef.current);
      reconnectTimeoutRef.current = null;
    }
    reconnectAttemptsRef.current = 0;
    connect();
  }, [connect]);

  useEffect(() => {
    connect();

    return () => {
      if (wsRef.current) {
        wsRef.current.close();
      }
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
      }
    };
  }, [connect]);

  return {
    isConnected,
    deviceConnected,
    deviceBusy,
    queueSize,
    currentSending,
    currentIsPartial,
    lastError,
    reconnect,
  };
}
