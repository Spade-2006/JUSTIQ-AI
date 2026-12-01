import path from 'path';
import { pathToFileURL } from 'url';
import { PDFParse } from 'pdf-parse';

// Configure pdf-parse worker with a file:// URL so it works seamlessly inside Next.js and across Windows/Linux
try
{
  const workerDiskPath = path.resolve(process.cwd(), 'node_modules', 'pdf-parse', 'dist', 'worker', 'pdf.worker.mjs');
  PDFParse.setWorker(pathToFileURL(workerDiskPath).href);
}
catch (err)
{
  console.warn('Could not explicitly set pdf-parse worker file URL:', err.message);
}

// Non-destructive text normalizer tailored for Indian District Court judgments (preserves Devanagari, ₹, §, citations)
export function normalizeLegalText(text)
{
  if (!text || typeof text !== 'string')
  {
    return '';
  }

  return text
    .normalize('NFC')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/[\u00A0\u200B\u200C\u200D\uFEFF]/g, ' ')
    .replace(/\t/g, '    ')
    .replace(/[ \t]+$/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

// Assesses extraction quality metrics and diagnostic scoring for a parsed PDF document
export function assessExtractionQuality(pages, totalPages)
{
  const warnings = [];
  const emptyPages = [];
  const unextractablePages = [];
  let totalCharacters = 0;

  for (const page of pages)
  {
    totalCharacters += page.characterCount;
    if (page.isEmpty)
    {
      emptyPages.push(page.pageNumber);
      unextractablePages.push(page.pageNumber);
    }
    else if (!page.hasExtractableText)
    {
      unextractablePages.push(page.pageNumber);
    }
  }

  const extractedPagesCount = pages.filter((p) => p.hasExtractableText).length;
  let qualityAssessment = 'High_Quality';
  let qualityScore = 100;

  if (totalPages === 0 || pages.length === 0)
  {
    qualityAssessment = 'Empty_Document';
    qualityScore = 0;
    warnings.push('Document contains zero pages or no content stream.');
  }
  else if (extractedPagesCount === 0)
  {
    qualityAssessment = 'Scanned_OCR_Required';
    qualityScore = 0;
    warnings.push('Document contains scanned or image-only pages with no computer-readable text. OCR processing is required.');
  }
  else if (unextractablePages.length > 0)
  {
    qualityAssessment = 'Partial_Extraction';
    qualityScore = Math.round((extractedPagesCount / totalPages) * 100);
    warnings.push(`Partial extraction: Pages [${unextractablePages.join(', ')}] contained no readable text (likely scanned images or empty pages).`);
  }
  else if (totalCharacters < 50 && totalPages > 0)
  {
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

// Extracts structured, page-delimited text and metadata from a PDF Buffer
export async function extractTextFromPdf(buffer)
{
  if (!buffer || !Buffer.isBuffer(buffer) || buffer.length === 0)
  {
    const error = new Error('PDF buffer is empty or null.');
    error.code = 'EMPTY_PDF_BUFFER';
    throw error;
  }

  let parser;
  try
  {
    parser = new PDFParse({ data: buffer });
    const result = await parser.getText();

    const pageCount = result.total || (result.pages ? result.pages.length : 0);
    const rawPages = result.pages || [];

    const structuredPages = rawPages.map((p, idx) =>
    {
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

    const diagnostics = assessExtractionQuality(structuredPages, pageCount);

    let extractionStatus = 'Extracted';
    let isScanned = false;
    let isPartiallyExtractable = false;

    if (diagnostics.qualityAssessment === 'Empty_Document')
    {
      extractionStatus = 'Empty';
    }
    else if (diagnostics.qualityAssessment === 'Scanned_OCR_Required')
    {
      extractionStatus = 'OCR_Required';
      isScanned = true;
    }
    else if (diagnostics.qualityAssessment === 'Partial_Extraction')
    {
      extractionStatus = 'Extracted';
      isPartiallyExtractable = true;
    }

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
  }
  catch (err)
  {
    if (
      err.name === 'PasswordException' ||
      err.code === 'PDF_PASSWORD_PROTECTED' ||
      err.message?.toLowerCase().includes('password')
    )
    {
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
    )
    {
      const error = new Error('The uploaded file is corrupted or not a valid PDF document.');
      error.code = 'INVALID_PDF_FORMAT';
      throw error;
    }

    throw err;
  }
  finally
  {
    if (parser && typeof parser.destroy === 'function')
    {
      try
      {
        await parser.destroy();
      }
      catch {}
    }
  }
}

// Creates page-aware chunks from extracted pages for handling lengthy court judgments without silent truncation
export function createPageAwareChunks(pages, options = {})
{
  if (!Array.isArray(pages) || pages.length === 0)
  {
    return [];
  }

  const maxChars = options.maxCharactersPerChunk || 45000;
  const overlapPages = Math.max(0, options.pageOverlap || 0);

  const chunks = [];
  let currentPages = [];
  let currentChars = 0;

  for (let i = 0; i < pages.length; i++)
  {
    const page = pages[i];
    const pageLength = page.characterCount + 30;

    if (currentChars + pageLength > maxChars && currentPages.length > 0)
    {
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

      if (overlapPages > 0 && currentPages.length > overlapPages)
      {
        const retainedPages = currentPages.slice(-overlapPages);
        currentPages = [...retainedPages, page];
        currentChars = currentPages.reduce((acc, p) => acc + p.characterCount + 30, 0);
      }
      else
      {
        currentPages = [page];
        currentChars = pageLength;
      }
    }
    else
    {
      currentPages.push(page);
      currentChars += pageLength;
    }
  }

  if (currentPages.length > 0)
  {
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

// Formats extracted document text with clear page markers and quality advisories for Groq AI analysis
export function formatExtractedTextForAi(extractionResult, options = {})
{
  if (!extractionResult)
  {
    return '';
  }

  const maxChars = options.maxCharacters || 75000;
  const pages = extractionResult.pages || [];

  let advisoryHeader = '';
  if (extractionResult.isPartiallyExtractable)
  {
    advisoryHeader = `[DOCUMENT QUALITY & CITATION NOTICE]\n` +
      `Note: This document contains partial text extraction (${extractionResult.extractablePageCount}/${extractionResult.pageCount} pages).\n` +
      `Unextractable / Scanned pages: [${(extractionResult.unextractablePages || []).join(', ')}].\n` +
      `Ground your analysis and citations STRICTLY on verified text from readable pages. Do NOT invent findings from unextractable pages.\n\n`;
  }

  if (pages.length > 0)
  {
    let formattedText = advisoryHeader;
    for (const page of pages)
    {
      if (!page.hasExtractableText)
      {
        continue;
      }
      const pageBlock = `--- [PAGE ${page.pageNumber}] ---\n${page.text}\n\n`;
      if (formattedText.length + pageBlock.length > maxChars)
      {
        break;
      }
      formattedText += pageBlock;
    }
    return formattedText.trim();
  }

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
