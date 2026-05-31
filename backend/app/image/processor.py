import numpy as np
from PIL import Image, ImageDraw, ImageFont
import os
import base64
import hashlib
import io

DISPLAY_WIDTH = 400
DISPLAY_HEIGHT = 300

COLOR_WHITE = (255, 255, 255)
COLOR_BLACK = (0, 0, 0)
COLOR_RED = (179, 60, 60)

PALETTE = [
    COLOR_WHITE,
    COLOR_BLACK,
    COLOR_RED,
]

FONT_PATHS = [
    os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(__file__))), 'fonts', 'ZCOOLKuaiLe-Regular.ttf'),
    '/usr/share/fonts/truetype/droid/DroidSansFallbackFull.ttf',
]

TEXT_AREA_X1 = DISPLAY_WIDTH - 200
TEXT_AREA_Y1 = DISPLAY_HEIGHT - 80
TEXT_AREA_X2 = DISPLAY_WIDTH - 15
TEXT_AREA_Y2 = DISPLAY_HEIGHT - 15


def calculate_image_hash(image_data):
    if hasattr(image_data, 'read'):
        image_data.seek(0)
        data = image_data.read()
    else:
        data = image_data
    return hashlib.md5(data).hexdigest()


def calculate_phash(image):
    small = image.resize((32, 32), Image.Resampling.LANCZOS).convert('L')
    pixels = np.array(small)
    dct = np.fft.dct(np.fft.dct(pixels, axis=0), axis=1)
    dct_low = dct[:8, :8]
    avg = np.mean(dct_low)
    diff = dct_low > avg
    hash_value = 0
    for i, v in enumerate(diff.flatten()):
        if v:
            hash_value |= 1 << i
    return hash_value


def hamming_distance(hash1, hash2):
    return bin(hash1 ^ hash2).count('1')


def images_are_similar(image_data1, image_data2, threshold=5):
    try:
        img1 = Image.open(image_data1).convert('RGB')
        img2 = Image.open(image_data2).convert('RGB')
        
        hash1 = calculate_phash(img1)
        hash2 = calculate_phash(img2)
        
        return hamming_distance(hash1, hash2) <= threshold
    except Exception:
        return False


def get_text_region():
    return (TEXT_AREA_X1, TEXT_AREA_Y1, TEXT_AREA_X2, TEXT_AREA_Y2)


def is_only_text_changed(old_bitmap_b64, new_bitmap_b64, width, height):
    old_buffer = base64.b64decode(old_bitmap_b64)
    new_buffer = base64.b64decode(new_bitmap_b64)
    
    text_x1, text_y1, text_x2, text_y2 = get_text_region()
    
    for y in range(height):
        for x in range(width):
            pixel_index = y * width + x
            byte_pos = pixel_index // 4
            bit_pos = 6 - (pixel_index % 4) * 2
            
            old_code = (old_buffer[byte_pos] >> bit_pos) & 0x03
            new_code = (new_buffer[byte_pos] >> bit_pos) & 0x03
            
            if old_code != new_code:
                in_text_area = (text_x1 <= x <= text_x2) and (text_y1 <= y <= text_y2)
                if not in_text_area:
                    return False, None
    
    return True, get_text_region()


def extract_region_bitmap(full_bitmap_b64, region, full_width, full_height):
    x1, y1, x2, y2 = region
    width = x2 - x1 + 1
    height = y2 - y1 + 1
    
    full_buffer = base64.b64decode(full_bitmap_b64)
    region_codes = []
    
    for y in range(y1, y2 + 1):
        for x in range(x1, x2 + 1):
            pixel_index = y * full_width + x
            byte_pos = pixel_index // 4
            bit_pos = 6 - (pixel_index % 4) * 2
            code = (full_buffer[byte_pos] >> bit_pos) & 0x03
            region_codes.append(code)
    
    region_bytes = []
    for i in range(0, len(region_codes), 4):
        byte = 0
        for j in range(4):
            if i + j < len(region_codes):
                code = region_codes[i + j]
            else:
                code = 0
            byte |= (code << (6 - j * 2))
        region_bytes.append(byte)
    
    return {
        'x': x1,
        'y': y1,
        'width': width,
        'height': height,
        'bitmap': base64.b64encode(bytes(region_bytes)).decode('ascii')
    }


def color_distance(c1, c2):
    return np.sqrt(
        (c1[0] - c2[0]) ** 2 +
        (c1[1] - c2[1]) ** 2 +
        (c1[2] - c2[2]) ** 2
    )


def find_closest_color(pixel):
    min_dist = float('inf')
    closest_idx = 0
    for i, color in enumerate(PALETTE):
        dist = color_distance(pixel, color)
        if dist < min_dist:
            min_dist = dist
            closest_idx = i
    return closest_idx


def floyd_steinberg_dither(image):
    img_array = np.array(image, dtype=np.float64)
    height, width = img_array.shape[:2]
    
    for y in range(height):
        for x in range(width):
            old_pixel = img_array[y, x]
            closest_idx = find_closest_color(old_pixel)
            new_pixel = np.array(PALETTE[closest_idx], dtype=np.float64)
            
            quant_error = old_pixel - new_pixel
            img_array[y, x] = new_pixel
            
            if x + 1 < width:
                img_array[y, x + 1] += quant_error * 7 / 16
            if y + 1 < height:
                if x - 1 >= 0:
                    img_array[y + 1, x - 1] += quant_error * 3 / 16
                img_array[y + 1, x] += quant_error * 5 / 16
                if x + 1 < width:
                    img_array[y + 1, x + 1] += quant_error * 1 / 16
    
    return Image.fromarray(img_array.astype(np.uint8))


def adjust_brightness_contrast(image, brightness=0, contrast=0):
    img_array = np.array(image, dtype=np.int16)
    
    img_array = img_array * (1 + contrast / 100) + brightness
    
    img_array = np.clip(img_array, 0, 255)
    return Image.fromarray(img_array.astype(np.uint8))


def load_font(size):
    for font_path in FONT_PATHS:
        if os.path.exists(font_path):
            try:
                return ImageFont.truetype(font_path, size)
            except:
                continue
    return ImageFont.load_default()


def wrap_text(text, font, max_width, draw):
    lines = []
    current_line = ''
    
    for char in text:
        test_line = current_line + char
        bbox = draw.textbbox((0, 0), test_line, font=font)
        width = bbox[2] - bbox[0]
        
        if width <= max_width:
            current_line = test_line
        else:
            if current_line:
                lines.append(current_line)
            current_line = char
    
    if current_line:
        lines.append(current_line)
    
    return lines[:2]


def add_text_overlay(image, text):
    draw = ImageDraw.Draw(image)
    font = load_font(20)
    
    max_width = DISPLAY_WIDTH - 40
    lines = wrap_text(text, font, max_width, draw)
    
    padding = 15
    line_height = 24
    total_height = len(lines) * line_height
    
    y_start = DISPLAY_HEIGHT - padding - total_height
    
    for i, line in enumerate(lines):
        x = DISPLAY_WIDTH - padding
        y = y_start + i * line_height
        
        bbox = draw.textbbox((0, 0), line, font=font)
        text_width = bbox[2] - bbox[0]
        x -= text_width
        
        draw.text((x - 1, y - 1), line, font=font, fill=COLOR_WHITE)
        draw.text((x + 1, y - 1), line, font=font, fill=COLOR_WHITE)
        draw.text((x - 1, y + 1), line, font=font, fill=COLOR_WHITE)
        draw.text((x + 1, y + 1), line, font=font, fill=COLOR_WHITE)
        
        draw.text((x, y), line, font=font, fill=COLOR_RED)
    
    return image


def resize_and_crop(image, target_width, target_height):
    img_ratio = image.width / image.height
    target_ratio = target_width / target_height
    
    if img_ratio > target_ratio:
        new_height = target_height
        new_width = int(new_height * img_ratio)
    else:
        new_width = target_width
        new_height = int(new_width / img_ratio)
    
    image = image.resize((new_width, new_height), Image.Resampling.LANCZOS)
    
    left = (new_width - target_width) / 2
    top = (new_height - target_height) / 2
    right = left + target_width
    bottom = top + target_height
    
    return image.crop((left, top, right, bottom))


def encode_bitmap(image):
    width, height = image.size
    pixels = np.array(image)
    
    bitmap = []
    color_to_code = {
        COLOR_WHITE: 0,
        COLOR_BLACK: 1,
        COLOR_RED: 2,
    }
    
    for y in range(height):
        for x in range(0, width, 4):
            byte = 0
            for i in range(4):
                if x + i < width:
                    pixel = tuple(pixels[y, x + i])
                    code = color_to_code.get(pixel, 0)
                else:
                    code = 0
                byte |= (code << (6 - i * 2))
            bitmap.append(byte)
    
    return bytes(bitmap)


def process_image(image_data, text):
    try:
        image = Image.open(image_data).convert('RGB')
    except Exception:
        raise ValueError('无法解析图片文件')
    
    image = resize_and_crop(image, DISPLAY_WIDTH, DISPLAY_HEIGHT)
    
    image = adjust_brightness_contrast(image, brightness=5, contrast=15)
    
    image = floyd_steinberg_dither(image)
    
    no_text_bitmap = encode_bitmap(image)
    no_text_b64 = base64.b64encode(no_text_bitmap).decode('ascii')
    
    if text and text.strip():
        image = add_text_overlay(image, text.strip())
    
    bitmap = encode_bitmap(image)
    
    preview_io = io.BytesIO()
    image.save(preview_io, format='PNG')
    preview_io.seek(0)
    
    return {
        'bitmap': base64.b64encode(bitmap).decode('ascii'),
        'no_text_bitmap': no_text_b64,
        'preview': preview_io,
        'width': DISPLAY_WIDTH,
        'height': DISPLAY_HEIGHT,
        'text_present': bool(text and text.strip()),
    }
