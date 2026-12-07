import { savePhoto } from '../storage/db.js';

const MAX_TEXTURE_SIZE = 768;

export async function processImage(file) {
  if (file.type && !file.type.startsWith('image/')) throw new Error('无法读取此图片');
  const bitmap = await createImageBitmap(file);
  try {
    const { width, height } = bitmap;
    const scale = Math.min(1, MAX_TEXTURE_SIZE / Math.max(width, height));
    if (scale === 1) return { blob: file, original: undefined, name: file.name, width, height };

    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/webp', 0.88));
    if (!blob) throw new Error('无法生成展墙预览');
    return { blob, original: file, name: file.name, width, height };
  } finally {
    bitmap.close();
  }
}

export async function handleUpload(files, albumId, reportProgress) {
  let saved = 0;
  let skipped = 0;
  let storageError = false;
  for (const [index, file] of files.entries()) {
    reportProgress(index + 1, files.length);
    let photo;
    try {
      photo = await processImage(file);
    } catch {
      skipped++;
      continue;
    }
    try {
      await savePhoto({ ...photo, albumId });
      saved++;
    } catch {
      storageError = true;
      break;
    }
  }
  return { saved, skipped, storageError };
}
