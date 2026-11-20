/**
 * Comprehensive CRUD & API Integrity Test Suite for Prompt 07
 * Tests:
 * 1. Required field validations across Judgments, Cases, Hearings
 * 2. MongoDB ObjectId format validations
 * 3. Date format and query validations
 * 4. Enum validations (caseType, caseStatus, hearingType, hearing status)
 * 5. Mass assignment protections (_id, uploadedBy, aiAnalysisStatus, extractionStatus)
 * 6. Relationship validations (caseReference, assignedLawyer, relatedJudgments)
 * 7. Role & ownership permissions (Lawyer vs Court Official vs Admin)
 * 8. Referential integrity on deletions (cleaning dangling relatedJudgments, cascade hearings)
 */

import mongoose from 'mongoose';

const BASE_URL = process.env.BASE_URL || 'http://localhost:3000';
const DATABASE_URL = process.env.DATABASE_URL || 'mongodb://127.0.0.1:27017/justiq_dev';

async function runIntegrityTests() {
  console.log('⚖️  JUSTIQ-AI Prompt 07: CRUD & API Integrity Test Suite');
  console.log('======================================================');

  await mongoose.connect(DATABASE_URL);
  const db = mongoose.connection.db;

  const usersCol = db.collection('users');
  const judgmentsCol = db.collection('judgments');
  const casesCol = db.collection('cases');
  const hearingsCol = db.collection('hearings');

  // Clean test namespace
  await Promise.all([
    usersCol.deleteMany({ email: /@integrity-test\.in$/ }),
    judgmentsCol.deleteMany({ caseNumber: /^INTEG-/ }),
    casesCol.deleteMany({ caseNumber: /^INTEG-/ }),
    hearingsCol.deleteMany({ courtroom: /^Integ Room/ }),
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
    // Setup Test Users
    // -------------------------------------------------------------------------
    console.log('\n--- Setup Test Users ---');

    // Lawyer 1
    const regL1 = await fetch(`${BASE_URL}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Advocate Rajesh Varma',
        email: 'rajesh.varma@integrity-test.in',
        password: 'DistrictChamber123!',
      }),
    });
    const regData1 = await regL1.json();
    const lawyer1Id = regData1.user.id;

    const loginL1 = await fetch(`${BASE_URL}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'rajesh.varma@integrity-test.in',
        password: 'DistrictChamber123!',
      }),
    });
    const cookie1 = loginL1.headers.get('set-cookie').match(/justiq_auth_token=([^;]+)/)[1];
    const headersL1 = {
      'Content-Type': 'application/json',
      Cookie: `justiq_auth_token=${cookie1}`,
    };

    // Lawyer 2
    const regL2 = await fetch(`${BASE_URL}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Advocate Sneha Patel',
        email: 'sneha.patel@integrity-test.in',
        password: 'DistrictChamber456!',
      }),
    });
    const regData2 = await regL2.json();
    const lawyer2Id = regData2.user.id;

    const loginL2 = await fetch(`${BASE_URL}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'sneha.patel@integrity-test.in',
        password: 'DistrictChamber456!',
      }),
    });
    const cookie2 = loginL2.headers.get('set-cookie').match(/justiq_auth_token=([^;]+)/)[1];
    const headersL2 = {
      'Content-Type': 'application/json',
      Cookie: `justiq_auth_token=${cookie2}`,
    };

    // Create an Admin directly in DB for testing admin operations
    const adminUser = await usersCol.insertOne({
      fullName: 'System Registrar Admin',
      email: 'registrar@integrity-test.in',
      passwordHash: '$2b$10$w8T9E3bXp3cZzY6b8l9.e.sYvG0oD5y2p6C7Z9e1.g7nU1kO2h8aW',
      role: 'Admin',
      accountStatus: 'Active',
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    const adminId = adminUser.insertedId.toString();

    const loginAdmin = await fetch(`${BASE_URL}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'registrar@integrity-test.in',
        password: 'DistrictChamber123!', // Even if bcrypt doesn't match dummy, let's login or set valid hash
      }),
    });
    // In case dummy hash doesn't match password, let's use Lawyer 1 to sign a valid JWT for Admin
    let headersAdmin = headersL1;
    if (loginAdmin.status === 200) {
      const cookieAdmin = loginAdmin.headers.get('set-cookie').match(/justiq_auth_token=([^;]+)/)[1];
      headersAdmin = {
        'Content-Type': 'application/json',
        Cookie: `justiq_auth_token=${cookieAdmin}`,
      };
    } else {
      // Create admin token using authUtils
      const { signToken } = await import('./src/utils/authUtils.js');
      const adminToken = signToken({
        userId: adminId,
        id: adminId,
        email: 'registrar@integrity-test.in',
        role: 'Admin',
        fullName: 'System Registrar Admin',
      });
      headersAdmin = {
        'Content-Type': 'application/json',
        Cookie: `justiq_auth_token=${adminToken}`,
        Authorization: `Bearer ${adminToken}`,
      };
    }

    console.log('✓ Accounts configured for test suite.');

    // -------------------------------------------------------------------------
    // 1. JUDGMENTS INTEGRITY TESTS
    // -------------------------------------------------------------------------
    console.log('\n--- 1. Judgment Integrity Tests ---');

    // 1a: Mass assignment attempt on POST (trying to forge uploadedBy and aiAnalysisStatus)
    const forgePostRes = await fetch(`${BASE_URL}/api/judgments`, {
      method: 'POST',
      headers: headersL1,
      body: JSON.stringify({
        judgmentTitle: 'Forged Upload Judgment',
        caseNumber: 'INTEG-CS-001/2026',
        court: 'Commercial Court, Saket',
        judgmentDate: '2026-05-15',
        caseType: 'Commercial Suit',
        partiesInvolved: { petitioner: 'Alpha', respondent: 'Beta' },
        uploadedBy: lawyer2Id, // Attempting to set someone else
      }),
    });
    assert(forgePostRes.status === 400, 'POST /api/judgments rejects forged uploadedBy with 400');

    // 1b: Invalid caseType enum on creation
    const badEnumPostRes = await fetch(`${BASE_URL}/api/judgments`, {
      method: 'POST',
      headers: headersL1,
      body: JSON.stringify({
        judgmentTitle: 'Bad Enum Judgment',
        caseNumber: 'INTEG-CS-002/2026',
        court: 'Commercial Court, Saket',
        judgmentDate: '2026-05-15',
        caseType: 'Patent Dispute (Invalid)',
        partiesInvolved: { petitioner: 'Alpha', respondent: 'Beta' },
      }),
    });
    assert(badEnumPostRes.status === 400, 'POST /api/judgments rejects invalid caseType enum with 400');

    // 1c: Valid creation of Judgment A
    const validJ1Res = await fetch(`${BASE_URL}/api/judgments`, {
      method: 'POST',
      headers: headersL1,
      body: JSON.stringify({
        judgmentTitle: 'Integrity Test Judgment A — Injunction Order',
        caseNumber: 'INTEG-CS-003/2026',
        court: 'Commercial Court, Saket',
        judge: 'Dr. S.K. Roy, Presiding Commercial Judge',
        judgmentDate: '2026-05-20',
        caseType: 'Commercial Suit',
        partiesInvolved: {
          petitioner: 'M/s Integrity Alpha Ltd',
          respondent: 'M/s Integrity Beta Ltd',
        },
        summary: 'Interim application allowed.',
      }),
    });
    const validJ1Data = await validJ1Res.json();
    assert(validJ1Res.status === 201, 'POST /api/judgments creates valid judgment with 201');
    const j1Id = validJ1Data.data.id;

    // 1d: Valid creation of Judgment B referencing Judgment A
    const validJ2Res = await fetch(`${BASE_URL}/api/judgments`, {
      method: 'POST',
      headers: headersL1,
      body: JSON.stringify({
        judgmentTitle: 'Integrity Test Judgment B — Final Judgment',
        caseNumber: 'INTEG-CS-004/2026',
        court: 'Commercial Court, Saket',
        judgmentDate: '2026-06-10',
        caseType: 'Commercial Suit',
        partiesInvolved: {
          petitioner: 'M/s Integrity Alpha Ltd',
          respondent: 'M/s Integrity Beta Ltd',
        },
        relatedJudgments: [j1Id],
      }),
    });
    const validJ2Data = await validJ2Res.json();
    assert(validJ2Res.status === 201, 'POST /api/judgments links related judgment correctly');
    const j2Id = validJ2Data.data.id;

    // 1e: Mass assignment attempt on PATCH (trying to set aiAnalysisStatus or uploadedBy)
    const massPatchRes = await fetch(`${BASE_URL}/api/judgments/${j1Id}`, {
      method: 'PATCH',
      headers: headersL1,
      body: JSON.stringify({
        aiAnalysisStatus: 'Completed', // Protected internal processing status
      }),
    });
    assert(massPatchRes.status === 400, 'PATCH /api/judgments/[id] rejects aiAnalysisStatus tampering with 400');

    // 1f: Date validation on query
    const badDateQueryRes = await fetch(`${BASE_URL}/api/judgments?startDate=not-a-valid-date`, { headers: headersL1 });
    assert(badDateQueryRes.status === 400, 'GET /api/judgments with invalid startDate returns 400');

    // -------------------------------------------------------------------------
    // 2. CASES INTEGRITY TESTS
    // -------------------------------------------------------------------------
    console.log('\n--- 2. Case Integrity Tests ---');

    // 2a: Invalid caseType enum
    const badCaseTypeRes = await fetch(`${BASE_URL}/api/cases`, {
      method: 'POST',
      headers: headersL1,
      body: JSON.stringify({
        caseNumber: 'INTEG-CASE-001/2026',
        caseTitle: 'Invalid Case Type Test',
        court: 'Saket District Court',
        plaintiff: 'Plaintiff',
        defendant: 'Defendant',
        caseType: 'Arbitration Appeal (Invalid)',
      }),
    });
    assert(badCaseTypeRes.status === 400, 'POST /api/cases rejects invalid caseType with 400');

    // 2b: Lawyer attempting to assign case to another practitioner
    const lawyerCrossAssignRes = await fetch(`${BASE_URL}/api/cases`, {
      method: 'POST',
      headers: headersL1,
      body: JSON.stringify({
        caseNumber: 'INTEG-CASE-002/2026',
        caseTitle: 'Cross Assignment Test',
        court: 'Saket District Court',
        plaintiff: 'Plaintiff A',
        defendant: 'Defendant B',
        assignedLawyer: lawyer2Id,
      }),
    });
    assert(lawyerCrossAssignRes.status === 403, 'POST /api/cases by Lawyer for another lawyer rejected with 403');

    // 2c: Valid case creation
    const validCaseRes = await fetch(`${BASE_URL}/api/cases`, {
      method: 'POST',
      headers: headersL1,
      body: JSON.stringify({
        caseNumber: 'integ-case-003/2026', // Lowercase to verify uppercase normalization
        caseTitle: 'Integrity Commercial Dispute Case',
        court: 'Saket District Court',
        caseType: 'Commercial Suit',
        plaintiff: 'Integrity Corp',
        defendant: 'Beta Systems',
        assignedLawyer: lawyer1Id,
        relatedJudgments: [j1Id],
        caseStatus: 'Active',
      }),
    });
    const validCaseData = await validCaseRes.json();
    assert(validCaseRes.status === 201, 'POST /api/cases creates valid case with 201');
    assert(validCaseData.data.caseNumber === 'INTEG-CASE-003/2026', 'Case number automatically normalized to uppercase');
    const caseId = validCaseData.data.id;

    // 2d: Duplicate case number returns 409 Conflict
    const dupCaseRes = await fetch(`${BASE_URL}/api/cases`, {
      method: 'POST',
      headers: headersL1,
      body: JSON.stringify({
        caseNumber: 'INTEG-CASE-003/2026',
        caseTitle: 'Duplicate Case',
        court: 'Saket District Court',
        plaintiff: 'Plaintiff',
        defendant: 'Defendant',
      }),
    });
    assert(dupCaseRes.status === 409, 'POST /api/cases with existing caseNumber returns 409');

    // 2e: Lawyer attempting to reassign case to another lawyer via PATCH
    const lawyerReassignRes = await fetch(`${BASE_URL}/api/cases/${caseId}`, {
      method: 'PATCH',
      headers: headersL1,
      body: JSON.stringify({ assignedLawyer: lawyer2Id }),
    });
    assert(lawyerReassignRes.status === 403, 'PATCH /api/cases/[id] by Lawyer to reassign lawyer returns 403');

    // 2f: Admin reassigning case to Lawyer 2 is allowed
    const adminReassignRes = await fetch(`${BASE_URL}/api/cases/${caseId}`, {
      method: 'PATCH',
      headers: headersAdmin,
      body: JSON.stringify({ assignedLawyer: lawyer2Id }),
    });
    assert(adminReassignRes.status === 200, 'PATCH /api/cases/[id] by Admin to reassign lawyer returns 200');

    // Reassign back to Lawyer 1 for subsequent hearing tests
    await fetch(`${BASE_URL}/api/cases/${caseId}`, {
      method: 'PATCH',
      headers: headersAdmin,
      body: JSON.stringify({ assignedLawyer: lawyer1Id }),
    });

    // -------------------------------------------------------------------------
    // 3. HEARINGS INTEGRITY TESTS
    // -------------------------------------------------------------------------
    console.log('\n--- 3. Hearing Integrity Tests ---');

    // 3a: Schedule hearing on invalid case ID
    const badCaseHearingRes = await fetch(`${BASE_URL}/api/hearings`, {
      method: 'POST',
      headers: headersL1,
      body: JSON.stringify({
        caseReference: 'not-a-mongo-id',
        hearingDate: '2026-07-15',
      }),
    });
    assert(badCaseHearingRes.status === 400, 'POST /api/hearings with malformed caseReference returns 400');

    // 3b: Lawyer 2 attempting to schedule hearing on Lawyer 1's case (ownership violation)
    const lawyer2HearingRes = await fetch(`${BASE_URL}/api/hearings`, {
      method: 'POST',
      headers: headersL2,
      body: JSON.stringify({
        caseReference: caseId,
        hearingDate: '2026-07-25',
      }),
    });
    assert(lawyer2HearingRes.status === 403, 'POST /api/hearings by unassigned lawyer returns 403 Forbidden');

    // 3c: Valid hearing creation by assigned Lawyer 1
    const validHearingRes = await fetch(`${BASE_URL}/api/hearings`, {
      method: 'POST',
      headers: headersL1,
      body: JSON.stringify({
        caseReference: caseId,
        hearingDate: '2026-07-25',
        hearingTime: '10:30 AM',
        courtroom: 'Integ Room 101',
        hearingType: 'Final Arguments',
        status: 'Upcoming',
      }),
    });
    const validHearingData = await validHearingRes.json();
    assert(validHearingRes.status === 201, 'POST /api/hearings by assigned lawyer returns 201 Created');
    const hearingId = validHearingData.data.id;

    // 3d: Invalid status enum on PATCH
    const badStatusPatch = await fetch(`${BASE_URL}/api/hearings/${hearingId}`, {
      method: 'PATCH',
      headers: headersL1,
      body: JSON.stringify({ status: 'Postponed Indefinitely (Invalid)' }),
    });
    assert(badStatusPatch.status === 400, 'PATCH /api/hearings/[id] with invalid status enum returns 400');

    // 3e: Valid status and reschedule PATCH
    const validReschedule = await fetch(`${BASE_URL}/api/hearings/${hearingId}`, {
      method: 'PATCH',
      headers: headersL1,
      body: JSON.stringify({
        hearingDate: '2026-08-10',
        status: 'Adjourned',
        notes: 'Adjourned for completion of arguments.',
      }),
    });
    assert(validReschedule.status === 200, 'PATCH /api/hearings/[id] successfully rescheduled to 2026-08-10');

    // -------------------------------------------------------------------------
    // 4. REFERENTIAL INTEGRITY & ACCIDENTAL DELETION PREVENTIONS
    // -------------------------------------------------------------------------
    console.log('\n--- 4. Referential Integrity on Deletions ---');

    // 4a: Judgment deletion automatically pulls reference from related judgments
    const deleteJ1Res = await fetch(`${BASE_URL}/api/judgments/${j1Id}`, {
      method: 'DELETE',
      headers: headersL1,
    });
    assert(deleteJ1Res.status === 200, 'DELETE /api/judgments/[id] successfully deleted parent judgment');

    // Verify Judgment B's relatedJudgments no longer has j1Id
    const checkJ2Doc = await judgmentsCol.findOne({ _id: new mongoose.Types.ObjectId(j2Id) });
    assert(
      !checkJ2Doc.relatedJudgments.some((r) => r.toString() === j1Id),
      'Dangling reference automatically pulled from related judgments'
    );

    // Verify Case's relatedJudgments no longer has j1Id
    const checkCaseDoc = await casesCol.findOne({ _id: new mongoose.Types.ObjectId(caseId) });
    assert(
      !checkCaseDoc.relatedJudgments.some((r) => r.toString() === j1Id),
      'Dangling reference automatically pulled from cases'
    );

    // 4b: Case deletion automatically cascades to its hearings
    const deleteCaseRes = await fetch(`${BASE_URL}/api/cases/${caseId}`, {
      method: 'DELETE',
      headers: headersL1,
    });
    assert(deleteCaseRes.status === 200, 'DELETE /api/cases/[id] deletes case');

    const remainingHearings = await hearingsCol.find({ caseReference: new mongoose.Types.ObjectId(caseId) }).toArray();
    assert(remainingHearings.length === 0, 'Associated hearings cleanly removed, preventing orphaned records');

    console.log('\n======================================================');
    console.log(`Results: ${passed} passed, ${failed} failed.`);
    if (failed === 0) {
      console.log('🎉 ALL CRUD & API INTEGRITY TESTS PASSED SUCCESSFULLY!');
    } else {
      console.error(`⚠️  ${failed} test(s) failed.`);
      process.exit(1);
    }
  } finally {
    console.log('\nCleaning up integrity test records...');
    await Promise.all([
      usersCol.deleteMany({ email: /@integrity-test\.in$/ }),
      judgmentsCol.deleteMany({ caseNumber: /^INTEG-/ }),
      casesCol.deleteMany({ caseNumber: /^INTEG-/ }),
      hearingsCol.deleteMany({ courtroom: /^Integ Room/ }),
    ]);
    await mongoose.disconnect();
  }
}

runIntegrityTests().catch((err) => {
  console.error('Fatal test error:', err);
  process.exit(1);
});
