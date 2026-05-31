import os
import json
import uuid
import time
from typing import List, Dict, Optional

STORAGE_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(__file__))), 'storage')
CARDS_FILE = os.path.join(STORAGE_DIR, 'cards.json')
ORIGINALS_DIR = os.path.join(STORAGE_DIR, 'originals')
PREVIEWS_DIR = os.path.join(STORAGE_DIR, 'previews')


def _ensure_storage():
    os.makedirs(STORAGE_DIR, exist_ok=True)
    os.makedirs(ORIGINALS_DIR, exist_ok=True)
    os.makedirs(PREVIEWS_DIR, exist_ok=True)
    if not os.path.exists(CARDS_FILE):
        with open(CARDS_FILE, 'w') as f:
            json.dump([], f)


def _load_cards() -> List[Dict]:
    _ensure_storage()
    try:
        with open(CARDS_FILE, 'r') as f:
            return json.load(f)
    except Exception:
        return []


def _save_cards(cards: List[Dict]):
    _ensure_storage()
    with open(CARDS_FILE, 'w') as f:
        json.dump(cards, f, ensure_ascii=False, indent=2)


def create_card(image_data, text: str, preview_image) -> Dict:
    _ensure_storage()
    
    card_id = str(uuid.uuid4())
    created_at = int(time.time() * 1000)
    
    original_path = os.path.join(ORIGINALS_DIR, f'{card_id}.jpg')
    preview_path = os.path.join(PREVIEWS_DIR, f'{card_id}.png')
    
    image_data.seek(0)
    with open(original_path, 'wb') as f:
        f.write(image_data.read())
    
    with open(preview_path, 'wb') as f:
        f.write(preview_image.read())
    
    card = {
        'id': card_id,
        'text': text,
        'createdAt': created_at,
        'originalPath': original_path,
        'previewPath': preview_path,
    }
    
    cards = _load_cards()
    cards.insert(0, card)
    if len(cards) > 50:
        cards = cards[:50]
    _save_cards(cards)
    
    return card


def get_card(card_id: str) -> Optional[Dict]:
    cards = _load_cards()
    for card in cards:
        if card['id'] == card_id:
            return card
    return None


def list_cards() -> List[Dict]:
    cards = _load_cards()
    return [
        {
            'id': card['id'],
            'text': card['text'],
            'createdAt': card['createdAt'],
            'previewUrl': f'/api/previews/{card["id"]}',
        }
        for card in cards
    ]


def get_preview_path(card_id: str) -> Optional[str]:
    card = get_card(card_id)
    if card:
        return card['previewPath']
    return None
