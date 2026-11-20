import path from 'path';
import { pathToFileURL } from 'url';
import { PDFParse } from 'pdf-parse';

// Configure pdf-parse worker with a file:// URL so it works seamlessly inside Next.js and across Windows/Linux
try {
  const workerDiskPath = path.resolve(process.cwd(), 'node_modules', 'pdf-parse', 'dist', 'worker', 'pdf.worker.mjs');
  PDFParse.setWorker(pathToFileURL(workerDiskPath).href);
} catch (err) {
  console.warn('Could not explicitly set pdf-parse worker file URL:', err.message);
}

/**
 * Service to extract raw text and structured page boundaries from PDF buffers.
 * Provides:
 * - Accurate page-by-page extraction with 1-based indexing.
 * - Non-destructive Indian legal document normalization (preserving Devanagari, ₹, §, citations, etc.).
 * - Document quality assessment and diagnostic scoring.
 * - Partial extraction detection with unextractable page tracking.
 * - Page-aware chunking for lengthy legal judgments.
 * - Formatted AI context generation with explicit page markers.
 */

/**
 * Non-destructive text normalizer tailored for Indian District Court judgments.
 * 
 * Preserves:
 * - Devanagari / Hindi Unicode script (\u0900-\u097F).
 * - Indian currency symbol ₹ (\u20B9) and statutory section symbol § (\u00A7).
 * - Case numbering formats (e.g. CS (COMM) 142/2023, Crl. Rev. P. 12/2024).
 * - Dates, paragraph numbering (e.g. 1., (1), [12], (a), (iv)), and Roman numerals.
 * - Legal citations (e.g. (2023) 4 SCC 120, AIR 2018 SC 12, 2024 DHC 512).
 * 
 * Normalizes:
 * - Form C Unicode composition (NFC).
 * - Windows CRLF to standard newline \n.
 * - Excessive redundant whitespace and non-breaking spaces (\u00A0, \u200B).
 * - Retains structural paragraph breaks.
 *
 * @param {string} text - Raw input text
 * @returns {string} Clean, normalized legal text
 */
export function normalizeLegalText(text) {
  if (!text || typeof text !== 'string') return '';

  return (
    text
      // 1. Unicode Normalization Form C for proper character + matra composition
      .normalize('NFC')
      // 2. Unify CRLF and CR to standard LF
      .replace(/\r\n/g, '\n')
      .replace(/\r/g, '\n')
      // 3. Replace non-breaking spaces and zero-width spaces with standard spaces
      .replace(/[\u00A0\u200B\u200C\u200D\uFEFF]/g, ' ')
      // 4. Normalize tabs to spaces while preserving indentation alignment
      .replace(/\t/g, '    ')
      // 5. Trim trailing whitespace from each line
      .replace(/[ \t]+$/gm, '')
      // 6. Collapse 3 or more consecutive blank lines into 2 blank lines (preserving paragraph breaks)
      .replace(/\n{3,}/g, '\n\n')
      // 7. Trim start and end of document
      .trim()
  );
}

/**
 * Assesses the extraction quality of a parsed PDF document.
 *
 * @param {Array<Object>} pages - Structured page array
 * @param {number} totalPages - Total page count reported by document catalog
 * @returns {{
 *   totalPages: number,
 *   extractedPages: number,
 *   emptyPages: Array<number>,
 *   unextractablePages: Array<number>,
 *   totalCharacters: number,
 *   qualityScore: number,
 *   qualityAssessment: 'High_Quality' | 'Partial_Extraction' | 'Scanned_OCR_Required' | 'Empty_Document',
 *   warnings: Array<string>
 * }}
 */
export function assessExtractionQuality(pages, totalPages) {
  const warnings = [];
  const emptyPages = [];
  const unextractablePages = [];
  let totalCharacters = 0;

  for (const page of pages) {
    totalCharacters += page.characterCount;
    if (page.isEmpty) {
      emptyPages.push(page.pageNumber);
      unextractablePages.push(page.pageNumber);
    } else if (!page.hasExtractableText) {
      unextractablePages.push(page.pageNumber);
    }
  }

  const extractedPagesCount = pages.filter((p) => p.hasExtractableText).length;

  let qualityAssessment = 'High_Quality';
  let qualityScore = 100;

  if (totalPages === 0 || pages.length === 0) {
    qualityAssessment = 'Empty_Document';
    qualityScore = 0;
    warnings.push('Document contains zero pages or no content stream.');
  } else if (extractedPagesCount === 0) {
    qualityAssessment = 'Scanned_OCR_Required';
    qualityScore = 0;
    warnings.push('Document contains scanned or image-only pages with no computer-readable text. OCR processing is required.');
  } else if (unextractablePages.length > 0) {
    qualityAssessment = 'Partial_Extraction';
    qualityScore = Math.round((extractedPagesCount / totalPages) * 100);
    warnings.push(`Partial extraction: Pages [${unextractablePages.join(', ')}] contained no readable text (likely scanned images or empty pages).`);
  } else if (totalCharacters < 50 && totalPages > 0) {
    qualityAssessment = 'Scanned_OCR_Required';
    qualityScore = 10;
    warnings.push('Extracted character count is below the minimum threshold for a legal judgment. Document may be a scanned image.');
  }

  return {
    totalPages,
    extractedPages: extractedPagesCount,
    emptyPages,
    unextractablePages,
    totalCharacters,
    qualityScore,
    qualityAssessment,
    warnings,
  };
}

/**
 * Extracts structured, page-delimited text and metadata from a PDF Buffer.
 *
 * @param {Buffer} buffer - Raw PDF bytes
 * @returns {Promise<{
 *   text: string,
 *   rawText: string,
 *   pageCount: number,
 *   pages: Array<{ pageNumber: number, text: string, rawText: string, characterCount: number, hasExtractableText: boolean, isEmpty: boolean }>,
 *   extractablePageCount: number,
 *   unextractablePages: Array<number>,
 *   isScanned: boolean,
 *   isPartiallyExtractable: boolean,
 *   characterCount: number,
 *   extractionStatus: 'Extracted' | 'Empty' | 'OCR_Required',
 *   extractionWarning: string,
 *   diagnostics: Object
 * }>}
 */
export async function extractTextFromPdf(buffer) {
  if (!buffer || !Buffer.isBuffer(buffer) || buffer.length === 0) {
    const error = new Error('PDF buffer is empty or null.');
    error.code = 'EMPTY_PDF_BUFFER';
    throw error;
  }

  let parser;
  try {
    parser = new PDFParse({ data: buffer });
    const result = await parser.getText();

    const pageCount = result.total || (result.pages ? result.pages.length : 0);
    const rawPages = result.pages || [];

    // Map each page into an independent structured record
    const structuredPages = rawPages.map((p, idx) => {
      const pageNumber = p.num || idx + 1;
      const originalRawText = p.text || '';
      const cleanText = normalizeLegalText(originalRawText);
      const nonWhitespaceCount = cleanText.replace(/\s+/g, '').length;
      const isEmpty = cleanText.length === 0;

      return {
        pageNumber,
        text: cleanText,
        rawText: originalRawText,
        characterCount: cleanText.length,
        hasExtractableText: nonWhitespaceCount >= 10,
        isEmpty,
      };
    });

    // Assess quality diagnostics across all pages
    const diagnostics = assessExtractionQuality(structuredPages, pageCount);

    // Determine overall document status
    let extractionStatus = 'Extracted';
    let isScanned = false;
    let isPartiallyExtractable = false;

    if (diagnostics.qualityAssessment === 'Empty_Document') {
      extractionStatus = 'Empty';
    } else if (diagnostics.qualityAssessment === 'Scanned_OCR_Required') {
      extractionStatus = 'OCR_Required';
      isScanned = true;
    } else if (diagnostics.qualityAssessment === 'Partial_Extraction') {
      extractionStatus = 'Extracted';
      isPartiallyExtractable = true;
    }

    // Build concatenated document text with page boundaries
    const concatenatedText = structuredPages
      .map((p) => p.text)
      .filter((t) => t.length > 0)
      .join('\n\n');

    return {
      text: concatenatedText,
      rawText: result.text || '',
      pageCount,
      pages: structuredPages,
      extractablePageCount: diagnostics.extractedPages,
      unextractablePages: diagnostics.unextractablePages,
      isScanned,
      isPartiallyExtractable,
      characterCount: concatenatedText.length,
      extractionStatus,
      extractionWarning: diagnostics.warnings.join('; '),
      diagnostics: {
        ...diagnostics,
        extractedAt: new Date(),
      },
    };
  } catch (err) {
    if (
      err.name === 'PasswordException' ||
      err.code === 'PDF_PASSWORD_PROTECTED' ||
      err.message?.toLowerCase().includes('password')
    ) {
      const error = new Error('The uploaded PDF is password-protected. Please upload an unprotected copy.');
      error.code = 'PDF_PASSWORD_PROTECTED';
      throw error;
    }

    if (
      err.name === 'InvalidPDFException' ||
      err.name === 'FormatError' ||
      err.code === 'INVALID_PDF_FORMAT' ||
      err.message?.toLowerCase().includes('format') ||
      err.message?.toLowerCase().includes('invalid pdf') ||
      err.message?.toLowerCase().includes('corrupted')
    ) {
      const error = new Error('The uploaded file is corrupted or not a valid PDF document.');
      error.code = 'INVALID_PDF_FORMAT';
      throw error;
    }

    throw err;
  } finally {
    if (parser && typeof parser.destroy === 'function') {
      try {
        await parser.destroy();
      } catch {
        // Ignore parser cleanup errors
      }
    }
  }
}

/**
 * Creates page-aware chunks from extracted pages for handling lengthy court judgments.
 * Ensures:
 * - Chunks break strictly on page boundaries where practical.
 * - Original page numbers remain attached to every chunk.
 * - Zero content is silently discarded or truncated.
 * 
 * @param {Array<Object>} pages - Structured page array from extractTextFromPdf
 * @param {Object} [options]
 * @param {number} [options.maxCharactersPerChunk=45000] - Character ceiling per chunk
 * @param {number} [options.pageOverlap=0] - Number of pages overlapping between adjacent chunks
 * @returns {Array<{
 *   chunkIndex: number,
 *   startPage: number,
 *   endPage: number,
 *   pageCount: number,
 *   characterCount: number,
 *   pageNumbers: Array<number>,
 *   text: string
 * }>}
 */
export function createPageAwareChunks(pages, options = {}) {
  if (!Array.isArray(pages) || pages.length === 0) {
    return [];
  }

  const maxChars = options.maxCharactersPerChunk || 45000;
  const overlapPages = Math.max(0, options.pageOverlap || 0);

  const chunks = [];
  let currentPages = [];
  let currentChars = 0;

  for (let i = 0; i < pages.length; i++) {
    const page = pages[i];
    const pageLength = page.characterCount + 30; // 30 bytes for page marker header

    // If adding this page exceeds chunk size and we already have pages, close current chunk
    if (currentChars + pageLength > maxChars && currentPages.length > 0) {
      const chunkText = currentPages
        .map((p) => `--- [PAGE ${p.pageNumber}] ---\n${p.text}`)
        .join('\n\n');

      chunks.push({
        chunkIndex: chunks.length,
        startPage: currentPages[0].pageNumber,
        endPage: currentPages[currentPages.length - 1].pageNumber,
        pageCount: currentPages.length,
        characterCount: chunkText.length,
        pageNumbers: currentPages.map((p) => p.pageNumber),
        text: chunkText,
      });

      // Prepare next chunk with overlap if specified
      if (overlapPages > 0 && currentPages.length > overlapPages) {
        const retainedPages = currentPages.slice(-overlapPages);
        currentPages = [...retainedPages, page];
        currentChars = currentPages.reduce((acc, p) => acc + p.characterCount + 30, 0);
      } else {
        currentPages = [page];
        currentChars = pageLength;
      }
    } else {
      currentPages.push(page);
      currentChars += pageLength;
    }
  }

  // Push final chunk
  if (currentPages.length > 0) {
    const chunkText = currentPages
      .map((p) => `--- [PAGE ${p.pageNumber}] ---\n${p.text}`)
      .join('\n\n');

    chunks.push({
      chunkIndex: chunks.length,
      startPage: currentPages[0].pageNumber,
      endPage: currentPages[currentPages.length - 1].pageNumber,
      pageCount: currentPages.length,
      characterCount: chunkText.length,
      pageNumbers: currentPages.map((p) => p.pageNumber),
      text: chunkText,
    });
  }

  return chunks;
}

/**
 * Formats extracted document text with clear page markers and quality advisories for Groq AI analysis.
 *
 * @param {Object} extractionResult - Return object from extractTextFromPdf
 * @param {Object} [options]
 * @param {number} [options.maxCharacters=75000] - Maximum context slice to send to LLM
 * @returns {string} Formatted context string with page headers and quality advisories
 */
export function formatExtractedTextForAi(extractionResult, options = {}) {
  if (!extractionResult) return '';

  const maxChars = options.maxCharacters || 75000;
  const pages = extractionResult.pages || [];

  let advisoryHeader = '';
  if (extractionResult.isPartiallyExtractable) {
    advisoryHeader = `[DOCUMENT QUALITY & CITATION NOTICE]\n` +
      `Note: This document contains partial text extraction (${extractionResult.extractablePageCount}/${extractionResult.pageCount} pages).\n` +
      `Unextractable / Scanned pages: [${(extractionResult.unextractablePages || []).join(', ')}].\n` +
      `Ground your analysis and citations STRICTLY on verified text from readable pages. Do NOT invent findings from unextractable pages.\n\n`;
  }

  // If structured pages exist, attach page markers
  if (pages.length > 0) {
    let formattedText = advisoryHeader;
    for (const page of pages) {
      if (!page.hasExtractableText) continue;
      const pageBlock = `--- [PAGE ${page.pageNumber}] ---\n${page.text}\n\n`;
      if (formattedText.length + pageBlock.length > maxChars) {
        break; // Stop at page boundary within character limit
      }
      formattedText += pageBlock;
    }
    return formattedText.trim();
  }

  // Fallback to concatenated text
  return (advisoryHeader + (extractionResult.text || '').slice(0, maxChars)).trim();
}

const pdfService = {
  extractTextFromPdf,
  normalizeLegalText,
  assessExtractionQuality,
  createPageAwareChunks,
  formatExtractedTextForAi,
};

export default pdfService;
