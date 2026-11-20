import fs from 'fs/promises';
import path from 'path';
import crypto from 'crypto';

/**
 * Storage Abstraction for JUSTIQ-AI.
 * Writes documents to local disk storage under backend/uploads/judgments,
 * with a strict provider interface designed to plug seamlessly into Cloudflare R2 or AWS S3.
 */

const LOCAL_STORAGE_DIR = path.resolve(process.cwd(), 'uploads', 'judgments');

// Ensure local storage directory exists safely
async function ensureDirectoryExists(dirPath) {
  try {
    await fs.mkdir(dirPath, { recursive: true });
  } catch (err) {
    if (err.code !== 'EEXIST') throw err;
  }
}

/**
 * Validates PDF file header signature (%PDF-).
 *
 * @param {Buffer} buffer
 * @returns {boolean}
 */
export function validatePdfSignature(buffer) {
  if (!buffer || !Buffer.isBuffer(buffer) || buffer.length < 5) return false;
  const header = buffer.subarray(0, 5).toString('ascii');
  return header === '%PDF-';
}

/**
 * Validates PDF file extension.
 *
 * @param {string} fileName
 * @returns {boolean}
 */
export function validatePdfExtension(fileName) {
  if (!fileName || typeof fileName !== 'string') return false;
  return path.extname(fileName).toLowerCase() === '.pdf';
}

/**
 * Computes SHA-256 hash of a buffer.
 *
 * @param {Buffer} buffer
 * @returns {string} Hex-encoded SHA-256 checksum
 */
export function calculateChecksum(buffer) {
  if (!buffer || !Buffer.isBuffer(buffer)) {
    throw new Error('Valid buffer is required to calculate checksum.');
  }
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

/**
 * Sanitizes original filename to prevent path traversal and shell exploits.
 * Enforces length limits and ensures a safe .pdf extension.
 *
 * @param {string} originalName
 * @returns {string}
 */
export function sanitizeFilename(originalName) {
  if (!originalName || typeof originalName !== 'string') return 'document.pdf';
  
  // Strip path traversal sequences and grab basename
  const basename = path.basename(originalName);
  
  // Replace illegal filesystem characters with underscores
  let cleaned = basename.replace(/[^a-zA-Z0-9._-]/g, '_');

  // Strip leading dots to prevent hidden files
  cleaned = cleaned.replace(/^\.+/, '');

  // Ensure reasonable filename length for Windows compatibility
  const ext = path.extname(cleaned).toLowerCase() === '.pdf' ? '.pdf' : '';
  const nameWithoutExt = path.basename(cleaned, ext);
  const truncatedName = nameWithoutExt.slice(0, 80);

  return `${truncatedName || 'document'}${ext || '.pdf'}`;
}

/**
 * Save a document buffer to storage.
 *
 * @param {Buffer} buffer - Document buffer
 * @param {string} originalName - Original uploaded filename
 * @param {string} judgmentId - ID of associated judgment
 * @returns {Promise<{ storageKey: string, fileName: string, originalFileName: string, sha256Checksum: string, fileSize: number, storageType: string }>}
 */
export async function saveDocument(buffer, originalName, judgmentId) {
  if (!buffer || !Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw new Error('Document buffer is empty or missing.');
  }
  if (!judgmentId) {
    throw new Error('Judgment identifier is required to store document.');
  }

  await ensureDirectoryExists(LOCAL_STORAGE_DIR);

  const cleanOriginal = sanitizeFilename(originalName);
  const checksum = calculateChecksum(buffer);
  const uniquePrefix = `${Date.now()}_${crypto.randomBytes(6).toString('hex')}`;
  const safeFileName = `${judgmentId}_${uniquePrefix}_${cleanOriginal}`;
  
  const absoluteFilePath = path.join(LOCAL_STORAGE_DIR, safeFileName);
  
  // Guard against path traversal
  if (!absoluteFilePath.startsWith(LOCAL_STORAGE_DIR)) {
    throw new Error('Invalid file path: path traversal detected.');
  }

  try {
    await fs.writeFile(absoluteFilePath, buffer);
  } catch (err) {
    // Attempt cleanup if write fails partially
    try {
      await fs.unlink(absoluteFilePath);
    } catch {
      // Ignore cleanup error on initial write failure
    }
    throw err;
  }

  // Return storage metadata (portable relative key)
  const relativeKey = path.join('uploads', 'judgments', safeFileName).replace(/\\/g, '/');

  return {
    storageKey: relativeKey,
    fileName: safeFileName,
    originalFileName: cleanOriginal,
    sha256Checksum: checksum,
    fileSize: buffer.length,
    storageType: 'local',
  };
}

/**
 * Retrieve a document buffer from storage by storageKey.
 *
 * @param {string} storageKey - Relative or absolute storage key
 * @returns {Promise<Buffer>}
 */
export async function getDocument(storageKey) {
  if (!storageKey || typeof storageKey !== 'string') {
    throw new Error('Storage key is required to retrieve document.');
  }

  const sanitizedBaseName = path.basename(storageKey);
  const absoluteFilePath = path.join(LOCAL_STORAGE_DIR, sanitizedBaseName);

  // Guard against path traversal
  if (!absoluteFilePath.startsWith(LOCAL_STORAGE_DIR)) {
    throw new Error('Access denied: Document path resides outside authorized storage directory.');
  }

  try {
    return await fs.readFile(absoluteFilePath);
  } catch (err) {
    if (err.code === 'ENOENT') {
      const error = new Error(`Stored document not found on disk: ${sanitizedBaseName}`);
      error.code = 'DOCUMENT_NOT_FOUND';
      throw error;
    }
    throw err;
  }
}

/**
 * Delete a document from storage by storageKey.
 *
 * @param {string} storageKey
 * @returns {Promise<boolean>}
 */
export async function deleteDocument(storageKey) {
  if (!storageKey || typeof storageKey !== 'string') return false;

  try {
    const sanitizedBaseName = path.basename(storageKey);
    const absoluteFilePath = path.join(LOCAL_STORAGE_DIR, sanitizedBaseName);

    if (!absoluteFilePath.startsWith(LOCAL_STORAGE_DIR)) return false;

    await fs.unlink(absoluteFilePath);
    return true;
  } catch (err) {
    if (err.code === 'ENOENT') return false;
    throw err;
  }
}

/**
 * Checks whether a document exists in storage.
 *
 * @param {string} storageKey
 * @returns {Promise<boolean>}
 */
export async function hasDocument(storageKey) {
  if (!storageKey || typeof storageKey !== 'string') return false;
  try {
    const sanitizedBaseName = path.basename(storageKey);
    const absoluteFilePath = path.join(LOCAL_STORAGE_DIR, sanitizedBaseName);
    if (!absoluteFilePath.startsWith(LOCAL_STORAGE_DIR)) return false;
    await fs.access(absoluteFilePath);
    return true;
  } catch {
    return false;
  }
}

/**
 * Safely cleans up an orphaned file with error trapping and logging.
 *
 * @param {string} storageKey
 * @returns {Promise<boolean>}
 */
export async function cleanupOrphanedFile(storageKey) {
  if (!storageKey) return false;
  try {
    return await deleteDocument(storageKey);
  } catch (err) {
    console.warn(`[storageService] Failed to clean up orphaned file ${storageKey}:`, err.message);
    return false;
  }
}

const storageService = {
  validatePdfSignature,
  validatePdfExtension,
  calculateChecksum,
  sanitizeFilename,
  saveDocument,
  getDocument,
  deleteDocument,
  hasDocument,
  cleanupOrphanedFile,
};

export default storageService;
