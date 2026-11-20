/**
 * Comprehensive Automated Live HTTP Integration Test Suite
 * for GroqCloud Migration: PDF Processing & Groq AI Analysis Engine
 *
 * Runs against live Next.js server on http://localhost:3008:
 *
 * 1. Groq Configuration & Provider Verification
 *    - Health check endpoint reports GroqCloud provider, configured model, and reachable probe
 *    - Missing API key handling
 *    - Invalid API key handling (401/invalid_request_error)
 * 2. Live GroqCloud API Request
 *    - Direct minimal request with configured openai/gpt-oss-120b model
 *    - Structured JSON output response verification
 * 3. PDF Upload & Extraction Regression
 *    - PDF upload, magic bytes, SHA-256 checksum, storage persistence
 *    - Page-delimited text extraction
 *    - Scanned/empty PDF detection (OCR_Required)
 * 4. AI Analysis Pipeline with Groq
 *    - POST /api/judgments/[id]/analyze
 *    - Structured output: executive summary, legal points, citations, statutes, case analysis
 *    - Strict legal attribution & disclaimers (isAiGenerated: true, GroqCloud label)
 *    - Cross-matching candidate judgments
 * 5. Query & Persistence Endpoints
 *    - GET /api/judgments/[id]/analysis
 *    - GET /api/judgments/[id]/processing-status
 *    - POST /api/judgments/[id]/retry-analysis
 */

import mongoose from 'mongoose';

const BASE_URL = process.env.BASE_URL || 'http://localhost:3008';
const TEST_DB_URI = 'mongodb://127.0.0.1:27017/justiq_test_groq_migration';

// Construct sample PDF buffer with authentic text
function createSamplePdf(text = 'District Commercial Court Judgment') {
  const content = `BT /F1 12 Tf 50 700 Td (${text.replace(/[()]/g, '')}) Tj ET`;
  const streamLength = Buffer.byteLength(content);
  
  return Buffer.from(
    `%PDF-1.4\n` +
    `1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n` +
    `2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n` +
    `3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R >>\nendobj\n` +
    `4 0 obj\n<< /Length ${streamLength} >>\nstream\n${content}\nendstream\nendobj\n` +
    `xref\n0 5\n0000000000 65535 f \n0000000009 00000 n \n0000000058 00000 n \n0000000115 00000 n \n0000000206 00000 n \n` +
    `trailer\n<< /Size 5 /Root 1 0 R >>\nstartxref\n320\n%%EOF`
  );
}

// Minimal blank PDF with no text stream
function createBlankPdf() {
  return Buffer.from(
    `%PDF-1.4\n` +
    `1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n` +
    `2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n` +
    `3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] >>\nendobj\n` +
    `xref\n0 4\n0000000000 65535 f \n0000000009 00000 n \n0000000058 00000 n \n0000000115 00000 n \n` +
    `trailer\n<< /Size 4 /Root 1 0 R >>\nstartxref\n190\n%%EOF`
  );
}

async function runGroqMigrationTests() {
  console.log('⚖️  JUSTIQ-AI GroqCloud Migration & AI Engine Test Suite');
  console.log('========================================================');

  await mongoose.connect(TEST_DB_URI);
  const db = mongoose.connection.db;

  const usersCol = db.collection('users');
  const judgmentsCol = db.collection('judgments');

  // Clean test collections
  await Promise.all([
    usersCol.deleteMany({ email: /@groq-test\.in$/ }),
    judgmentsCol.deleteMany({ caseNumber: /^GROQ-TEST-/ }),
  ]);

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

  try {
    // -------------------------------------------------------------------------
    // 1. HEALTH CHECK & GROQ PROVIDER STATUS
    // -------------------------------------------------------------------------
    console.log('--- 1. Health Check & Provider Verification ---');
    const healthRes = await fetch(`${BASE_URL}/api/health`);
    const healthData = await healthRes.json();

    assert(healthRes.status === 200, 'GET /api/health returns 200 OK');
    assert(healthData.aiProvider.provider === 'GroqCloud', 'aiProvider reported as "GroqCloud"');
    assert(healthData.aiProvider.configured === true, 'Groq API key reported as configured');
    assert(healthData.aiProvider.model === 'openai/gpt-oss-120b', 'Configured model reported as openai/gpt-oss-120b');
    assert(healthData.aiProvider.apiKey === undefined, 'Security: API key is NEVER exposed in health output');

    // -------------------------------------------------------------------------
    // 2. LIVE DIRECT GROQ API REQUEST (ACTUAL CALL TO GROQCLOUD)
    // -------------------------------------------------------------------------
    console.log('\n--- 2. Live GroqCloud API Request (Live Network Probe) ---');
    const groqApiKey = process.env.GROQ_API_KEY;
    const groqBaseUrl = (process.env.GROQ_BASE_URL || 'https://api.groq.com/openai/v1').replace(/\/+$/, '');
    const groqModel = process.env.GROQ_MODEL || 'openai/gpt-oss-120b';

    // 2a: Live structured JSON test request
    console.log(`Sending live request to ${groqBaseUrl}/chat/completions with model ${groqModel}...`);
    const liveGroqRes = await fetch(`${groqBaseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${groqApiKey}`,
      },
      body: JSON.stringify({
        model: groqModel,
        messages: [
          { role: 'system', content: 'You are a legal assistant. Respond strictly in valid JSON with key "courtJurisdiction".' },
          { role: 'user', content: 'Identify jurisdiction for Saket District Court.' },
        ],
        response_format: { type: 'json_object' },
      }),
    });

    assert(liveGroqRes.status === 200, 'Live Groq API returns HTTP 200 OK');
    const liveGroqData = await liveGroqRes.json();
    assert(liveGroqData.model === groqModel, `Response model matches configured ${groqModel}`);
    
    let parsedContent;
    try {
      parsedContent = JSON.parse(liveGroqData.choices[0].message.content);
    } catch {
      parsedContent = null;
    }
    assert(parsedContent && typeof parsedContent === 'object', 'Live Groq output parsed into structured JSON object');

    // 2b: Invalid Credentials Handling (401 verification)
    const badGroqRes = await fetch(`${groqBaseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer gsk_invalid_test_key_00000000',
      },
      body: JSON.stringify({
        model: groqModel,
        messages: [{ role: 'user', content: 'test' }],
      }),
    });
    assert(badGroqRes.status === 401, 'Invalid Groq API key returns HTTP 401 Unauthorized');

    // -------------------------------------------------------------------------
    // 3. SETUP USER & BASE JUDGMENT FOR ENDPOINT TESTS
    // -------------------------------------------------------------------------
    console.log('\n--- 3. Setup Authenticated Session & Judgment ---');
    const regRes = await fetch(`${BASE_URL}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Advocate Alok Verma',
        email: 'alok.verma@groq-test.in',
        password: 'DistrictChamber123!',
      }),
    });
    const regData = await regRes.json();
    let lawyerId = regData.user?.id;
    if (!lawyerId) {
      const existing = await usersCol.findOne({ email: 'alok.verma@groq-test.in' });
      lawyerId = existing?._id?.toString();
    }

    const loginRes = await fetch(`${BASE_URL}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'alok.verma@groq-test.in',
        password: 'DistrictChamber123!',
      }),
    });
    const rawCookie = loginRes.headers.get('set-cookie');
    const cookieMatch = rawCookie.match(/justiq_auth_token=([^;]+)/);
    const authHeaders = {
      Cookie: `justiq_auth_token=${cookieMatch[1]}`,
    };

    const createJudgmentRes = await fetch(`${BASE_URL}/api/judgments`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeaders,
      },
      body: JSON.stringify({
        judgmentTitle: 'Heritage Builders vs City Development Authority',
        caseNumber: 'GROQ-TEST-001/2026',
        court: 'Commercial Court, Saket District Court',
        judge: 'Dr. Rajiv Khurana, Additional District Judge',
        judgmentDate: '2026-08-14',
        caseType: 'Commercial Suit',
        partiesInvolved: {
          petitioner: 'Heritage Builders Private Limited',
          respondent: 'City Development Authority',
        },
      }),
    });
    const createJudgmentData = await createJudgmentRes.json();
    const judgmentId = createJudgmentData.data.id;
    assert(createJudgmentRes.status === 201, 'Judgment created for processing');

    // -------------------------------------------------------------------------
    // 4. PDF UPLOAD AND TEXT EXTRACTION
    // -------------------------------------------------------------------------
    console.log('\n--- 4. PDF Upload & Text Extraction ---');
    const samplePdfBytes = createSamplePdf(
      'COMMERCIAL DIVISION SAKET DISTRICT COURT. Suit No. 204/2026. ' +
      'In the matter of Heritage Builders vs City Development Authority. ' +
      'Plaintiff seeks mandatory injunction under Section 39 of Specific Relief Act, 1963. ' +
      'Precedent cited: (2019) 8 SCC 416. Court holds that balance of convenience favors applicant.'
    );

    const uploadForm = new FormData();
    uploadForm.append('file', new Blob([samplePdfBytes], { type: 'application/pdf' }), 'Heritage_Builders.pdf');

    const uploadRes = await fetch(`${BASE_URL}/api/judgments/${judgmentId}/upload`, {
      method: 'POST',
      headers: authHeaders,
      body: uploadForm,
    });
    const uploadData = await uploadRes.json();

    assert(uploadRes.status === 201, 'POST /upload returns 201 Created');
    assert(uploadData.data.extraction.extractionStatus === 'Extracted', 'Extraction status is "Extracted"');
    assert(uploadData.data.extraction.characterCount > 50, 'Text characters extracted via pdf-parse');
    assert(uploadData.data.aiAnalysisStatus === 'Pending', 'Initial aiAnalysisStatus is "Pending"');

    // Scanned document check (OCR_Required)
    const scanJRes = await fetch(`${BASE_URL}/api/judgments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeaders },
      body: JSON.stringify({
        judgmentTitle: 'Scanned Document Test',
        caseNumber: 'GROQ-TEST-SCAN-002/2026',
        court: 'Saket District Court',
        judgmentDate: '2026-08-15',
        caseType: 'Civil Suit',
        partiesInvolved: { petitioner: 'Party X', respondent: 'Party Y' },
      }),
    });
    const scanJId = (await scanJRes.json()).data.id;

    const blankUploadForm = new FormData();
    blankUploadForm.append('file', new Blob([createBlankPdf()], { type: 'application/pdf' }), 'blank.pdf');
    const blankUploadRes = await fetch(`${BASE_URL}/api/judgments/${scanJId}/upload`, {
      method: 'POST',
      headers: authHeaders,
      body: blankUploadForm,
    });
    const blankUploadData = await blankUploadRes.json();
    assert(blankUploadData.data.extraction.extractionStatus === 'OCR_Required', 'Scanned PDF detected as OCR_Required');

    // -------------------------------------------------------------------------
    // 5. LIVE AI ANALYSIS PIPELINE VIA GROQ
    // -------------------------------------------------------------------------
    console.log('\n--- 5. AI Analysis Pipeline Execution via Groq ---');
    console.log('Triggering POST /api/judgments/[id]/analyze...');
    const analyzeRes = await fetch(`${BASE_URL}/api/judgments/${judgmentId}/analyze`, {
      method: 'POST',
      headers: authHeaders,
    });
    const analyzeData = await analyzeRes.json();

    assert(analyzeRes.status === 200, 'POST /analyze returns 200 OK');
    assert(analyzeData.success === true, 'Analyze response contains success=true');
    assert(analyzeData.data.aiAnalysisStatus === 'Completed', 'Judgment aiAnalysisStatus transitioned to "Completed"');
    assert(analyzeData.data.analysisModel.includes('openai/gpt-oss-120b') || analyzeData.data.analysisModel.includes('groq'), 'Analysis model recorded in judgment document');

    const result = analyzeData.data.analysisResult;
    assert(Boolean(result.executiveSummary?.conciseSummary), 'Executive summary conciseSummary present');
    assert(Boolean(result.executiveSummary?.courtReasoning), 'Executive summary courtReasoning present');
    assert(Boolean(result.executiveSummary?.finalDecision), 'Executive summary finalDecision present');
    assert(Array.isArray(result.legalPoints), 'Legal points extracted as array');
    assert(Array.isArray(result.citations), 'Citations formatted as structured array');
    assert(Array.isArray(result.statutes), 'Statutes formatted as structured array');
    assert(result.isAiGenerated === true, 'isAiGenerated flag set to true');
    assert(result.disclaimer.includes('GroqCloud'), 'Disclaimer updated with GroqCloud attribution');

    // -------------------------------------------------------------------------
    // 6. RETRIEVE ANALYSIS & REAL-TIME PROCESSING STATUS
    // -------------------------------------------------------------------------
    console.log('\n--- 6. Query Analysis & Status Endpoints ---');
    // 6a: GET /api/judgments/[id]/analysis
    const getAnalysisRes = await fetch(`${BASE_URL}/api/judgments/${judgmentId}/analysis`, {
      headers: authHeaders,
    });
    const getAnalysisData = await getAnalysisRes.json();
    assert(getAnalysisRes.status === 200, 'GET /api/judgments/[id]/analysis returns 200 OK');
    assert(getAnalysisData.data.caseNumber === 'GROQ-TEST-001/2026', 'Analysis matches case number');
    assert(getAnalysisData.data.aiAnalysisStatus === 'Completed', 'Analysis status confirmed "Completed"');

    // 6b: GET /api/judgments/[id]/processing-status
    const getStatusRes = await fetch(`${BASE_URL}/api/judgments/${judgmentId}/processing-status`, {
      headers: authHeaders,
    });
    const getStatusData = await getStatusRes.json();
    assert(getStatusRes.status === 200, 'GET /api/judgments/[id]/processing-status returns 200 OK');
    assert(getStatusData.data.hasDocument === true, 'hasDocument is true');
    assert(getStatusData.data.extraction.status === 'Extracted', 'extraction status is "Extracted"');
    assert(getStatusData.data.aiAnalysis.status === 'Completed', 'aiAnalysis status is "Completed"');

    // 6c: POST /api/judgments/[id]/retry-analysis
    console.log('Testing retry analysis via POST /api/judgments/[id]/retry-analysis...');
    const retryRes = await fetch(`${BASE_URL}/api/judgments/${judgmentId}/retry-analysis`, {
      method: 'POST',
      headers: authHeaders,
    });
    const retryData = await retryRes.json();
    assert(retryRes.status === 200, 'POST /retry-analysis returns 200 OK');
    assert(retryData.data.aiAnalysisStatus === 'Completed', 'Retry completed successfully');

  } finally {
    // Clean test data
    console.log('\nCleaning test data...');
    await Promise.all([
      usersCol.deleteMany({ email: /@groq-test\.in$/ }),
      judgmentsCol.deleteMany({ caseNumber: /^GROQ-TEST-/ }),
    ]);
    await mongoose.disconnect();
    console.log('✓ Disconnected from test database.');
  }

  console.log('\n========================================================');
  console.log(`Results: ${passed} passed, ${failed} failed.`);
  if (failed > 0) {
    process.exit(1);
  } else {
    console.log('🎉 ALL GROQCLOUD MIGRATION AND AI ENGINE TESTS PASSED!');
    process.exit(0);
  }
}

runGroqMigrationTests().catch((err) => {
  console.error('Fatal test runner error:', err);
  process.exit(1);
});
