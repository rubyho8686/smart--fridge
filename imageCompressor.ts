/**
 * 圖片降解析壓縮工具
 * 目標：僅供 5cm × 5cm 畫面清晰顯示
 *
 * 5cm ≈ 1.97 inch
 *   - 150 DPI（手機螢幕標準）→ 296 px
 *   - 200 DPI（高清品質）      → 394 px
 *
 * 採用 400×400 max 尺寸 + JPEG 0.75 品質
 * 原始手機照片 3-8 MB → 壓縮後約 15-40 KB
 */

const MAX_DIMENSION = 400; // px — 足夠 5cm×5cm @200DPI 清晰顯示
const JPEG_QUALITY = 0.75;
// Google Sheets 單一儲存格上限為 50,000 字元，保留空間給 JSON 包裝
const MAX_DATA_URL_CHARS = 44000;

/**
 * 將 File 物件壓縮為小尺寸 base64 DataURL
 */
export function compressImageFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);

    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(resizeAndCompress(img));
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Failed to load image'));
    };
    img.src = objectUrl;
  });
}

/**
 * 將 base64 DataURL 壓縮為小尺寸 base64 DataURL
 * （用於即時相機拍攝的快照）
 */
export function compressDataUrl(dataUrl: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(resizeAndCompress(img));
    img.onerror = () => reject(new Error('Failed to load image'));
    img.src = dataUrl;
  });
}

/**
 * 核心：等比縮放 → Canvas 繪製 → 輸出 JPEG DataURL（並確保不超過 Google Sheets 單格字元上限）
 */
function resizeAndCompress(img: HTMLImageElement): string {
  const renderAt = (maxDim: number, quality: number): string => {
    let { width, height } = img;

    // 等比縮放，最長邊不超過 maxDim
    if (width > maxDim || height > maxDim) {
      if (width >= height) {
        height = Math.round((height / width) * maxDim);
        width = maxDim;
      } else {
        width = Math.round((width / height) * maxDim);
        height = maxDim;
      }
    }

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return canvas.toDataURL('image/jpeg', quality);
    }

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, width, height);

    return canvas.toDataURL('image/jpeg', quality);
  };

  let result = renderAt(MAX_DIMENSION, JPEG_QUALITY);
  const fallbacks: Array<[number, number]> = [
    [MAX_DIMENSION, 0.62],
    [320, 0.55],
    [260, 0.48],
    [200, 0.42],
  ];

  for (const [dim, quality] of fallbacks) {
    if (result.length <= MAX_DATA_URL_CHARS) break;
    result = renderAt(dim, quality);
  }

  return result;
}
