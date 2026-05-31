from typing import Dict, Optional, List, Deque, Tuple
from fastapi import WebSocket
from collections import deque
import asyncio
import json
import time
import logging
import hashlib

from app.image.processor import is_only_text_changed, extract_region_bitmap, DISPLAY_WIDTH, DISPLAY_HEIGHT

logger = logging.getLogger(__name__)


class ConnectionManager:
    def __init__(self):
        self.device_connection: Optional[WebSocket] = None
        self.device_last_ping: float = 0
        self.device_last_pong: float = 0
        self.frontend_connections: Dict[str, WebSocket] = {}
        
        self._send_queue: Deque[dict] = deque()
        self._send_lock = asyncio.Lock()
        self._is_sending = False
        self._device_busy = False
        self._current_card_id: Optional[str] = None
        self._current_bitmap: Optional[str] = None
        
        self._heartbeat_task: Optional[asyncio.Task] = None
        self._queue_task: Optional[asyncio.Task] = None

    async def connect_device(self, websocket: WebSocket):
        await websocket.accept()
        
        self.device_connection = websocket
        self.device_last_ping = time.time()
        self.device_last_pong = time.time()
        self._device_busy = False
        self._send_queue.clear()
        
        self._start_heartbeat()
        self._start_queue_processor()
        
        logger.info('Device connected')
        await self._broadcast_status()

    def disconnect_device(self):
        logger.info('Device disconnected')
        self.device_connection = None
        self._device_busy = False
        self._current_card_id = None
        
        if self._heartbeat_task:
            self._heartbeat_task.cancel()
            self._heartbeat_task = None
        if self._queue_task:
            self._queue_task.cancel()
            self._queue_task = None
        
        asyncio.create_task(self._broadcast_status())

    async def connect_frontend(self, websocket: WebSocket, client_id: str):
        await websocket.accept()
        self.frontend_connections[client_id] = websocket
        
        await websocket.send_json({
            'type': 'status',
            'connected': self.is_device_connected(),
            'deviceBusy': self._device_busy,
            'queueSize': len(self._send_queue),
        })
        
        logger.info(f'Frontend connected: {client_id}')

    def disconnect_frontend(self, client_id: str):
        if client_id in self.frontend_connections:
            del self.frontend_connections[client_id]
            logger.info(f'Frontend disconnected: {client_id}')

    def _start_heartbeat(self):
        async def heartbeat():
            while self.device_connection:
                try:
                    await asyncio.sleep(10)
                    if not self.device_connection:
                        break
                    
                    ping_time = time.time()
                    if ping_time - self.device_last_pong > 30:
                        logger.warning('Device heartbeat timeout, disconnecting')
                        await self.device_connection.close()
                        self.disconnect_device()
                        break
                    
                    await self.device_connection.send_json({
                        'type': 'ping',
                        'timestamp': ping_time
                    })
                    self.device_last_ping = ping_time
                    
                except asyncio.CancelledError:
                    break
                except Exception as e:
                    logger.error(f'Heartbeat error: {e}')
                    self.disconnect_device()
                    break
        
        self._heartbeat_task = asyncio.create_task(heartbeat())

    def _start_queue_processor(self):
        async def process_queue():
            while self.device_connection:
                try:
                    if not self._send_queue or self._device_busy:
                        await asyncio.sleep(0.1)
                        continue
                    
                    async with self._send_lock:
                        if not self._send_queue or self._device_busy:
                            continue
                        
                        message = self._send_queue.popleft()
                        self._is_sending = True
                        self._device_busy = True
                        self._current_card_id = message.get('cardId')
                        
                        is_partial = message.get('isPartial', False)
                        
                        try:
                            if is_partial:
                                logger.info(f'Sending partial update to device: {self._current_card_id}')
                            else:
                                logger.info(f'Sending card to device: {self._current_card_id}')
                            
                            await self.device_connection.send_json(message)
                            
                            await self._broadcast_status({
                                'sending': True,
                                'cardId': self._current_card_id,
                                'queueSize': len(self._send_queue),
                                'isPartial': is_partial,
                            })
                            
                            success = await self._wait_for_ack(self._current_card_id, timeout=15)
                            
                            if success:
                                logger.info(f'Card {self._current_card_id} acknowledged by device')
                                
                                if not is_partial and 'full_bitmap' in message:
                                    self._current_bitmap = message['full_bitmap']
                                    logger.debug(f'Updated current bitmap for card: {self._current_card_id}')
                                
                                await self._broadcast_status({
                                    'sending': False,
                                    'success': True,
                                    'cardId': self._current_card_id,
                                    'queueSize': len(self._send_queue),
                                    'isPartial': is_partial,
                                })
                            else:
                                logger.warning(f'Card {self._current_card_id} timeout')
                                await self._broadcast_status({
                                    'sending': False,
                                    'success': False,
                                    'error': 'Device timeout',
                                    'cardId': self._current_card_id,
                                    'queueSize': len(self._send_queue),
                                })
                            
                        except Exception as e:
                            logger.error(f'Error sending to device: {e}')
                            self.disconnect_device()
                            break
                        finally:
                            self._is_sending = False
                            self._device_busy = False
                            self._current_card_id = None
                            
                except asyncio.CancelledError:
                    break
                except Exception as e:
                    logger.error(f'Queue processor error: {e}')
                    await asyncio.sleep(1)
        
        self._queue_task = asyncio.create_task(process_queue())

    async def _wait_for_ack(self, card_id: str, timeout: int = 15) -> bool:
        start_time = time.time()
        while time.time() - start_time < timeout:
            if not self._device_busy:
                return True
            await asyncio.sleep(0.1)
        return False

    async def _broadcast_status(self, extra: Optional[dict] = None):
        status = {
            'type': 'status',
            'connected': self.is_device_connected(),
            'deviceBusy': self._device_busy,
            'queueSize': len(self._send_queue),
        }
        if extra:
            status.update(extra)
        
        disconnected_clients: List[str] = []
        for client_id, ws in self.frontend_connections.items():
            try:
                await ws.send_json(status)
            except Exception as e:
                logger.warning(f'Failed to send to frontend {client_id}: {e}')
                disconnected_clients.append(client_id)
        
        for client_id in disconnected_clients:
            self.disconnect_frontend(client_id)

    def _try_optimize_for_partial_update(self, message: dict) -> Tuple[dict, bool]:
        if message.get('type') != 'card_update':
            return message, False
        
        new_bitmap = message.get('bitmap')
        if not new_bitmap or not self._current_bitmap:
            return message, False
        
        try:
            is_partial, region = is_only_text_changed(
                self._current_bitmap,
                new_bitmap,
                DISPLAY_WIDTH,
                DISPLAY_HEIGHT
            )
            
            if is_partial and region:
                region_data = extract_region_bitmap(
                    new_bitmap,
                    region,
                    DISPLAY_WIDTH,
                    DISPLAY_HEIGHT
                )
                
                partial_message = {
                    'type': 'partial_update',
                    'cardId': message.get('cardId'),
                    'x': region_data['x'],
                    'y': region_data['y'],
                    'width': region_data['width'],
                    'height': region_data['height'],
                    'bitmap': region_data['bitmap'],
                    'checksum': hashlib.md5(region_data['bitmap'].encode('ascii')).hexdigest(),
                    'isPartial': True,
                }
                
                logger.info(f'Optimized card {message.get("cardId")} for partial refresh')
                return partial_message, True
                
        except Exception as e:
            logger.warning(f'Partial update optimization failed: {e}')
        
        return message, False

    async def queue_message(self, message: dict) -> dict:
        if not self.is_device_connected():
            return {
                'queued': False,
                'success': False,
                'error': 'Device not connected',
            }
        
        max_queue_size = 5
        if len(self._send_queue) >= max_queue_size:
            return {
                'queued': False,
                'success': False,
                'error': 'Queue is full. Please wait and try again.',
            }
        
        is_partial = False
        if message.get('type') == 'card_update' and 'bitmap' in message:
            bitmap = message['bitmap']
            checksum = hashlib.md5(bitmap.encode('ascii')).hexdigest()
            message['checksum'] = checksum
            message['full_bitmap'] = bitmap
            
            optimized_message, is_partial = self._try_optimize_for_partial_update(message)
            if is_partial:
                optimized_message['full_bitmap'] = bitmap
                message = optimized_message
        
        position = len(self._send_queue) + 1
        self._send_queue.append(message)
        
        await self._broadcast_status({
            'queueSize': len(self._send_queue),
            'newItem': message.get('cardId'),
            'position': position,
            'isPartial': is_partial,
        })
        
        return {
            'queued': True,
            'success': True,
            'position': position,
            'queueSize': len(self._send_queue),
            'isPartial': is_partial,
        }

    async def send_to_device(self, message: dict) -> dict:
        return await self.queue_message(message)

    async def handle_device_message(self, message: str):
        try:
            data = json.loads(message)
            msg_type = data.get('type')
            
            if msg_type == 'pong':
                self.device_last_pong = time.time()
                
            elif msg_type == 'status':
                if data.get('refreshComplete'):
                    self._device_busy = False
                    completed_card_id = data.get('cardId')
                    logger.info(f'Device completed refresh: {completed_card_id}')
                    
                await self._broadcast_status(data)
                
            elif msg_type == 'ack':
                self._device_busy = False
                card_id = data.get('cardId')
                logger.info(f'Device acknowledged card: {card_id}')
                
            elif msg_type == 'error':
                logger.error(f'Device error: {data.get("message")}')
                self._device_busy = False
                await self._broadcast_status({
                    'error': data.get('message'),
                })
                
        except json.JSONDecodeError:
            logger.error('Invalid JSON from device')
        except Exception as e:
            logger.error(f'Error handling device message: {e}')

    def is_device_connected(self) -> bool:
        return self.device_connection is not None

    def is_device_busy(self) -> bool:
        return self._device_busy

    def get_queue_size(self) -> int:
        return len(self._send_queue)

    def get_current_card_id(self) -> Optional[str]:
        return self._current_card_id


manager = ConnectionManager()
