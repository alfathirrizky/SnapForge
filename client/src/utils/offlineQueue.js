const DB_NAME = 'photobooth_offline_db';
const DB_VERSION = 1;
const STORE_NAME = 'pending_uploads';

function openQueueDb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB tidak tersedia di browser ini.'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, {
          keyPath: 'id',
          autoIncrement: true,
        });
        store.createIndex('slug', 'slug', { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function enqueueOfflinePhoto({ slug, frameId, renderedBlob, rawBlobs = [] }) {
  const db = await openQueueDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const req = store.add({
      slug,
      frameId,
      renderedBlob,
      rawBlobs,
      createdAt: new Date().toISOString(),
    });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
    tx.oncomplete = () => db.close();
  });
}

async function listQueueBySlug(slug) {
  const db = await openQueueDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const index = store.index('slug');
    const req = index.getAll(slug);
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
    tx.oncomplete = () => db.close();
  });
}

async function removeQueueItem(id) {
  const db = await openQueueDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const req = store.delete(id);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
    tx.oncomplete = () => db.close();
  });
}

export async function getOfflineQueueCount(slug) {
  try {
    const items = await listQueueBySlug(slug);
    return items.length;
  } catch {
    return 0;
  }
}

export async function flushOfflineQueue(slug) {
  if (!navigator.onLine) {
    const remaining = await getOfflineQueueCount(slug);
    return { synced: 0, remaining };
  }

  const items = await listQueueBySlug(slug);
  let synced = 0;

  for (const item of items) {
    try {
      const formData = new FormData();
      formData.append('frame_id', item.frameId || 'frm_default_01');
      formData.append('rendered', item.renderedBlob, 'rendered.png');
      (item.rawBlobs || []).forEach((blob, idx) => {
        formData.append('raw_photos', blob, `slot-${idx + 1}.jpg`);
      });

      const res = await fetch(`/api/public/events/${item.slug}/photos`, {
        method: 'POST',
        body: formData,
      });

      if (!res.ok) {
        // Stop retrying if server returned error
        if (res.status >= 500) break;
        // Drop invalid 4xx items so queue doesn't jam forever
        await removeQueueItem(item.id);
        continue;
      }

      await removeQueueItem(item.id);
      synced += 1;
    } catch {
      // Network still unstable; try again later
      break;
    }
  }

  const remaining = await getOfflineQueueCount(slug);
  return { synced, remaining };
}
