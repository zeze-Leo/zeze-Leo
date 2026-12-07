import { Zip, ZipPassThrough, strToU8 } from 'fflate';

const EXHIBIT_ID = /^[a-f0-9]{32}$/;
const imageTypes = {
  'image/avif': 'avif',
  'image/bmp': 'bmp',
  'image/gif': 'gif',
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};
const colorFields = ['wall', 'floor', 'light'];

async function shareImage(blob) {
  const extension = imageTypes[blob.type];
  if (extension) return { blob, extension };
  // Keep all publicly served images in a raster format.
  const bitmap = await createImageBitmap(blob);
  try {
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    canvas.getContext('2d').drawImage(bitmap, 0, 0);
    const image = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (!image) throw new Error('Unable to encode the shared image');
    return { blob: image, extension: 'png' };
  } finally {
    bitmap.close();
  }
}

export async function createExhibitArchive({ photos, name, theme }, onProgress) {
  const id = crypto.randomUUID().replaceAll('-', '');
  const prefix = `exhibits/${id}/`;
  const parts = [];
  let zip;
  const finished = new Promise((resolve, reject) => {
    zip = new Zip((error, bytes, final) => {
      if (error) return reject(error);
      parts.push(bytes);
      if (final) resolve(new Blob(parts, { type: 'application/zip' }));
    });
  });
  // Catch encoding errors even when the archive has not yet finished receiving files.
  finished.catch(() => {});

  async function appendImage(blob, stem) {
    const image = await shareImage(blob);
    const filename = `${stem}.${image.extension}`;
    const entry = new ZipPassThrough(prefix + filename);
    zip.add(entry);
    const reader = image.blob.stream().getReader();
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        entry.push(value);
      }
      entry.push(new Uint8Array(0), true);
    } finally {
      reader.releaseLock();
    }
    return filename;
  }

  try {
    const entries = [];
    for (const [index, photo] of photos.entries()) {
      onProgress(index + 1, photos.length);
      const preview = await appendImage(photo.blob, `photo-${index + 1}`);
      const original = photo.original ? await appendImage(photo.original, `original-${index + 1}`) : preview;
      entries.push({ name: photo.name, width: photo.width, height: photo.height, preview, original });
    }
    const manifest = new ZipPassThrough(prefix + 'manifest.json');
    zip.add(manifest);
    manifest.push(strToU8(JSON.stringify({ version: 1, name, theme, photos: entries })), true);
    zip.end();
    return { id, blob: await finished };
  } catch (error) {
    zip.terminate();
    throw error;
  }
}

export async function loadExhibit(id, pageUrl = window.location.href) {
  if (!EXHIBIT_ID.test(id)) throw new Error('Invalid exhibit ID');
  const directory = new URL(`exhibits/${id}/`, pageUrl);
  const response = await fetch(new URL('manifest.json', directory), { redirect: 'error' });
  if (!response.ok) throw new Error('Exhibit is unavailable');
  const record = await response.json();
  if (record?.version !== 1 || typeof record.name !== 'string' || !record.name.trim() ||
      !colorFields.every((field) => /^#[a-f0-9]{6}$/i.test(record.theme?.[field])) ||
      !Array.isArray(record.photos) || !record.photos.length) throw new Error('Invalid exhibit');

  const photos = record.photos.map((photo, index) => {
    const ordinal = index + 1;
    const match = new RegExp(`^photo-${ordinal}\\.(avif|bmp|gif|jpg|png|webp)$`);
    const full = new RegExp(`^original-${ordinal}\\.(avif|bmp|gif|jpg|png|webp)$`);
    if (!photo || typeof photo.name !== 'string' || !Number.isSafeInteger(photo.width) ||
        !Number.isSafeInteger(photo.height) || photo.width < 1 || photo.height < 1 ||
        !match.test(photo.preview) || (photo.original !== photo.preview && !full.test(photo.original))) {
      throw new Error('Invalid exhibit photo');
    }
    return {
      id: ordinal,
      name: photo.name,
      width: photo.width,
      height: photo.height,
      previewUrl: new URL(photo.preview, directory).href,
      originalUrl: new URL(photo.original, directory).href,
    };
  });
  return { name: record.name, theme: record.theme, photos };
}
