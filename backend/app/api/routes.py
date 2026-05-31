from fastapi import APIRouter, UploadFile, File, Form, HTTPException, WebSocket, WebSocketDisconnect
from fastapi.responses import FileResponse
import io
from typing import Optional

from ..image.processor import process_image, DISPLAY_WIDTH, DISPLAY_HEIGHT
from ..services import card_service
from ..websocket.manager import manager

router = APIRouter()


@router.post('/card')
async def create_card(
    image: UploadFile = File(...),
    text: Optional[str] = Form(None),
):
    if not image.content_type or not image.content_type.startswith('image/'):
        raise HTTPException(status_code=400, detail='请上传图片文件')
    
    image_data = await image.read()
    image_io = io.BytesIO(image_data)
    original_io = io.BytesIO(image_data)
    
    try:
        result = process_image(image_io, text or '')
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    
    card = card_service.create_card(original_io, text or '', result['preview'])
    
    message = {
        'type': 'card_update',
        'cardId': card['id'],
        'width': result['width'],
        'height': result['height'],
        'bitmap': result['bitmap'],
        'no_text_bitmap': result.get('no_text_bitmap', ''),
    }
    
    send_result = await manager.send_to_device(message)
    
    return {
        'cardId': card['id'],
        'previewUrl': f'/api/previews/{card["id"]}',
        'status': 'ready',
        'queued': send_result.get('queued', False),
        'position': send_result.get('position'),
        'queueSize': send_result.get('queueSize', 0),
        'isPartial': send_result.get('isPartial', False),
        'error': send_result.get('error'),
    }


@router.get('/cards')
async def list_cards():
    return card_service.list_cards()


@router.post('/cards/{card_id}/send')
async def send_card(card_id: str):
    card = card_service.get_card(card_id)
    if not card:
        raise HTTPException(status_code=404, detail='卡片不存在')
    
    preview_path = card['previewPath']
    with open(preview_path, 'rb') as f:
        image_io = io.BytesIO(f.read())
        result = process_image(image_io, card['text'])
    
    message = {
        'type': 'card_update',
        'cardId': card_id,
        'width': result['width'],
        'height': result['height'],
        'bitmap': result['bitmap'],
    }
    
    send_result = await manager.send_to_device(message)
    return {
        'success': send_result.get('success', False),
        'queued': send_result.get('queued', False),
        'position': send_result.get('position'),
        'queueSize': send_result.get('queueSize', 0),
        'error': send_result.get('error'),
    }


@router.get('/previews/{card_id}')
async def get_preview(card_id: str):
    path = card_service.get_preview_path(card_id)
    if not path:
        raise HTTPException(status_code=404, detail='预览图不存在')
    return FileResponse(path)


@router.get('/status')
async def get_status():
    return {
        'connected': manager.is_device_connected(),
        'deviceBusy': manager.is_device_busy(),
        'queueSize': manager.get_queue_size(),
        'currentCardId': manager.get_current_card_id(),
        'lastUpdate': manager.device_last_pong,
        'displayWidth': DISPLAY_WIDTH,
        'displayHeight': DISPLAY_HEIGHT,
    }


@router.websocket('/ws/device')
async def websocket_device(websocket: WebSocket):
    await manager.connect_device(websocket)
    try:
        while True:
            data = await websocket.receive_text()
            await manager.handle_device_message(data)
    except WebSocketDisconnect:
        manager.disconnect_device()


@router.websocket('/ws/frontend')
async def websocket_frontend(websocket: WebSocket):
    client_id = f'frontend_{id(websocket)}'
    await manager.connect_frontend(websocket, client_id)
    try:
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        manager.disconnect_frontend(client_id)
