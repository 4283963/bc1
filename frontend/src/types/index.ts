export interface Card {
  id: string;
  text: string;
  createdAt: number;
  previewUrl: string;
}

export interface CreateCardResponse {
  cardId: string;
  previewUrl: string;
  status: 'processing' | 'ready';
  queued: boolean;
  position?: number;
  queueSize: number;
  isPartial: boolean;
  error?: string;
}

export interface DeviceStatus {
  connected: boolean;
  deviceBusy: boolean;
  queueSize: number;
  currentCardId?: string;
  lastUpdate: number;
  displayWidth: number;
  displayHeight: number;
}

export interface WebSocketStatusMessage {
  type: 'status';
  connected: boolean;
  deviceBusy?: boolean;
  queueSize?: number;
  sending?: boolean;
  success?: boolean;
  error?: string;
  cardId?: string;
  position?: number;
  isPartial?: boolean;
}

export interface WebSocketMessage {
  type: 'status' | 'card_update';
  connected?: boolean;
  deviceBusy?: boolean;
  queueSize?: number;
  sending?: boolean;
  success?: boolean;
  error?: string;
  cardId?: string;
}
