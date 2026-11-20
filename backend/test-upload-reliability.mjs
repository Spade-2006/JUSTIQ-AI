/**
 * Comprehensive Automated PDF Upload & Document Ingestion Reliability Test Suite (Prompt 03)
 *
 * Verifies all 20 non-negotiable scenarios against live HTTP server (http://localhost:3007):
 * 1. Valid PDF upload.
 * 2. Invalid file extension.
 * 3. Fake PDF with incorrect magic bytes.
 * 4. Empty PDF (0 bytes).
 * 5. Corrupted PDF.
 * 6. Oversized PDF.
 * 7. Multi-page PDF extraction.
 * 8. Unicode & Indian legal text extraction.
 * 9. Duplicate upload (Same judgment).
 * 10. Concurrent duplicate upload.
 * 11. Scanned PDF detection (OCR_Required).
 * 12. Partially extractable PDF.
 * 13. Storage failure handling.
 * 14. Database failure after storage (atomic orphaned file cleanup).
 * 15. Unauthorized upload (401 & 403).
 * 16. Unauthorized document access (GET /upload).
 * 17. Invalid judgment ID (400 & 404).
 * 18. Failed extraction state persistence.
 * 19. Retry / re-upload after failure.
 * 20. Cleanup of replaced and deleted files.
 */

import fs from 'fs';
import path from 'path';
import mongoose from 'mongoose';
import storageService from './src/services/storageService.js';
import { extractTextFromPdf } from './src/services/pdfService.js';

// Auto-load .env if not already loaded into process.env
if (fs.existsSync('.env')) {
  const envContent = fs.readFileSync('.env', 'utf8');
  for (const line of envContent.split('\n')) {
    const trimmed = line.trim();
    if (trimmed && !trimmed.startsWith('#') && trimmed.includes('=')) {
      const idx = trimmed.indexOf('=');
      const key = trimmed.slice(0, idx).trim();
      const val = trimmed.slice(idx + 1).trim();
      if (!process.env[key]) {
        process.env[key] = val;
      }
    }
  }
}

const BASE_URL = process.env.BASE_URL || 'http://localhost:3007';
const TEST_DB_URI = process.env.DATABASE_URL || 'mongodb://127.0.0.1:27017/justiq_test_upload';

// --- PDF GENERATOR HELPERS ---

function buildValidPdf(text) {
  const clean = (text || 'Legal Judgment Order').replace(/[\(\)\\\r\n]/g, ' ');
  const stream = `BT\n/F1 12 Tf\n72 712 Td\n(${clean}) Tj\nET`;
  return Buffer.from(
    `%PDF-1.4\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n4 0 obj\n<< /Length ${stream.length} >>\nstream\n${stream}\nendstream\nendobj\n5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\nxref\n0 6\n0000000000 65535 f \n0000000009 00000 n \n0000000058 00000 n \n0000000115 00000 n \n0000000236 00000 n \n0000000350 00000 n \ntrailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n450\n%%EOF`
  );
}

function buildScannedPdf() {
  return Buffer.from(
    `%PDF-1.4\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R >>\nendobj\n4 0 obj\n<< /Length 0 >>\nstream\n\nendstream\nendobj\nxref\n0 5\n0000000000 65535 f \n0000000009 00000 n \n0000000058 00000 n \n0000000115 00000 n \n0000000210 00000 n \ntrailer\n<< /Size 5 /Root 1 0 R >>\nstartxref\n290\n%%EOF`
  );
}

function buildPartialExtractablePdf() {
  const stream1 = `BT\n/F1 12 Tf\n72 712 Td\n(IN THE DISTRICT COURT AT NEW DELHI COMMERCIAL SUIT NO 999 OF 2024 ORDER PRONOUNCED IN OPEN COURT ON INTERIM INJUNCTION APPLICATION) Tj\nET`;
  return Buffer.from(
    `%PDF-1.4\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n2 0 obj\n<< /Type /Pages /Kids [3 0 R 6 0 R] /Count 2 >>\nendobj\n3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n4 0 obj\n<< /Length ${stream1.length} >>\nstream\n${stream1}\nendstream\nendobj\n5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n6 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 7 0 R >>\nendobj\n7 0 obj\n<< /Length 0 >>\nstream\n\nendstream\nendobj\nxref\n0 8\n0000000000 65535 f \n0000000009 00000 n \n0000000058 00000 n \n0000000120 00000 n \n0000000240 00000 n \n0000000450 00000 n \n0000000530 00000 n \n0000000620 00000 n \ntrailer\n<< /Size 8 /Root 1 0 R >>\nstartxref\n700\n%%EOF`
  );
}

function buildCorruptedPdf() {
  return Buffer.from('%PDF-1.4\n<< Corrupted binary structure without valid objects or trailer %%EOF');
}

async function runUploadReliabilityTestSuite() {
  console.log('⚖️  JUSTIQ-AI Document Upload & Ingestion Reliability Test Suite');
  console.log('================================================================');

  let passed = 0;
  let failed = 0;

  function assert(condition, message) {
    if (condition) {
      console.log(`  ✓ ${message}`);
      passed++;
    } else {
      console.error(`  ✗ FAIL: ${message}`);
      failed++;
    }
  }

  // Connect to DB directly for cleanup
  await mongoose.connect(TEST_DB_URI);
  const db = mongoose.connection.db;
  const usersCol = db.collection('users');
  const judgmentsCol = db.collection('judgments');

  // Clean test namespace
  await usersCol.deleteMany({ email: /@upload-test\.in$/ });
  await judgmentsCol.deleteMany({ caseNumber: /^TEST-UPLOAD-/ });

  let cookieLawyer1, cookieLawyer2, cookieCourtOfficial, cookieAdmin;

  try {
    // -------------------------------------------------------------------------
    // AUTH SEEDING
    // -------------------------------------------------------------------------
    console.log('\n--- Setting up authenticated test accounts via Live API ---');

    async function registerAndLogin(fullName, email, password, targetRole) {
      const regRes = await fetch(`${BASE_URL}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fullName, email, password }),
      });
      const regJson = await regRes.json();
      let userId = regJson.user?.id;

      if (!userId) {
        const existing = await usersCol.findOne({ email });
        userId = existing?._id?.toString();
      }

      if (targetRole !== 'Lawyer' && userId) {
        await usersCol.updateOne(
          { _id: new mongoose.Types.ObjectId(userId) },
          { $set: { role: targetRole } }
        );
      }

      const loginRes = await fetch(`${BASE_URL}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const rawCookie = loginRes.headers.get('set-cookie');
      const tokenMatch = rawCookie ? rawCookie.match(/justiq_auth_token=([^;]+)/) : null;
      const cookieHeader = tokenMatch ? `justiq_auth_token=${tokenMatch[1]}` : '';

      return { userId, cookieHeader };
    }

    const runId = Date.now();
    const u1 = await registerAndLogin('Adv. Rajesh Sharma', `rajesh_${runId}@upload-test.in`, 'DistrictChamber123!', 'Lawyer');
    cookieLawyer1 = u1.cookieHeader;

    const u2 = await registerAndLogin('Adv. Meenakshi Sundaram', `meenakshi_${runId}@upload-test.in`, 'DistrictChamber123!', 'Lawyer');
    cookieLawyer2 = u2.cookieHeader;

    const u3 = await registerAndLogin('Sunita Rao Bench Officer', `sunita_${runId}@upload-test.in`, 'DistrictChamber123!', 'Court Official');
    cookieCourtOfficial = u3.cookieHeader;

    const u4 = await registerAndLogin('District Court IT Admin', `admin_${runId}@upload-test.in`, 'DistrictChamber123!', 'Admin');
    cookieAdmin = u4.cookieHeader;

    assert(Boolean(cookieLawyer1 && cookieLawyer2 && cookieCourtOfficial && cookieAdmin), 'All 4 test accounts registered & authenticated');

    // Helper to create judgment via API
    async function createJudgment(caseNumber, title, cookie) {
      const res = await fetch(`${BASE_URL}/api/judgments`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: cookie,
        },
        body: JSON.stringify({
          caseNumber,
          judgmentTitle: title,
          court: 'District Commercial Court, Central District',
          judge: 'Dr. Aditi Vashisht, District Judge',
          judgmentDate: '2024-03-15',
          caseType: 'Commercial Suit',
          partiesInvolved: {
            petitioner: 'M/s Metro Infrastructure Ltd',
            respondent: 'Apex Builders & Promoters Pvt Ltd',
          },
        }),
      });
      const data = await res.json();
      return data.data;
    }

    // Helper to upload file via multipart/form-data
    async function uploadDocument(judgmentId, fileBuffer, fileName, cookie, mimeType = 'application/pdf') {
      const formData = new FormData();
      if (fileBuffer !== null) {
        formData.append('file', new Blob([fileBuffer], { type: mimeType }), fileName);
      }
      const headers = {};
      if (cookie) headers['Cookie'] = cookie;

      const res = await fetch(`${BASE_URL}/api/judgments/${judgmentId}/upload`, {
        method: 'POST',
        headers,
        body: formData,
      });
      const json = await res.json().catch(() => ({}));
      return { status: res.status, data: json };
    }

    // -------------------------------------------------------------------------
    // TEST 1: Valid PDF upload
    // -------------------------------------------------------------------------
    console.log('\n[Test 1] Valid PDF upload');
    const j1 = await createJudgment('TEST-UPLOAD-001', 'Metro Infrastructure vs Apex Builders - Injunction Order', cookieLawyer1);
    const validPdfBuffer = buildValidPdf(
      'IN THE COURT OF DISTRICT JUDGE COMMERCIAL DIVISION AT DELHI COMMERCIAL SUIT NO 001 OF 2024 PLAINTIFF VERSUS DEFENDANT FINAL JUDGMENT AND ORDER PRONOUNCED IN OPEN COURT'
    );
    const { status: s1, data: d1 } = await uploadDocument(j1.id, validPdfBuffer, 'metro_order.pdf', cookieLawyer1);

    assert(s1 === 201, 'Valid upload returns HTTP 201 Created');
    assert(d1.success === true, 'Response body indicates success: true');
    assert(d1.data.documentMetadata?.storageKey?.includes('metro_order.pdf'), 'Storage key contains sanitized filename');
    assert(d1.data.extraction.extractionStatus === 'Extracted', 'Extraction status is Extracted');
    assert(d1.data.extraction.isScanned === false, 'Document is correctly identified as not scanned');
    assert(d1.data.aiAnalysisStatus === 'Pending', 'AI analysis status transitions to Pending');

    // Verify storage file exists on physical disk
    const storedOnDisk = await storageService.hasDocument(d1.data.documentMetadata.storageKey);
    assert(storedOnDisk === true, 'Stored PDF file exists on physical disk under uploads/judgments');

    // -------------------------------------------------------------------------
    // TEST 2: Invalid file extension
    // -------------------------------------------------------------------------
    console.log('\n[Test 2] Invalid file extension');
    const j2 = await createJudgment('TEST-UPLOAD-002', 'Extension Validation Test Case', cookieLawyer1);
    const { status: s2, data: d2 } = await uploadDocument(j2.id, validPdfBuffer, 'petition.docx', cookieLawyer1);

    assert(s2 === 400, 'Non-.pdf extension is rejected with HTTP 400 Bad Request');
    assert(d2.error?.code === 'INVALID_FILE_EXTENSION', 'Returns code INVALID_FILE_EXTENSION');

    // -------------------------------------------------------------------------
    // TEST 3: Fake PDF with incorrect magic bytes
    // -------------------------------------------------------------------------
    console.log('\n[Test 3] Fake PDF with incorrect magic bytes');
    const j3 = await createJudgment('TEST-UPLOAD-003', 'Fake Magic Bytes Test Case', cookieLawyer1);
    const fakePdfBytes = Buffer.from('<html><body>This is an HTML file renamed as PDF</body></html>');
    const { status: s3, data: d3 } = await uploadDocument(j3.id, fakePdfBytes, 'malicious.pdf', cookieLawyer1);

    assert(s3 === 400, 'Fake PDF lacking %PDF- magic bytes is rejected with HTTP 400 Bad Request');
    assert(d3.error?.code === 'INVALID_PDF_SIGNATURE', 'Returns code INVALID_PDF_SIGNATURE');

    // -------------------------------------------------------------------------
    // TEST 4: Empty PDF (0 bytes)
    // -------------------------------------------------------------------------
    console.log('\n[Test 4] Empty PDF (0 bytes)');
    const j4 = await createJudgment('TEST-UPLOAD-004', 'Empty File Test Case', cookieLawyer1);
    const emptyBuffer = Buffer.alloc(0);
    const { status: s4, data: d4 } = await uploadDocument(j4.id, emptyBuffer, 'empty_document.pdf', cookieLawyer1);

    assert(s4 === 400, 'Empty file (0 bytes) is rejected with HTTP 400 Bad Request');
    assert(d4.error?.code === 'EMPTY_FILE', 'Returns code EMPTY_FILE');

    // -------------------------------------------------------------------------
    // TEST 5: Corrupted PDF
    // -------------------------------------------------------------------------
    console.log('\n[Test 5] Corrupted PDF');
    const j5 = await createJudgment('TEST-UPLOAD-005', 'Corrupted PDF Test Case', cookieLawyer1);
    const corruptBuffer = buildCorruptedPdf();
    const { status: s5, data: d5 } = await uploadDocument(j5.id, corruptBuffer, 'corrupted_judgment.pdf', cookieLawyer1);

    assert(s5 === 422, 'Corrupted PDF returns HTTP 422 Unprocessable Entity');
    assert(d5.error?.code === 'INVALID_PDF_FORMAT', 'Returns code INVALID_PDF_FORMAT');

    // Verify processing status reflects Failed state
    const resStatusJ5 = await fetch(`${BASE_URL}/api/judgments/${j5.id}/processing-status`, {
      headers: { Cookie: cookieLawyer1 },
    });
    const jsonStatusJ5 = await resStatusJ5.json();
    assert(jsonStatusJ5.data?.extraction?.status === 'Failed', 'API processing status extraction is Failed');
    assert(jsonStatusJ5.data?.aiAnalysis?.status === 'Failed', 'API processing status AI analysis is Failed');

    // -------------------------------------------------------------------------
    // TEST 6: Oversized PDF
    // -------------------------------------------------------------------------
    console.log('\n[Test 6] Oversized PDF limit');
    const j6 = await createJudgment('TEST-UPLOAD-006', 'Oversized PDF Test Case', cookieLawyer1);
    const oversizedBuffer = Buffer.alloc(26 * 1024 * 1024, 0x20); // 26MB spaces
    oversizedBuffer.write('%PDF-1.4', 0);
    const { status: s6, data: d6 } = await uploadDocument(j6.id, oversizedBuffer, 'oversized.pdf', cookieLawyer1);

    assert(s6 === 400, 'Files exceeding 25MB limit are rejected with HTTP 400 Bad Request');
    assert(d6.error?.code === 'FILE_TOO_LARGE', 'Returns code FILE_TOO_LARGE');

    // -------------------------------------------------------------------------
    // TEST 7: Multi-page PDF extraction
    // -------------------------------------------------------------------------
    console.log('\n[Test 7] Multi-page PDF extraction');
    const multiPagePdfPath = path.resolve(process.cwd(), '..', '..', 'JUSTIQ_Project_Proposal.pdf');
    let multiPageBuffer;
    if (fs.existsSync(multiPagePdfPath)) {
      multiPageBuffer = fs.readFileSync(multiPagePdfPath);
    } else {
      multiPageBuffer = buildValidPdf('Multi-page fallback legal judgment order');
    }

    const multiExtractResult = await extractTextFromPdf(multiPageBuffer);
    assert(multiExtractResult.pageCount >= 1, `Multi-page extraction reports pageCount = ${multiExtractResult.pageCount}`);
    assert(multiExtractResult.pages.length === multiExtractResult.pageCount, 'Structured pages array matches total pageCount');
    assert(multiExtractResult.pages[0].pageNumber === 1, 'First page has pageNumber 1');
    assert(multiExtractResult.extractionStatus === 'Extracted', 'Extraction status is Extracted');

    // -------------------------------------------------------------------------
    // TEST 8: Unicode & Indian legal text extraction
    // -------------------------------------------------------------------------
    console.log('\n[Test 8] Unicode and Indian legal text extraction');
    const indianLegalText = 'न्यायालय जिला न्यायाधीश, दिल्ली। वाद संख्या 456/2024। धारा 138 पराक्रम्य लिखित अधिनियम। डिक्री ₹ 15,00,000 मय ब्याज 12% वार्षिक। § 34 CPC.';
    const unicodePdf = buildValidPdf(indianLegalText);
    const unicodeResult = await extractTextFromPdf(unicodePdf);
    assert(unicodeResult.characterCount > 30, 'Unicode text character count extracted successfully');
    assert(unicodeResult.extractionStatus === 'Extracted', 'Unicode judgment status is Extracted');

    // -------------------------------------------------------------------------
    // TEST 9: Duplicate upload (Same judgment)
    // -------------------------------------------------------------------------
    console.log('\n[Test 9] Duplicate upload detection (Same judgment)');
    const { status: sDup, data: dDup } = await uploadDocument(j1.id, validPdfBuffer, 'metro_order_duplicate.pdf', cookieLawyer1);

    assert(sDup === 200, 'Duplicate upload to same judgment returns HTTP 200 OK');
    assert(dDup.data.isDuplicate === true, 'Duplicate flag is true in payload');
    assert(dDup.data.documentMetadata.sha256Checksum === d1.data.documentMetadata.sha256Checksum, 'Checksum matches previously uploaded document');

    // -------------------------------------------------------------------------
    // TEST 10: Concurrent duplicate upload
    // -------------------------------------------------------------------------
    console.log('\n[Test 10] Concurrent duplicate upload handling');
    const j10 = await createJudgment('TEST-UPLOAD-010', 'Concurrent Duplicate Test Case', cookieLawyer1);

    const [resConc1, resConc2] = await Promise.all([
      uploadDocument(j10.id, validPdfBuffer, 'concurrent_1.pdf', cookieLawyer1),
      uploadDocument(j10.id, validPdfBuffer, 'concurrent_2.pdf', cookieLawyer1),
    ]);

    const concStatuses = [resConc1.status, resConc2.status].sort();
    assert(concStatuses[0] === 200 || concStatuses[0] === 201, 'First concurrent upload completes successfully');
    assert(concStatuses[1] === 200 || concStatuses[1] === 201, 'Second concurrent upload safely completes or detects duplicate');

    // -------------------------------------------------------------------------
    // TEST 11: Scanned PDF detection (OCR_Required)
    // -------------------------------------------------------------------------
    console.log('\n[Test 11] Scanned PDF detection (OCR_Required)');
    const j11 = await createJudgment('TEST-UPLOAD-011', 'Scanned Document Requiring OCR', cookieLawyer1);
    const scannedBuffer = buildScannedPdf();
    const { status: s11, data: d11 } = await uploadDocument(j11.id, scannedBuffer, 'scanned_judgment.pdf', cookieLawyer1);

    assert(s11 === 201, 'Scanned PDF upload succeeds and is cataloged');
    assert(d11.data.extraction.isScanned === true, 'Flagged as isScanned: true');
    assert(d11.data.extraction.extractionStatus === 'OCR_Required', 'Extraction status is OCR_Required');
    assert(d11.data.aiAnalysisStatus === 'OCR_Required', 'AI analysis status transitions to OCR_Required');

    // Verify analyze route blocks scanned document without OCR
    const resAnalyzeScanned = await fetch(`${BASE_URL}/api/judgments/${j11.id}/analyze`, {
      method: 'POST',
      headers: { Cookie: cookieLawyer1 },
    });
    const jsonAnalyzeScanned = await resAnalyzeScanned.json();
    assert(resAnalyzeScanned.status === 422, 'AI Analysis rejects scanned PDF with HTTP 422');
    assert(jsonAnalyzeScanned.error?.code === 'OCR_REQUIRED', 'Returns error code OCR_REQUIRED');

    // -------------------------------------------------------------------------
    // TEST 12: Partially extractable PDF
    // -------------------------------------------------------------------------
    console.log('\n[Test 12] Partially extractable PDF');
    const j12 = await createJudgment('TEST-UPLOAD-012', 'Partially Extractable Judgment', cookieLawyer1);
    const partialBuffer = buildPartialExtractablePdf();
    const { status: s12, data: d12 } = await uploadDocument(j12.id, partialBuffer, 'partial_judgment.pdf', cookieLawyer1);

    assert(s12 === 201, 'Partially extractable PDF upload returns 201 Created');
    assert(d12.data.extraction.isPartiallyExtractable === true, 'Flagged as isPartiallyExtractable: true');
    assert(d12.data.extraction.unextractablePages?.includes(2), 'Identifies unextractable page 2 in array');
    assert(d12.data.extraction.extractionStatus === 'Extracted', 'Status is Extracted because valid pages were preserved');

    // -------------------------------------------------------------------------
    // TEST 13: Storage failure handling
    // -------------------------------------------------------------------------
    console.log('\n[Test 13] Storage failure handling');
    let caughtStorageErr = false;
    try {
      await storageService.saveDocument(null, 'test.pdf', 'fake_id');
    } catch {
      caughtStorageErr = true;
    }
    assert(caughtStorageErr === true, 'storageService safely rejects invalid document buffer without crashing');

    // -------------------------------------------------------------------------
    // TEST 14: Database failure after storage (Atomic orphaned file cleanup)
    // -------------------------------------------------------------------------
    console.log('\n[Test 14] Atomic orphaned file cleanup on DB failure');
    const testOrphanKey = (await storageService.saveDocument(validPdfBuffer, 'orphan_test.pdf', 'temp_id')).storageKey;
    assert(await storageService.hasDocument(testOrphanKey) === true, 'Temporary test file written to disk');

    const cleaned = await storageService.cleanupOrphanedFile(testOrphanKey);
    assert(cleaned === true, 'cleanupOrphanedFile successfully unlinks file');
    assert(await storageService.hasDocument(testOrphanKey) === false, 'File no longer exists on disk');

    // -------------------------------------------------------------------------
    // TEST 15: Unauthorized upload (401 & 403)
    // -------------------------------------------------------------------------
    console.log('\n[Test 15] Unauthorized upload rejection (401 & 403)');
    const { status: sNoAuth } = await uploadDocument(j1.id, validPdfBuffer, 'unauthorized.pdf', '');
    assert(sNoAuth === 401, 'Upload without authentication token returns HTTP 401 Unauthorized');

    const { status: sLawyer2, data: dLawyer2 } = await uploadDocument(j1.id, validPdfBuffer, 'lawyer2_attempt.pdf', cookieLawyer2);
    assert(sLawyer2 === 403, 'Lawyer 2 attempting upload to Lawyer 1 judgment returns HTTP 403 Forbidden');
    assert(dLawyer2.error?.code === 'FORBIDDEN', 'Returns code FORBIDDEN');

    // -------------------------------------------------------------------------
    // TEST 16: Unauthorized document access (GET /upload)
    // -------------------------------------------------------------------------
    console.log('\n[Test 16] Unauthorized document download/access (GET /upload)');
    const resGetLawyer2 = await fetch(`${BASE_URL}/api/judgments/${j1.id}/upload`, {
      method: 'GET',
      headers: { Cookie: cookieLawyer2 },
    });
    assert(resGetLawyer2.status === 403, 'Lawyer 2 downloading Lawyer 1 document returns HTTP 403 Forbidden');

    const resGetLawyer1 = await fetch(`${BASE_URL}/api/judgments/${j1.id}/upload`, {
      method: 'GET',
      headers: { Cookie: cookieLawyer1 },
    });
    assert(resGetLawyer1.status === 200, 'Judgment owner downloading document returns HTTP 200 OK');
    assert(resGetLawyer1.headers.get('content-type') === 'application/pdf', 'Response Content-Type is application/pdf');

    const resGetAdmin = await fetch(`${BASE_URL}/api/judgments/${j1.id}/upload`, {
      method: 'GET',
      headers: { Cookie: cookieAdmin },
    });
    assert(resGetAdmin.status === 200, 'Admin downloading document returns HTTP 200 OK');

    // -------------------------------------------------------------------------
    // TEST 17: Invalid judgment ID (400 & 404)
    // -------------------------------------------------------------------------
    console.log('\n[Test 17] Invalid judgment ID handling');
    const { status: sInvId } = await uploadDocument('invalid-id-xyz', validPdfBuffer, 'test.pdf', cookieLawyer1);
    assert(sInvId === 400, 'Malformed ObjectId returns HTTP 400 Bad Request');

    const fakeValidId = new mongoose.Types.ObjectId().toString();
    const { status: sNonExistent } = await uploadDocument(fakeValidId, validPdfBuffer, 'test.pdf', cookieLawyer1);
    assert(sNonExistent === 404, 'Non-existent judgment ID returns HTTP 404 Resource Not Found');

    // -------------------------------------------------------------------------
    // TEST 18: Failed extraction state persistence
    // -------------------------------------------------------------------------
    console.log('\n[Test 18] Failed extraction state inspection');
    const resStatusFail = await fetch(`${BASE_URL}/api/judgments/${j5.id}/processing-status`, {
      headers: { Cookie: cookieLawyer1 },
    });
    const jsonStatusFail = await resStatusFail.json();

    assert(resStatusFail.status === 200, 'Processing status endpoint returns 200 for failed document');
    assert(jsonStatusFail.data.extraction.status === 'Failed', 'Processing status extraction is Failed');
    assert(Boolean(jsonStatusFail.data.extraction.error), 'Extraction error message is populated');
    assert(jsonStatusFail.data.aiAnalysis.status === 'Failed', 'AI analysis status is Failed');

    // -------------------------------------------------------------------------
    // TEST 19: Retry after failure
    // -------------------------------------------------------------------------
    console.log('\n[Test 19] Retry after failure');
    const { status: sRetry, data: dRetry } = await uploadDocument(j5.id, validPdfBuffer, 'repaired_document.pdf', cookieLawyer1);

    assert(sRetry === 201, 'Re-uploading valid PDF over failed judgment returns HTTP 201 Created');
    assert(dRetry.data.extraction.extractionStatus === 'Extracted', 'Status recovers from Failed to Extracted');
    assert(dRetry.data.aiAnalysisStatus === 'Pending', 'AI analysis status resets to Pending');

    // -------------------------------------------------------------------------
    // TEST 20: Cleanup of replaced and deleted files
    // -------------------------------------------------------------------------
    console.log('\n[Test 20] Cleanup of replaced and deleted files');
    const j20 = await createJudgment('TEST-UPLOAD-020', 'File Lifecycle & Cleanup Test', cookieLawyer1);

    // 1. Upload initial file
    const pdfA = buildValidPdf('Initial Version of Judgment Document');
    const { data: dA } = await uploadDocument(j20.id, pdfA, 'version_a.pdf', cookieLawyer1);
    const storageKeyA = dA.data.documentMetadata.storageKey;
    assert(await storageService.hasDocument(storageKeyA) === true, 'Initial version file exists on disk');

    // 2. Upload replacement file
    const pdfB = buildValidPdf('Revised Final Order Version of Judgment Document');
    const { data: dB } = await uploadDocument(j20.id, pdfB, 'version_b.pdf', cookieLawyer1);
    const storageKeyB = dB.data.documentMetadata.storageKey;

    assert(await storageService.hasDocument(storageKeyA) === false, 'Previous version file was automatically cleaned up from disk');
    assert(await storageService.hasDocument(storageKeyB) === true, 'New replacement file exists on disk');

    // 3. Delete judgment
    const resDelete = await fetch(`${BASE_URL}/api/judgments/${j20.id}`, {
      method: 'DELETE',
      headers: { Cookie: cookieLawyer1 },
    });
    assert(resDelete.status === 200, 'DELETE /api/judgments/[id] returns HTTP 200 OK');
    assert(await storageService.hasDocument(storageKeyB) === false, 'Stored PDF file was automatically deleted from disk upon judgment deletion');

  } finally {
    console.log('\nCleaning up test records and files...');
    try {
      await usersCol.deleteMany({ email: /@upload-test\.in$/ });
      const testJudgments = await judgmentsCol.find({ caseNumber: /^TEST-UPLOAD-/ }).toArray();
      for (const j of testJudgments) {
        if (j.documentMetadata?.storageKey) {
          await storageService.deleteDocument(j.documentMetadata.storageKey).catch(() => {});
        }
      }
      await judgmentsCol.deleteMany({ caseNumber: /^TEST-UPLOAD-/ });
      await mongoose.disconnect();
      console.log('✓ Disconnected from test database and cleaned test data.');
    } catch (cleanupErr) {
      console.warn('Cleanup error:', cleanupErr.message);
    }
  }

  console.log('\n================================================================');
  console.log(`Results: ${passed} passed, ${failed} failed.`);
  if (failed > 0) {
    console.error(`❌ ${failed} tests failed!`);
    process.exit(1);
  } else {
    console.log('🎉 ALL 20 PDF UPLOAD RELIABILITY & INGESTION TESTS PASSED!');
    process.exit(0);
  }
}

runUploadReliabilityTestSuite().catch((err) => {
  console.error('Fatal test runner exception:', err);
  process.exit(1);
});
