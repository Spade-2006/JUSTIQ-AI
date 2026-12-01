// IndexedDB storage service for local PDF files in JUSTIQ-AI
// Keeps genuine uploaded PDF Blobs available across browser refreshes without external backend/DB.

const DB_NAME = 'JUSTIQ_FILES_DB';
const STORE_NAME = 'pdf_documents';

function openDB() {
  return new Promise((resolve, reject) => {
    if (!window.indexedDB) {
      return reject(new Error('IndexedDB is not supported in this browser environment.'));
    }
    const request = window.indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = (e) => {
      const db = e.target.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Failed to open IndexedDB'));
  });
}

async function withStore(mode, action) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([STORE_NAME], mode);
    const store = tx.objectStore(STORE_NAME);
    const req = action(store);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('IndexedDB transaction failed'));
  });
}

/**
 * Store a PDF file (Blob or File) linked to a judgment ID.
 */
export async function storePDFFile(judgmentId, file, fileName) {
  const record = {
    id: judgmentId,
    fileName: fileName || file.name,
    fileType: file.type || 'application/pdf',
    fileSize: file.size,
    blob: file,
    uploadedAt: new Date().toISOString(),
  };
  await withStore('readwrite', (store) => store.put(record));
  return record;
}

/**
 * Retrieve a stored PDF record by judgment ID.
 */
export async function getPDFFile(judgmentId) {
  try {
    return (await withStore('readonly', (store) => store.get(judgmentId))) || null;
  } catch (err) {
    console.error('getPDFFile error:', err);
    return null;
  }
}

/**
 * Delete a stored PDF file by judgment ID.
 */
export async function deletePDFFile(judgmentId) {
  try {
    await withStore('readwrite', (store) => store.delete(judgmentId));
    return true;
  } catch (err) {
    console.error('deletePDFFile error:', err);
    return false;
  }
}
