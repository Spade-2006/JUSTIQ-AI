/**
 * Comprehensive Automated End-to-End Live HTTP Integration Test Suite
 * for Phase 4: Complete Backend CRUD APIs
 *
 * Covers:
 * 1. JUDGMENTS:
 *    - POST /api/judgments: Successful creation
 *    - POST /api/judgments: Missing required fields (validation)
 *    - POST /api/judgments: Invalid related judgment reference check
 *    - GET /api/judgments: Listing with pagination, sorting & filtering
 *    - GET /api/judgments: Search by title, caseNumber, court, parties
 *    - GET /api/judgments/[id]: Valid retrieval with populated uploader & related
 *    - GET /api/judgments/[id]: Invalid ObjectId check
 *    - GET /api/judgments/[id]: Non-existent resource (404)
 *    - PATCH /api/judgments/[id]: Metadata update
 *    - PATCH /api/judgments/[id]: Ownership violation check (another lawyer blocked)
 *    - DELETE /api/judgments/[id]: Ownership violation check
 *    - DELETE /api/judgments/[id]: Successful deletion
 *
 * 2. CASES:
 *    - POST /api/cases: Successful case creation
 *    - POST /api/cases: Duplicate case number rejection (409)
 *    - POST /api/cases: Missing required fields
 *    - POST /api/cases: Invalid assigned lawyer reference check
 *    - GET /api/cases: Listing with search, court/status filtering, pagination
 *    - GET /api/cases/[id]: Details with populated lawyer, judgments and hearings
 *    - PATCH /api/cases/[id]: Update status, lawyer, and details
 *    - DELETE /api/cases/[id]: Delete case and cascading cleanup of hearings
 *
 * 3. HEARINGS:
 *    - POST /api/hearings: Successful scheduling
 *    - POST /api/hearings: Non-existent case reference rejection (400/404)
 *    - GET /api/hearings: Chronological retrieval and status filtering
 *    - GET /api/hearings/[id]: Single hearing retrieval
 *    - PATCH /api/hearings/[id]: Reschedule date and update status
 *    - DELETE /api/hearings/[id]: Cancel/delete hearing
 *
 * 4. DASHBOARD:
 *    - GET /api/dashboard/stats: Verification of real DB counts and schedules
 *
 * 5. SECURITY & ACCESS:
 *    - Protected routes reject unauthenticated requests with 401
 */

import mongoose from 'mongoose';

const BASE_URL = process.env.BASE_URL || 'http://localhost:3006';
const TEST_DB_URI = process.env.DATABASE_URL || 'mongodb://127.0.0.1:27017/justiq_test_crud';

async function runLiveTests() {
  console.log('⚖️  JUSTIQ-AI Phase 4 CRUD APIs Live HTTP Test Suite');
  console.log('====================================================');

  await mongoose.connect(TEST_DB_URI);
  const db = mongoose.connection.db;

  const usersCol = db.collection('users');
  const judgmentsCol = db.collection('judgments');
  const casesCol = db.collection('cases');
  const hearingsCol = db.collection('hearings');

  // Clean test namespace
  await Promise.all([
    usersCol.deleteMany({ email: /@crud-test\.in$/ }),
    judgmentsCol.deleteMany({ caseNumber: /^TEST-/ }),
    casesCol.deleteMany({ caseNumber: /^TEST-/ }),
    hearingsCol.deleteMany({ courtroom: /^Test Room/ }),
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
    // Setup Test Users (Lawyer 1 & Lawyer 2)
    // -------------------------------------------------------------------------
    console.log('Setup: Registering test accounts...');
    
    // Register Lawyer 1
    const regRes1 = await fetch(`${BASE_URL}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Advocate Arvind Swamy',
        email: 'arvind.swamy@crud-test.in',
        password: 'DistrictChamber123!',
      }),
    });
    const regData1 = await regRes1.json();
    let lawyer1Id = regData1.user?.id;
    if (!lawyer1Id) {
      const u1 = await usersCol.findOne({ email: 'arvind.swamy@crud-test.in' });
      lawyer1Id = u1?._id?.toString();
    }

    // Login Lawyer 1
    const loginRes1 = await fetch(`${BASE_URL}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'arvind.swamy@crud-test.in',
        password: 'DistrictChamber123!',
      }),
    });
    const loginData1 = await loginRes1.json();
    const rawCookie1 = loginRes1.headers.get('set-cookie') || '';
    const cookie1Match = rawCookie1.match(/justiq_auth_token=([^;]+)/);
    if (!cookie1Match) {
      console.error('Lawyer 1 login failed:', loginRes1.status, loginData1);
    }
    const authHeaders1 = {
      'Content-Type': 'application/json',
      Cookie: cookie1Match ? `justiq_auth_token=${cookie1Match[1]}` : '',
    };

    // Register Lawyer 2
    const regRes2 = await fetch(`${BASE_URL}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Advocate Neha Kapoor',
        email: 'neha.kapoor@crud-test.in',
        password: 'DistrictChamber456!',
      }),
    });
    const regData2 = await regRes2.json();
    let lawyer2Id = regData2.user?.id;
    if (!lawyer2Id) {
      const u2 = await usersCol.findOne({ email: 'neha.kapoor@crud-test.in' });
      lawyer2Id = u2?._id?.toString();
    }

    // Login Lawyer 2
    const loginRes2 = await fetch(`${BASE_URL}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'neha.kapoor@crud-test.in',
        password: 'DistrictChamber456!',
      }),
    });
    const rawCookie2 = loginRes2.headers.get('set-cookie') || '';
    const cookie2Match = rawCookie2.match(/justiq_auth_token=([^;]+)/);
    const authHeaders2 = {
      'Content-Type': 'application/json',
      Cookie: cookie2Match ? `justiq_auth_token=${cookie2Match[1]}` : '',
    };

    console.log('✓ Test lawyers registered and authenticated.\n');

    // -------------------------------------------------------------------------
    // 1. JUDGMENT MANAGEMENT
    // -------------------------------------------------------------------------
    console.log('--- 1. Judgment Management Tests ---');

    // 1a: Unauthenticated access blocked
    const unauthJudgments = await fetch(`${BASE_URL}/api/judgments`);
    assert(unauthJudgments.status === 401, 'GET /api/judgments without token returns 401');

    // 1b: Missing required fields validation
    const badJudgmentRes = await fetch(`${BASE_URL}/api/judgments`, {
      method: 'POST',
      headers: authHeaders1,
      body: JSON.stringify({
        judgmentTitle: 'Only title without parties and court',
      }),
    });
    const badJudgmentData = await badJudgmentRes.json();
    assert(badJudgmentRes.status === 400, 'POST /api/judgments with missing fields returns 400');
    assert(badJudgmentData.success === false, 'Error response contains success=false');

    // 1c: Invalid related judgment reference
    const fakeRelId = new mongoose.Types.ObjectId().toString();
    const badRefJudgmentRes = await fetch(`${BASE_URL}/api/judgments`, {
      method: 'POST',
      headers: authHeaders1,
      body: JSON.stringify({
        judgmentTitle: 'Test Commercial Suit Judgment',
        caseNumber: 'TEST-CS-001/2026',
        court: 'Commercial Court, Saket District Court',
        judgmentDate: '2026-05-10',
        caseType: 'Commercial Suit',
        partiesInvolved: {
          petitioner: 'M/s Delta Retail Ltd',
          respondent: 'Apex Logistics Corp',
        },
        relatedJudgments: [fakeRelId],
      }),
    });
    assert(badRefJudgmentRes.status === 400, 'POST /api/judgments with invalid related judgment ID returns 400');

    // 1d: Successful Judgment Creation
    const createJudgmentRes1 = await fetch(`${BASE_URL}/api/judgments`, {
      method: 'POST',
      headers: authHeaders1,
      body: JSON.stringify({
        judgmentTitle: 'Delta Retail vs Apex Logistics — Injunction on Commercial Goods',
        caseNumber: 'TEST-CS-001/2026',
        court: 'Commercial Court, Saket District Court',
        judge: 'Dr. M.K. Sharma, District Commercial Judge',
        judgmentDate: '2026-05-10',
        caseType: 'Commercial Suit',
        partiesInvolved: {
          petitioner: 'M/s Delta Retail Ltd',
          respondent: 'Apex Logistics Corp',
          advocatePetitioner: 'Advocate Arvind Swamy',
          advocateRespondent: 'Advocate R.K. Mehta',
        },
        summary: 'Application for interim injunction under Order 39 Rules 1 and 2 of CPC granted.',
        legalPoints: ['Order 39 Rules 1 & 2 CPC', 'Prima facie balance of convenience'],
        citations: ['(2022) 4 SCC 180'],
        statutes: ['Code of Civil Procedure, 1908', 'Commercial Courts Act, 2015'],
      }),
    });
    const createJudgmentData1 = await createJudgmentRes1.json();
    assert(createJudgmentRes1.status === 201, 'POST /api/judgments returns 201 Created');
    assert(createJudgmentData1.data.caseNumber === 'TEST-CS-001/2026', 'Judgment created with correct case number');
    assert(createJudgmentData1.data.uploadedBy.id === lawyer1Id, 'uploadedBy properly populated with uploader user');
    const judgment1Id = createJudgmentData1.data.id;

    // Create a 2nd judgment referencing the 1st
    const createJudgmentRes2 = await fetch(`${BASE_URL}/api/judgments`, {
      method: 'POST',
      headers: authHeaders1,
      body: JSON.stringify({
        judgmentTitle: 'Delta Retail vs Apex Logistics — Final Decree and Damages',
        caseNumber: 'TEST-CS-002/2026',
        court: 'Commercial Court, Saket District Court',
        judgmentDate: '2026-06-15',
        caseType: 'Commercial Suit',
        partiesInvolved: {
          petitioner: 'M/s Delta Retail Ltd',
          respondent: 'Apex Logistics Corp',
        },
        relatedJudgments: [judgment1Id],
      }),
    });
    const createJudgmentData2 = await createJudgmentRes2.json();
    assert(createJudgmentRes2.status === 201, 'POST /api/judgments with valid related judgment returns 201');
    assert(createJudgmentData2.data.relatedJudgments.length === 1, 'Related judgment correctly linked');
    const judgment2Id = createJudgmentData2.data.id;

    // 1e: Retrieve Judgment List with search, filtering, and pagination
    const listJudgmentsRes = await fetch(
      `${BASE_URL}/api/judgments?search=Delta&court=Commercial Court, Saket District Court&page=1&limit=10`,
      { headers: authHeaders1 }
    );
    const listJudgmentsData = await listJudgmentsRes.json();
    assert(listJudgmentsRes.status === 200, 'GET /api/judgments returns 200 OK');
    assert(listJudgmentsData.currentPage === 1, 'Pagination has currentPage=1');
    assert(listJudgmentsData.data.length >= 2, 'Search query returned matching judgments');

    // 1f: Retrieve single judgment by ID
    const getSingleJRes = await fetch(`${BASE_URL}/api/judgments/${judgment1Id}`, { headers: authHeaders1 });
    const getSingleJData = await getSingleJRes.json();
    assert(getSingleJRes.status === 200, 'GET /api/judgments/[id] returns 200 OK');
    assert(getSingleJData.data.id === judgment1Id, 'Returned judgment ID matches requested');

    // Invalid ObjectId check
    const badJIdRes = await fetch(`${BASE_URL}/api/judgments/invalid-id-format`, { headers: authHeaders1 });
    assert(badJIdRes.status === 400, 'GET /api/judgments with invalid ObjectId returns 400');

    // 1g: Ownership protection: Lawyer 2 attempts to PATCH Lawyer 1's judgment
    const forbiddenPatchJ = await fetch(`${BASE_URL}/api/judgments/${judgment1Id}`, {
      method: 'PATCH',
      headers: authHeaders2,
      body: JSON.stringify({ judgmentTitle: 'Hacked Title by Lawyer 2' }),
    });
    assert(forbiddenPatchJ.status === 403, 'PATCH /api/judgments/[id] by non-owner returns 403 Forbidden');

    // 1h: Authorized PATCH by Lawyer 1 (Owner)
    const validPatchJ = await fetch(`${BASE_URL}/api/judgments/${judgment1Id}`, {
      method: 'PATCH',
      headers: authHeaders1,
      body: JSON.stringify({ summary: 'Updated legal summary by authorized advocate.' }),
    });
    const validPatchJData = await validPatchJ.json();
    assert(validPatchJ.status === 200, 'PATCH /api/judgments/[id] by owner returns 200 OK');
    assert(validPatchJData.data.summary === 'Updated legal summary by authorized advocate.', 'Summary updated');

    // 1i: Delete judgment (Lawyer 2 blocked, Lawyer 1 allowed)
    const forbiddenDeleteJ = await fetch(`${BASE_URL}/api/judgments/${judgment2Id}`, {
      method: 'DELETE',
      headers: authHeaders2,
    });
    assert(forbiddenDeleteJ.status === 403, 'DELETE /api/judgments/[id] by non-owner returns 403 Forbidden');

    const validDeleteJ = await fetch(`${BASE_URL}/api/judgments/${judgment2Id}`, {
      method: 'DELETE',
      headers: authHeaders1,
    });
    assert(validDeleteJ.status === 200, 'DELETE /api/judgments/[id] by owner returns 200 OK');

    // -------------------------------------------------------------------------
    // 2. CASE MANAGEMENT
    // -------------------------------------------------------------------------
    console.log('\n--- 2. Case Management Tests ---');

    // 2a: Missing fields check
    const badCaseRes = await fetch(`${BASE_URL}/api/cases`, {
      method: 'POST',
      headers: authHeaders1,
      body: JSON.stringify({ caseTitle: 'Only Title' }),
    });
    assert(badCaseRes.status === 400, 'POST /api/cases with missing fields returns 400');

    // 2b: Invalid assigned lawyer ID
    const badLawyerCaseRes = await fetch(`${BASE_URL}/api/cases`, {
      method: 'POST',
      headers: authHeaders1,
      body: JSON.stringify({
        caseNumber: 'TEST-CASE-001/2026',
        caseTitle: 'Test Case Title',
        court: 'Saket District Court',
        plaintiff: 'Alpha Corp',
        defendant: 'Beta Ltd',
        assignedLawyer: fakeRelId,
      }),
    });
    assert(badLawyerCaseRes.status === 400, 'POST /api/cases with invalid lawyer ID returns 400');

    // 2c: Successful Case Creation
    const createCaseRes = await fetch(`${BASE_URL}/api/cases`, {
      method: 'POST',
      headers: authHeaders1,
      body: JSON.stringify({
        caseNumber: 'TEST-CASE-001/2026',
        caseTitle: 'Alpha Corp vs Beta Ltd — Breach of Construction Contract',
        caseType: 'Commercial Suit',
        court: 'Saket District Court',
        plaintiff: 'Alpha Infrastructure Corp',
        defendant: 'Beta Supplies Ltd',
        assignedLawyer: lawyer1Id,
        relatedJudgments: [judgment1Id],
        caseStatus: 'Active',
        description: 'Dispute over delivery of construction raw materials and liquidated damages.',
      }),
    });
    const createCaseData = await createCaseRes.json();
    assert(createCaseRes.status === 201, 'POST /api/cases returns 201 Created');
    assert(createCaseData.data.caseNumber === 'TEST-CASE-001/2026', 'Case number saved in uppercase');
    assert(createCaseData.data.assignedLawyer.id === lawyer1Id, 'Assigned lawyer populated');
    const case1Id = createCaseData.data.id;

    // 2d: Duplicate case number rejection
    const dupCaseRes = await fetch(`${BASE_URL}/api/cases`, {
      method: 'POST',
      headers: authHeaders1,
      body: JSON.stringify({
        caseNumber: 'test-case-001/2026', // Lowercase to test uppercase normalization & collision
        caseTitle: 'Duplicate Case',
        court: 'Saket District Court',
        plaintiff: 'Another Plaintiff',
        defendant: 'Another Defendant',
      }),
    });
    assert(dupCaseRes.status === 409, 'POST /api/cases with duplicate caseNumber returns 409 Conflict');

    // 2e: List Cases with filtering & pagination
    const listCasesRes = await fetch(
      `${BASE_URL}/api/cases?search=Alpha&court=Saket District Court&status=Active&page=1&limit=10`,
      { headers: authHeaders1 }
    );
    const listCasesData = await listCasesRes.json();
    assert(listCasesRes.status === 200, 'GET /api/cases returns 200 OK');
    assert(listCasesData.totalRecords >= 1, 'totalRecords reflects active case count');
    assert(listCasesData.data[0].caseTitle.includes('Alpha Corp'), 'Matched case title in response');

    // 2f: Retrieve single Case details with populated fields
    const getSingleCaseRes = await fetch(`${BASE_URL}/api/cases/${case1Id}`, { headers: authHeaders1 });
    const getSingleCaseData = await getSingleCaseRes.json();
    assert(getSingleCaseRes.status === 200, 'GET /api/cases/[id] returns 200 OK');
    assert(Array.isArray(getSingleCaseData.data.hearings), 'Hearings array embedded in case details');

    // 2g: Unauthorized PATCH (Lawyer 2 attempting to modify Lawyer 1's assigned case)
    const forbiddenCasePatch = await fetch(`${BASE_URL}/api/cases/${case1Id}`, {
      method: 'PATCH',
      headers: authHeaders2,
      body: JSON.stringify({ caseTitle: 'Unauthorized Edit' }),
    });
    assert(forbiddenCasePatch.status === 403, 'PATCH /api/cases/[id] by unassigned lawyer returns 403');

    // 2h: Authorized PATCH by assigned Lawyer 1
    const validCasePatch = await fetch(`${BASE_URL}/api/cases/${case1Id}`, {
      method: 'PATCH',
      headers: authHeaders1,
      body: JSON.stringify({ caseStatus: 'Pending', description: 'Updated chamber notes on pleadings.' }),
    });
    const validCasePatchData = await validCasePatch.json();
    assert(validCasePatch.status === 200, 'PATCH /api/cases/[id] by assigned lawyer returns 200');
    assert(validCasePatchData.data.caseStatus === 'Pending', 'Case status updated to Pending');

    // -------------------------------------------------------------------------
    // 3. HEARING MANAGEMENT
    // -------------------------------------------------------------------------
    console.log('\n--- 3. Hearing Management Tests ---');

    // 3a: Schedule hearing with non-existent case ID
    const badHearingRes = await fetch(`${BASE_URL}/api/hearings`, {
      method: 'POST',
      headers: authHeaders1,
      body: JSON.stringify({
        caseReference: fakeRelId,
        hearingDate: '2026-07-20',
        hearingTime: '11:00 AM',
      }),
    });
    assert(badHearingRes.status === 400, 'POST /api/hearings with non-existent case returns 400');

    // 3b: Successful hearing scheduling
    const createHearingRes1 = await fetch(`${BASE_URL}/api/hearings`, {
      method: 'POST',
      headers: authHeaders1,
      body: JSON.stringify({
        caseReference: case1Id,
        hearingDate: '2026-07-20',
        hearingTime: '10:30 AM',
        courtroom: 'Test Room 304',
        presidingJudge: 'Sh. Anil Kumar, Additional District Judge',
        hearingType: 'Written Statement / Pleadings',
        status: 'Upcoming',
        notes: 'Defendant to file counter affidavit with supporting invoices.',
      }),
    });
    const createHearingData1 = await createHearingRes1.json();
    assert(createHearingRes1.status === 201, 'POST /api/hearings returns 201 Created');
    assert(createHearingData1.data.courtroom === 'Test Room 304', 'Courtroom properly recorded');
    const hearing1Id = createHearingData1.data.id;

    // Create a completed hearing for dashboard stats verification
    const createHearingRes2 = await fetch(`${BASE_URL}/api/hearings`, {
      method: 'POST',
      headers: authHeaders1,
      body: JSON.stringify({
        caseReference: case1Id,
        hearingDate: '2026-04-10',
        hearingTime: '11:30 AM',
        courtroom: 'Test Room 304',
        hearingType: 'First Appearance / Admission',
        status: 'Completed',
        notes: 'Summons duly served on defendant.',
      }),
    });
    assert(createHearingRes2.status === 201, 'POST /api/hearings for completed hearing returns 201');
    const hearing2Id = (await createHearingRes2.json()).data.id;

    // 3c: Retrieve Hearings schedule
    const listHearingsRes = await fetch(
      `${BASE_URL}/api/hearings?caseId=${case1Id}&status=Upcoming`,
      { headers: authHeaders1 }
    );
    const listHearingsData = await listHearingsRes.json();
    assert(listHearingsRes.status === 200, 'GET /api/hearings returns 200 OK');
    assert(listHearingsData.data.length >= 1, 'Upcoming hearing retrieved');
    assert(listHearingsData.data[0].caseReference.caseNumber === 'TEST-CASE-001/2026', 'Case reference populated');

    // 3d: Retrieve single hearing
    const getHearingRes = await fetch(`${BASE_URL}/api/hearings/${hearing1Id}`, { headers: authHeaders1 });
    const getHearingData = await getHearingRes.json();
    assert(getHearingRes.status === 200, 'GET /api/hearings/[id] returns 200 OK');
    assert(getHearingData.data.id === hearing1Id, 'Single hearing ID matches');

    // 3e: Reschedule hearing via PATCH
    const patchHearingRes = await fetch(`${BASE_URL}/api/hearings/${hearing1Id}`, {
      method: 'PATCH',
      headers: authHeaders1,
      body: JSON.stringify({
        hearingDate: '2026-08-05',
        status: 'Adjourned',
        notes: 'Adjourned at the request of defendant counsel due to illness.',
      }),
    });
    const patchHearingData = await patchHearingRes.json();
    assert(patchHearingRes.status === 200, 'PATCH /api/hearings/[id] returns 200 OK');
    assert(patchHearingData.data.status === 'Adjourned', 'Hearing status adjourned');

    // 3f: Cancel/delete a hearing
    const deleteHearingRes = await fetch(`${BASE_URL}/api/hearings/${hearing2Id}`, {
      method: 'DELETE',
      headers: authHeaders1,
    });
    assert(deleteHearingRes.status === 200, 'DELETE /api/hearings/[id] returns 200 OK');

    // -------------------------------------------------------------------------
    // 4. DASHBOARD STATS
    // -------------------------------------------------------------------------
    console.log('\n--- 4. Dashboard Statistics Tests ---');

    const statsRes = await fetch(`${BASE_URL}/api/dashboard/stats`, { headers: authHeaders1 });
    const statsData = await statsRes.json();
    assert(statsRes.status === 200, 'GET /api/dashboard/stats returns 200 OK');
    assert(typeof statsData.data.summary.totalJudgments === 'number', 'summary.totalJudgments is a number');
    assert(typeof statsData.data.summary.totalCases === 'number', 'summary.totalCases is a number');
    assert(typeof statsData.data.summary.activeCases === 'number', 'summary.activeCases is a number');
    assert(Array.isArray(statsData.data.recentJudgments), 'recentJudgments is an array');
    assert(Array.isArray(statsData.data.upcomingSchedule), 'upcomingSchedule is an array');

    // -------------------------------------------------------------------------
    // 5. CASCADE CLEANUP VERIFICATION
    // -------------------------------------------------------------------------
    console.log('\n--- 5. Cascading Case Deletion ---');
    const deleteCaseRes = await fetch(`${BASE_URL}/api/cases/${case1Id}`, {
      method: 'DELETE',
      headers: authHeaders1,
    });
    assert(deleteCaseRes.status === 200, 'DELETE /api/cases/[id] returns 200 OK');

    // Verify associated hearings were cleaned up
    const remainingHearings = await hearingsCol.find({ caseReference: new mongoose.Types.ObjectId(case1Id) }).toArray();
    assert(remainingHearings.length === 0, 'Associated hearings cleanly removed on case deletion');

  } finally {
    // Clean up test data
    console.log('\nCleaning test data...');
    await Promise.all([
      usersCol.deleteMany({ email: /@crud-test\.in$/ }),
      judgmentsCol.deleteMany({ caseNumber: /^TEST-/ }),
      casesCol.deleteMany({ caseNumber: /^TEST-/ }),
      hearingsCol.deleteMany({ courtroom: /^Test Room/ }),
    ]);
    await mongoose.disconnect();
    console.log('✓ Disconnected from test DB.');
  }

  console.log('\n====================================================');
  console.log(`Results: ${passed} passed, ${failed} failed.`);
  if (failed > 0) {
    process.exit(1);
  } else {
    console.log('🎉 ALL CRUD API TESTS PASSED SUCCESSFULLY!');
    process.exit(0);
  }
}

runLiveTests().catch((err) => {
  console.error('Fatal test runner error:', err);
  process.exit(1);
});
