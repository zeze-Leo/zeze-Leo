import { openDB } from 'idb';

const DB_NAME = 'personal-museum';
const DB_VERSION = 1;
const STORE_NAME = 'photos';

let dbInstance = null;

export async function initDB() {
  if (dbInstance) return dbInstance;
  dbInstance = await openDB(DB_NAME, DB_VERSION, {
    upgrade(db) {
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id', autoIncrement: true });
      }
    },
  });
  return dbInstance;
}

export async function savePhoto({ blob, original, name, width, height, albumId }) {
  const db = await initDB();
  const record = {
    blob,
    name,
    width,
    height,
    addedAt: Date.now(),
    albumId,
    original,
  };
  const id = await db.add(STORE_NAME, record);
  return { ...record, id };
}

export async function getAllPhotos() {
  const db = await initDB();
  return db.getAll(STORE_NAME);
}

export async function getAlbumPhotos(albumId) {
  const photos = await getAllPhotos();
  return photos.filter((photo) => (photo.albumId ?? 'default') === albumId)
    .sort((a, b) => (a.order ?? a.id) - (b.order ?? b.id) || a.id - b.id);
}

export async function deletePhoto(id) {
  const db = await initDB();
  await db.delete(STORE_NAME, id);
}

export async function replacePhoto(id, image) {
  const db = await initDB();
  const tx = db.transaction(STORE_NAME, 'readwrite');
  const photo = await tx.store.get(id);
  if (photo) await tx.store.put({ ...photo, ...image });
  await tx.done;
}

export async function reorderPhotos(photos) {
  const db = await initDB();
  const tx = db.transaction(STORE_NAME, 'readwrite');
  await Promise.all(photos.map(async ({ id }, order) => {
    const photo = await tx.store.get(id);
    if (photo) await tx.store.put({ ...photo, order });
  }));
  await tx.done;
}

export async function getPhotoCount() {
  const db = await initDB();
  return db.count(STORE_NAME);
}

export async function clearAllPhotos() {
  const db = await initDB();
  return db.clear(STORE_NAME);
}

/** Close the cached connection and reset — used by tests. */
export function _resetDB() {
  if (dbInstance) {
    dbInstance.close();
    dbInstance = null;
  }
}
