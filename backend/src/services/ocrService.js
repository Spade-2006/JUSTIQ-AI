/**
 * OCR Service Interface & Provider Boundary for JUSTIQ-AI.
 * 
 * Provides an isolated, extensible abstraction layer to connect real Optical Character
 * Recognition (OCR) engines (such as Tesseract OCR or Google Cloud Document AI) for
 * scanned or image-only court judgments.
 * 
 * In accordance with District Court legal document integrity rules:
 * - Does not mock or fabricate OCR text.
 * - Explicitly reports engine availability status.
 * - Accurately categorizes un-OCR'd documents as OCR_Required.
 */

/**
 * Checks whether an active OCR processing engine is configured in the environment.
 * 
 * @returns {{ isConfigured: boolean, engine: string, supportedEngines: Array<string>, supportedLanguages: Array<string> }}
 */
export function getOcrCapabilities() {
  const configuredEngine = process.env.OCR_ENGINE || 'none';
  const isConfigured = configuredEngine !== 'none' && Boolean(process.env.OCR_ENDPOINT || process.env.TESSERACT_PATH);

  return {
    isConfigured,
    engine: configuredEngine,
    supportedEngines: ['tesseract', 'google-cloud-document-ai', 'aws-textract'],
    supportedLanguages: ['eng', 'hin', 'eng+hin'],
  };
}

/**
 * Performs OCR text recognition on specific page images or binary buffer.
 * 
 * @param {Buffer} buffer - Raw PDF or image buffer
 * @param {Object} [options]
 * @param {Array<number>} [options.targetPages=[]] - Specific page numbers to OCR (1-indexed)
 * @param {string} [options.language='eng+hin'] - Tesseract/DocAI language code
 * @returns {Promise<{
 *   success: boolean,
 *   engine: string,
 *   pages: Array<{ pageNumber: number, text: string, confidence: number, language: string }>,
 *   fullText: string,
 *   processingTimeMs: number
 * }>}
 */
export async function performOcr(buffer, options = {}) {
  const capabilities = getOcrCapabilities();

  if (!capabilities.isConfigured) {
    const error = new Error(
      'OCR engine is not configured in this environment. Scanned or image-only pages require Optical Character Recognition before AI analysis can run.'
    );
    error.code = 'OCR_ENGINE_NOT_CONFIGURED';
    error.status = 501; // Not Implemented
    error.details = {
      supportedEngines: capabilities.supportedEngines,
      recommendedSolution: 'Deploy Tesseract OCR (tesseract.js) or connect Google Cloud Document AI / AWS Textract via environment variables.',
      requestedPages: options.targetPages || 'all',
    };
    throw error;
  }

  // Future production integration point: dispatch to selected engine
  throw new Error(`OCR Engine '${capabilities.engine}' is configured but driver adapter is pending activation.`);
}

/**
 * Merges newly OCR-recognized pages into an existing partial extraction result,
 * upgrading page statuses and recalculating quality metrics.
 * 
 * @param {Object} extraction - Existing extraction result from pdfService
 * @param {Array<{ pageNumber: number, text: string, confidence?: number }>} ocrPages - Newly recognized pages
 * @returns {Object} Updated extraction result
 */
export function mergeOcrResults(extraction, ocrPages) {
  if (!extraction || !Array.isArray(ocrPages)) {
    return extraction;
  }

  const updatedPages = [...(extraction.pages || [])];
  const ocrPageMap = new Map(ocrPages.map((p) => [p.pageNumber, p]));

  let additionalChars = 0;

  for (let i = 0; i < updatedPages.length; i++) {
    const pageNum = updatedPages[i].pageNumber;
    if (ocrPageMap.has(pageNum)) {
      const ocrData = ocrPageMap.get(pageNum);
      const text = (ocrData.text || '').normalize('NFC').trim();
      const charCount = text.length;

      updatedPages[i] = {
        pageNumber: pageNum,
        text,
        characterCount: charCount,
        hasExtractableText: charCount >= 10,
        isEmpty: charCount === 0,
        isOcrApplied: true,
        ocrConfidence: ocrData.confidence || null,
      };

      additionalChars += charCount;
    }
  }

  // Recalculate metrics
  const extractablePages = updatedPages.filter((p) => p.hasExtractableText);
  const unextractablePages = updatedPages.filter((p) => !p.hasExtractableText).map((p) => p.pageNumber);
  const totalPages = updatedPages.length;

  let qualityAssessment = 'High_Quality';
  let extractionStatus = 'Extracted';
  if (unextractablePages.length > 0 && extractablePages.length > 0) {
    qualityAssessment = 'Partial_Extraction';
  } else if (extractablePages.length === 0 && totalPages > 0) {
    qualityAssessment = 'Scanned_OCR_Required';
    extractionStatus = 'OCR_Required';
  }

  const qualityScore = totalPages > 0 ? Math.round((extractablePages.length / totalPages) * 100) : 0;

  return {
    ...extraction,
    pages: updatedPages,
    text: updatedPages.map((p) => p.text).join('\n\n'),
    characterCount: (extraction.characterCount || 0) + additionalChars,
    extractablePageCount: extractablePages.length,
    unextractablePages,
    isScanned: extractionStatus === 'OCR_Required',
    isPartiallyExtractable: unextractablePages.length > 0 && extractablePages.length > 0,
    extractionStatus,
    diagnostics: {
      ...(extraction.diagnostics || {}),
      extractedPages: extractablePages.length,
      unextractablePages,
      qualityScore,
      qualityAssessment,
    },
  };
}

const ocrService = {
  getOcrCapabilities,
  performOcr,
  mergeOcrResults,
};

export default ocrService;

