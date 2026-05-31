const fs = require('fs');
const path = require('path');

class EPaperDisplay {
  constructor(mock = false) {
    this.mock = mock;
    this.width = 400;
    this.height = 300;
    this.initialized = false;
    this.currentBlackBuffer = null;
    this.currentRedBuffer = null;
  }

  init() {
    if (this.mock) {
      console.log('[Mock] 初始化墨水屏...');
      this.initialized = true;
      return;
    }

    try {
      console.log('初始化墨水屏...');
      this.initialized = true;
    } catch (error) {
      console.error('墨水屏初始化失败:', error);
      this.initialized = false;
    }
  }

  display(blackBuffer, redBuffer) {
    this.currentBlackBuffer = Buffer.from(blackBuffer);
    this.currentRedBuffer = Buffer.from(redBuffer);

    if (this.mock) {
      this.saveMockImage(blackBuffer, redBuffer);
      console.log('[Mock] 刷新墨水屏显示...');
      return;
    }

    if (!this.initialized) {
      console.error('墨水屏未初始化');
      return;
    }

    try {
      console.log('刷新墨水屏显示...');
    } catch (error) {
      console.error('刷新墨水屏失败:', error);
    }
  }

  displayPartial(blackBuffer, redBuffer, x, y, width, height) {
    if (!this.currentBlackBuffer || !this.currentRedBuffer) {
      console.warn('没有当前显示数据，执行全屏刷新');
      this.display(blackBuffer, redBuffer);
      return;
    }

    for (let py = 0; py < height; py++) {
      for (let px = 0; px < width; px++) {
        const srcIndex = py * width + px;
        const dstIndex = (y + py) * this.width + (x + px);
        
        const srcBytePos = Math.floor(srcIndex / 8);
        const srcBitPos = 7 - (srcIndex % 8);
        const dstBytePos = Math.floor(dstIndex / 8);
        const dstBitPos = 7 - (dstIndex % 8);

        const srcBlackBit = (blackBuffer[srcBytePos] >> srcBitPos) & 1;
        const srcRedBit = (redBuffer[srcBytePos] >> srcBitPos) & 1;

        if (srcBlackBit) {
          this.currentBlackBuffer[dstBytePos] |= (1 << dstBitPos);
        } else {
          this.currentBlackBuffer[dstBytePos] &= ~(1 << dstBitPos);
        }

        if (srcRedBit) {
          this.currentRedBuffer[dstBytePos] |= (1 << dstBitPos);
        } else {
          this.currentRedBuffer[dstBytePos] &= ~(1 << dstBitPos);
        }
      }
    }

    if (this.mock) {
      this.saveMockImage(this.currentBlackBuffer, this.currentRedBuffer);
      console.log(`[Mock] 局部刷新墨水屏: (${x},${y}) ${width}x${height}`);
      return;
    }

    if (!this.initialized) {
      console.error('墨水屏未初始化');
      return;
    }

    try {
      console.log(`局部刷新墨水屏: (${x},${y}) ${width}x${height}`);
    } catch (error) {
      console.error('局部刷新墨水屏失败:', error);
    }
  }

  saveMockImage(blackBuffer, redBuffer) {
    const pixels = [];
    
    for (let i = 0; i < this.width * this.height; i++) {
      const bytePos = Math.floor(i / 8);
      const bitPos = 7 - (i % 8);
      
      const isBlack = (blackBuffer[bytePos] >> bitPos) & 1;
      const isRed = (redBuffer[bytePos] >> bitPos) & 1;
      
      if (isRed) {
        pixels.push(179, 60, 60);
      } else if (isBlack) {
        pixels.push(0, 0, 0);
      } else {
        pixels.push(245, 241, 232);
      }
    }

    let ppm = `P6\n${this.width} ${this.height}\n255\n`;
    const ppmBuffer = Buffer.concat([Buffer.from(ppm), Buffer.from(pixels)]);
    
    const outputPath = path.join(__dirname, '..', 'mock-display.ppm');
    fs.writeFileSync(outputPath, ppmBuffer);
    console.log(`[Mock] 预览图已保存到: ${outputPath}`);
  }

  clear() {
    if (this.mock) {
      console.log('[Mock] 清屏...');
      return;
    }
    console.log('清屏...');
  }

  sleep() {
    if (this.mock) {
      console.log('[Mock] 墨水屏进入休眠...');
      return;
    }
    console.log('墨水屏进入休眠...');
  }
}

module.exports = EPaperDisplay;
