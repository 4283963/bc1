function decodeBitmap(base64Bitmap, width, height) {
  const buffer = Buffer.from(base64Bitmap, 'base64');
  const blackBuffer = Buffer.alloc(Math.ceil(width * height / 8));
  const redBuffer = Buffer.alloc(Math.ceil(width * height / 8));

  for (let i = 0; i < buffer.length; i++) {
    const byte = buffer[i];
    
    for (let p = 0; p < 4; p++) {
      const pixelIndex = i * 4 + p;
      if (pixelIndex >= width * height) break;

      const code = (byte >> (6 - p * 2)) & 0x03;
      
      const bytePos = Math.floor(pixelIndex / 8);
      const bitPos = 7 - (pixelIndex % 8);
      
      if (code === 1) {
        blackBuffer[bytePos] |= (1 << bitPos);
      } else if (code === 2) {
        redBuffer[bytePos] |= (1 << bitPos);
      }
    }
  }

  return {
    black: blackBuffer,
    red: redBuffer
  };
}

function bitmapToPng(base64Bitmap, width, height) {
  const buffer = Buffer.from(base64Bitmap, 'base64');
  const pixels = [];

  const COLORS = {
    0: [255, 255, 255],
    1: [0, 0, 0],
    2: [179, 60, 60],
    3: [255, 255, 255],
  };

  for (let i = 0; i < buffer.length; i++) {
    const byte = buffer[i];
    for (let p = 0; p < 4; p++) {
      const pixelIndex = i * 4 + p;
      if (pixelIndex >= width * height) break;
      const code = (byte >> (6 - p * 2)) & 0x03;
      pixels.push(...COLORS[code]);
    }
  }

  return {
    pixels: Buffer.from(pixels),
    width,
    height
  };
}

module.exports = {
  decodeBitmap,
  bitmapToPng
};
