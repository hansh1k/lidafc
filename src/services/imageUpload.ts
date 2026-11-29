import {getDownloadURL, ref, uploadBytes} from 'firebase/storage';
import {auth, storage} from './firebase.ts';

export type UploadImageMode = 'portrait' | 'news' | 'kit-png';

const MAX_DATA_URL_LENGTH = 420_000;
const ALLOWED_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
]);

function loadImageElement(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Не удалось прочитать изображение. Выберите PNG, JPG или WebP.'));
    };
    img.src = objectUrl;
  });
}

function drawScaled(
  img: HTMLImageElement,
  maxSide: number,
  preserveAlpha: boolean
): HTMLCanvasElement {
  const scale = Math.min(
    1,
    maxSide / Math.max(img.naturalWidth || 1, img.naturalHeight || 1)
  );
  const width = Math.max(1, Math.round((img.naturalWidth || 1) * scale));
  const height = Math.max(1, Math.round((img.naturalHeight || 1) * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Браузер не поддерживает обработку изображений на canvas.');
  }
  if (!preserveAlpha) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
  } else {
    ctx.clearRect(0, 0, width, height);
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, width, height);
  return canvas;
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  type: string,
  quality?: number
): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}

/**
 * Resizes & optimizes an image in the browser, attempts Firebase Storage upload first
 * to keep Firestore documents lightweight, and gracefully falls back to compressed Data URL.
 */
export async function processImageFileForUpload(
  file: File,
  mode: UploadImageMode
): Promise<string> {
  if (!ALLOWED_MIME_TYPES.has(file.type.toLowerCase())) {
    throw new Error('Поддерживаются только изображения PNG, JPG и WebP.');
  }

  const img = await loadImageElement(file);
  const preserveAlpha = mode === 'kit-png';
  const targetMaxSide = mode === 'news' ? 1080 : mode === 'kit-png' ? 760 : 720;
  const canvas = drawScaled(img, targetMaxSide, preserveAlpha);

  // Attempt Firebase Storage upload first for authenticated admins
  if (auth.currentUser) {
    try {
      const mime = preserveAlpha ? 'image/webp' : 'image/jpeg';
      const blob = await canvasToBlob(canvas, mime, 0.84);
      if (blob) {
        const ext = preserveAlpha ? 'webp' : 'jpg';
        const storagePath = `portal-uploads/${mode}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
        const storageRef = ref(storage, storagePath);
        await uploadBytes(storageRef, blob, {contentType: mime});
        const downloadUrl = await getDownloadURL(storageRef);
        if (downloadUrl) return downloadUrl;
      }
    } catch {
      // Fallback gracefully to compressed Data URL if Storage rules/bucket are not initialized
    }
  }

  if (preserveAlpha) {
    for (const side of [640, 520, 420, 340]) {
      const c = drawScaled(img, side, true);
      const webpUrl = c.toDataURL('image/webp', 0.82);
      if (webpUrl.length <= MAX_DATA_URL_LENGTH) return webpUrl;
      const pngUrl = c.toDataURL('image/png');
      if (pngUrl.length <= MAX_DATA_URL_LENGTH) return pngUrl;
    }
    throw new Error('Изображение слишком велико. Попробуйте файл меньшего разрешения.');
  }

  for (const side of [920, 720, 520]) {
    const c = drawScaled(img, side, false);
    for (const q of [0.82, 0.72, 0.62, 0.5]) {
      const url = c.toDataURL('image/jpeg', q);
      if (url.length <= MAX_DATA_URL_LENGTH) return url;
    }
  }

  throw new Error('Не удалось сжать изображение до допустимого размера.');
}
