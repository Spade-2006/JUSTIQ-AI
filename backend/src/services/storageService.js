import fs from 'fs/promises';
import path from 'path';
import crypto from 'crypto';

// Storage abstraction for JUSTIQ-AI writing to local uploads directory
const LOCAL_STORAGE_DIR = path.resolve(process.cwd(), 'uploads', 'judgments');

// Ensure local storage directory exists safely
async function ensureDirectoryExists(dirPath)
{
  try
  {
    await fs.mkdir(dirPath, { recursive: true });
  }
  catch (err)
  {
    if (err.code !== 'EEXIST')
    {
      throw err;
    }
  }
}

// Validates PDF file header signature (%PDF-)
export function validatePdfSignature(buffer)
{
  if (!buffer || !Buffer.isBuffer(buffer) || buffer.length < 5)
  {
    return false;
  }
  return buffer.subarray(0, 5).toString('ascii') === '%PDF-';
}

// Validates PDF file extension
export function validatePdfExtension(fileName)
{
  if (!fileName || typeof fileName !== 'string')
  {
    return false;
  }
  return path.extname(fileName).toLowerCase() === '.pdf';
}

// Computes SHA-256 hash of a buffer
export function calculateChecksum(buffer)
{
  if (!buffer || !Buffer.isBuffer(buffer))
  {
    throw new Error('Valid buffer is required to calculate checksum.');
  }
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

// Sanitizes original filename to prevent path traversal and shell exploits
export function sanitizeFilename(originalName)
{
  if (!originalName || typeof originalName !== 'string')
  {
    return 'document.pdf';
  }

  const basename = path.basename(originalName);
  let cleaned = basename.replace(/[^a-zA-Z0-9._-]/g, '_').replace(/^\.+/, '');
  const ext = path.extname(cleaned).toLowerCase() === '.pdf' ? '.pdf' : '';
  const nameWithoutExt = path.basename(cleaned, ext);
  const truncatedName = nameWithoutExt.slice(0, 80);

  return `${truncatedName || 'document'}${ext || '.pdf'}`;
}

// Save a document buffer to storage
export async function saveDocument(buffer, originalName, judgmentId)
{
  if (!buffer || !Buffer.isBuffer(buffer) || buffer.length === 0)
  {
    throw new Error('Document buffer is empty or missing.');
  }
  if (!judgmentId)
  {
    throw new Error('Judgment identifier is required to store document.');
  }

  await ensureDirectoryExists(LOCAL_STORAGE_DIR);

  const cleanOriginal = sanitizeFilename(originalName);
  const checksum = calculateChecksum(buffer);
  const uniquePrefix = `${Date.now()}_${crypto.randomBytes(6).toString('hex')}`;
  const safeFileName = `${judgmentId}_${uniquePrefix}_${cleanOriginal}`;
  const absoluteFilePath = path.join(LOCAL_STORAGE_DIR, safeFileName);

  if (!absoluteFilePath.startsWith(LOCAL_STORAGE_DIR))
  {
    throw new Error('Invalid file path: path traversal detected.');
  }

  try
  {
    await fs.writeFile(absoluteFilePath, buffer);
  }
  catch (err)
  {
    try
    {
      await fs.unlink(absoluteFilePath);
    }
    catch {}
    throw err;
  }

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

// Retrieve a document buffer from storage by storageKey
export async function getDocument(storageKey)
{
  if (!storageKey || typeof storageKey !== 'string')
  {
    throw new Error('Storage key is required to retrieve document.');
  }

  const sanitizedBaseName = path.basename(storageKey);
  const absoluteFilePath = path.join(LOCAL_STORAGE_DIR, sanitizedBaseName);

  if (!absoluteFilePath.startsWith(LOCAL_STORAGE_DIR))
  {
    throw new Error('Access denied: Document path resides outside authorized storage directory.');
  }

  try
  {
    return await fs.readFile(absoluteFilePath);
  }
  catch (err)
  {
    if (err.code === 'ENOENT')
    {
      const error = new Error(`Stored document not found on disk: ${sanitizedBaseName}`);
      error.code = 'DOCUMENT_NOT_FOUND';
      throw error;
    }
    throw err;
  }
}

// Delete a document from storage by storageKey
export async function deleteDocument(storageKey)
{
  if (!storageKey || typeof storageKey !== 'string')
  {
    return false;
  }

  try
  {
    const sanitizedBaseName = path.basename(storageKey);
    const absoluteFilePath = path.join(LOCAL_STORAGE_DIR, sanitizedBaseName);
    if (!absoluteFilePath.startsWith(LOCAL_STORAGE_DIR))
    {
      return false;
    }
    await fs.unlink(absoluteFilePath);
    return true;
  }
  catch (err)
  {
    if (err.code === 'ENOENT')
    {
      return false;
    }
    throw err;
  }
}

// Checks whether a document exists in storage
export async function hasDocument(storageKey)
{
  if (!storageKey || typeof storageKey !== 'string')
  {
    return false;
  }
  try
  {
    const sanitizedBaseName = path.basename(storageKey);
    const absoluteFilePath = path.join(LOCAL_STORAGE_DIR, sanitizedBaseName);
    if (!absoluteFilePath.startsWith(LOCAL_STORAGE_DIR))
    {
      return false;
    }
    await fs.access(absoluteFilePath);
    return true;
  }
  catch
  {
    return false;
  }
}

// Safely cleans up an orphaned file with error trapping
export async function cleanupOrphanedFile(storageKey)
{
  if (!storageKey)
  {
    return false;
  }
  try
  {
    return await deleteDocument(storageKey);
  }
  catch (err)
  {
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
