import path from 'path';
import { connectDB } from '@/lib/db';
import Judgment from '@/models/Judgment';
import { requireAuth, checkResourceOwnership } from '@/middleware/auth';
import { successResponse, errorResponse, handleApiError } from '@/utils/apiResponse';
import { isValidObjectId } from '@/utils/dbUtils';
import {
  validatePdfSignature,
  validatePdfExtension,
  calculateChecksum,
  saveDocument,
  getDocument,
  deleteDocument,
} from '@/services/storageService';
import { extractTextFromPdf } from '@/services/pdfService';

const MAX_FILE_SIZE = parseInt(process.env.MAX_UPLOAD_FILE_SIZE_BYTES, 10) || 25 * 1024 * 1024; // Default 25 MB

function formatFileSize(bytes)
{
  if (!bytes || bytes <= 0)
  {
    return '0 B';
  }
  if (bytes > 1024 * 1024)
  {
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }
  return `${(bytes / 1024).toFixed(1)} KB`;
}

// POST /api/judgments/[id]/upload
// Uploads a genuine PDF document for a judgment, stores it securely, extracts page-delimited text,
// performs duplicate detection, and updates document processing metadata in MongoDB.
export async function POST(request, { params })
{
  let storageResult = null;

  try
  {
    const authUser = await requireAuth(request);
    const { id } = await params;

    if (!isValidObjectId(id))
    {
      return errorResponse(`Invalid judgment identifier: ${id}`, 'INVALID_IDENTIFIER', 400);
    }

    await connectDB();

    const judgment = await Judgment.findById(id).exec();
    if (!judgment)
    {
      return errorResponse('Judgment record not found', 'RESOURCE_NOT_FOUND', 404);
    }

    // Permission check: only judgment owner, Court Official, or Admin
    const canUpload = checkResourceOwnership(authUser, judgment.uploadedBy, {
      allowAdmin: true,
      allowCourtOfficial: true,
    });
    if (!canUpload)
    {
      return errorResponse(
        'Access denied. You do not have permission to upload documents for this judgment.',
        'FORBIDDEN',
        403
      );
    }

    // Parse multipart form-data
    let formData;
    try
    {
      formData = await request.formData();
    }
    catch
    {
      return errorResponse(
        'Request must be multipart/form-data containing a "file" field.',
        'INVALID_FORM_DATA',
        400
      );
    }

    const file = formData.get('file');
    if (!file || typeof file === 'string' || typeof file.arrayBuffer !== 'function')
    {
      return errorResponse('Missing PDF file. Please attach a file under key "file".', 'FILE_REQUIRED', 400);
    }

    const originalName = file.name || 'document.pdf';

    // 1. Validate file extension
    if (!validatePdfExtension(originalName))
    {
      return errorResponse(
        'Invalid file extension. Only .pdf documents are accepted.',
        'INVALID_FILE_EXTENSION',
        400
      );
    }

    // 2. Validate declared MIME type
    if (file.type && file.type !== 'application/pdf')
    {
      return errorResponse('Only PDF files (application/pdf) are permitted.', 'INVALID_FILE_TYPE', 400);
    }

    // 3. Convert to buffer and validate file size & non-empty
    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    if (buffer.length === 0)
    {
      return errorResponse('Uploaded PDF file is empty (0 bytes).', 'EMPTY_FILE', 400);
    }

    if (buffer.length > MAX_FILE_SIZE)
    {
      return errorResponse(
        `File size exceeds maximum allowed limit of ${(MAX_FILE_SIZE / (1024 * 1024)).toFixed(0)}MB (Received: ${(buffer.length / (1024 * 1024)).toFixed(2)} MB).`,
        'FILE_TOO_LARGE',
        400
      );
    }

    // 4. Validate genuine PDF magic byte signature (%PDF-)
    if (!validatePdfSignature(buffer))
    {
      return errorResponse(
        'Invalid file signature. File header does not match genuine PDF magic bytes (%PDF-).',
        'INVALID_PDF_SIGNATURE',
        400
      );
    }

    // 5. Checksum and Duplicate Detection
    const checksum = calculateChecksum(buffer);

    // Scenario A: Identical file already uploaded on THIS judgment
    if (judgment.documentMetadata?.sha256Checksum === checksum &&
      judgment.extractionStatus !== 'Failed' &&
      judgment.extractionStatus !== 'None')
    {
      return successResponse(
        {
          id: judgment._id.toString(),
          caseNumber: judgment.caseNumber,
          documentMetadata: judgment.documentMetadata,
          extraction: {
            pageCount: judgment.documentMetadata.pageCount || 0,
            extractionStatus: judgment.extractionStatus,
            isDuplicate: true,
          },
          aiAnalysisStatus: judgment.aiAnalysisStatus,
          isDuplicate: true,
          message: 'Identical PDF document is already uploaded and processed for this judgment.',
        },
        'Duplicate upload detected: Document already uploaded for this judgment.',
        200
      );
    }

    // Scenario B: Check if identical document exists in another judgment (privacy-safe check)
    let duplicateReference = null;
    const existingDuplicate = await Judgment.findOne({
      'documentMetadata.sha256Checksum': checksum,
      _id: { $ne: judgment._id },
    })
      .select('_id caseNumber judgmentTitle uploadedBy')
      .exec();

    if (existingDuplicate)
    {
      // Only expose reference if the current user has access to that document
      const canAccessOther = checkResourceOwnership(authUser, existingDuplicate.uploadedBy, {
        allowAdmin: true,
        allowCourtOfficial: true,
      });

      if (canAccessOther)
      {
        duplicateReference = {
          matchingJudgmentId: existingDuplicate._id.toString(),
          caseNumber: existingDuplicate.caseNumber,
        };
      }
      // If user does NOT have permission, we intentionally do NOT expose the other user's judgment details.
    }

    // Remember previous storage key if replacing an existing file
    const previousStorageKey = judgment.documentMetadata?.storageKey;

    // 6. Save document to storage abstraction
    storageResult = await saveDocument(buffer, originalName, id);
    const sizeFormatted = formatFileSize(buffer.length);

    // 7. Extract page-delimited text from PDF
    let extractionResult;
    try
    {
      extractionResult = await extractTextFromPdf(buffer);
    }
    catch (extractErr)
    {
      // Record failed extraction status in MongoDB
      judgment.documentMetadata = {
        fileName: storageResult.fileName,
        originalFileName: storageResult.originalFileName,
        fileSize: storageResult.fileSize,
        fileSizeFormatted: sizeFormatted,
        mimeType: 'application/pdf',
        pageCount: 0,
        sha256Checksum: storageResult.sha256Checksum,
        storageKey: storageResult.storageKey,
        storageType: storageResult.storageType,
      };
      judgment.extractionStatus = 'Failed';
      judgment.extractionError = extractErr.message || 'Failed to extract text from PDF';
      judgment.aiAnalysisStatus = 'Failed';
      judgment.analysisError = `Text extraction failed: ${extractErr.message || 'Corrupted or unreadable PDF'}`;
      await judgment.save();

      return errorResponse(
        extractErr.message || 'PDF extraction failed',
        extractErr.code || 'EXTRACTION_FAILED',
        422
      );
    }

    // 8. Update Judgment document with extraction metadata
    judgment.documentMetadata = {
      fileName: storageResult.fileName,
      originalFileName: storageResult.originalFileName,
      fileSize: storageResult.fileSize,
      fileSizeFormatted: sizeFormatted,
      mimeType: 'application/pdf',
      pageCount: extractionResult.pageCount,
      sha256Checksum: storageResult.sha256Checksum,
      storageKey: storageResult.storageKey,
      storageType: storageResult.storageType,
    };

    judgment.extractedText = extractionResult.text;
    judgment.extractedPages = (extractionResult.pages || []).map((p) => ({
      pageNumber: p.pageNumber,
      text: p.text,
      characterCount: p.characterCount,
      hasExtractableText: p.hasExtractableText,
      isEmpty: p.isEmpty || false,
    }));
    judgment.extractionDiagnostics = extractionResult.diagnostics || {};
    judgment.extractionStatus = extractionResult.extractionStatus;
    judgment.extractionError = extractionResult.extractionWarning || '';
    judgment.extractedAt = new Date();

    // Map AI analysis status according to extraction outcome
    if (extractionResult.extractionStatus === 'OCR_Required')
    {
      judgment.aiAnalysisStatus = 'OCR_Required';
      judgment.analysisError =
        'Document is scanned or image-only. Optical Character Recognition (OCR) is required before AI analysis can run.';
    }
    else if (extractionResult.extractionStatus === 'Empty')
    {
      judgment.aiAnalysisStatus = 'Failed';
      judgment.analysisError = 'Document contains no extractable text or is empty.';
    }
    else
    {
      judgment.aiAnalysisStatus = 'Pending';
      judgment.analysisError = '';
    }

    // Persist to database atomically with optimistic concurrency handling
    try
    {
      await judgment.save();
    }
    catch (saveErr)
    {
      if (saveErr.name === 'VersionError')
      {
        // Parallel concurrent request updated the document. Re-check if identical document was persisted.
        const freshJudgment = await Judgment.findById(id).exec();
        if (freshJudgment &&
          freshJudgment.documentMetadata?.sha256Checksum === storageResult.sha256Checksum)
        {
          return successResponse(
            {
              id: freshJudgment._id.toString(),
              caseNumber: freshJudgment.caseNumber,
              documentMetadata: freshJudgment.documentMetadata,
              extraction: {
                pageCount: freshJudgment.documentMetadata.pageCount || 0,
                characterCount: freshJudgment.documentMetadata.characterCount || 0,
                extractionStatus: freshJudgment.extractionStatus,
                isDuplicate: true,
              },
              aiAnalysisStatus: freshJudgment.aiAnalysisStatus,
              isDuplicate: true,
              message: 'Concurrent duplicate upload resolved: Document already processed by parallel request.',
            },
            'Duplicate upload detected: Document already uploaded for this judgment.',
            200
          );
        }
      }
      throw saveErr;
    }

    // Clean up previous storage file if replacing an older upload
    if (previousStorageKey && previousStorageKey !== storageResult.storageKey)
    {
      try
      {
        await deleteDocument(previousStorageKey);
      }
      catch (cleanErr)
      {
        console.warn(`[upload] Failed to clean up replaced file ${previousStorageKey}:`, cleanErr.message);
      }
    }

    const responsePayload = {
      id: judgment._id.toString(),
      caseNumber: judgment.caseNumber,
      documentMetadata: judgment.documentMetadata,
      extraction: {
        pageCount: extractionResult.pageCount,
        characterCount: extractionResult.characterCount,
        isScanned: extractionResult.isScanned,
        isPartiallyExtractable: extractionResult.isPartiallyExtractable,
        unextractablePages: extractionResult.unextractablePages || [],
        extractionStatus: extractionResult.extractionStatus,
        extractionWarning: extractionResult.extractionWarning || null,
        qualityScore: extractionResult.diagnostics?.qualityScore,
        qualityAssessment: extractionResult.diagnostics?.qualityAssessment,
      },
      aiAnalysisStatus: judgment.aiAnalysisStatus,
      duplicateReference,
    };

    return successResponse(responsePayload, 'PDF uploaded and processed successfully', 201);
  }
  catch (err)
  {
    // ATOMIC CLEANUP: If database save failed after file was written to disk, clean up the orphaned file
    if (storageResult?.storageKey)
    {
      try
      {
        await deleteDocument(storageResult.storageKey);
      }
      catch (cleanupErr)
      {
        console.warn(`[upload] Failed to clean up orphaned file ${storageResult.storageKey}:`, cleanupErr.message);
      }
    }
    return handleApiError(err);
  }
}

// GET /api/judgments/[id]/upload
// Securely streams or retrieves the stored PDF file for an authorized user.
export async function GET(request, { params })
{
  try
  {
    const authUser = await requireAuth(request);
    const { id } = await params;

    if (!isValidObjectId(id))
    {
      return errorResponse(`Invalid judgment identifier: ${id}`, 'INVALID_IDENTIFIER', 400);
    }

    await connectDB();

    const judgment = await Judgment.findById(id).select('uploadedBy documentMetadata').exec();
    if (!judgment)
    {
      return errorResponse('Judgment record not found', 'RESOURCE_NOT_FOUND', 404);
    }

    // Permission check: only judgment owner, Court Official, or Admin
    const canAccess = checkResourceOwnership(authUser, judgment.uploadedBy, {
      allowAdmin: true,
      allowCourtOfficial: true,
    });
    if (!canAccess)
    {
      return errorResponse(
        'Access denied. You do not have permission to view or download this document.',
        'FORBIDDEN',
        403
      );
    }

    if (!judgment.documentMetadata?.storageKey)
    {
      return errorResponse('No document has been uploaded for this judgment.', 'DOCUMENT_NOT_FOUND', 404);
    }

    const fileBuffer = await getDocument(judgment.documentMetadata.storageKey);
    const fileName = judgment.documentMetadata.originalFileName || 'judgment.pdf';

    return new Response(fileBuffer, {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Length': fileBuffer.length.toString(),
        'Content-Disposition': `inline; filename="${fileName.replace(/"/g, '')}"`,
      },
    });
  }
  catch (err)
  {
    return handleApiError(err);
  }
}
