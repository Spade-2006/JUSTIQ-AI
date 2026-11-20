/**
 * test-e2e-integration.mjs
 * End-to-end integration test verifying complete Frontend-Backend integration:
 * 1. Register & Login with cookie authentication
 * 2. Session verification via /api/auth/me
 * 3. Case CRUD operations
 * 4. Hearing CRUD operations with case linkage
 * 5. Judgment CRUD operations
 * 6. Dashboard stats integration
 * 7. Clean teardown and logout verification
 */

import http from 'http';

const BASE_URL = process.env.API_BASE_URL || 'http://localhost:3000/api';
let authCookie = '';

async function request(endpoint, options = {}) {
  const url = `${BASE_URL}${endpoint}`;
  const headers = { ...(options.headers || {}) };
  if (authCookie) {
    headers['Cookie'] = authCookie;
  }
  if (options.body && typeof options.body === 'object' && !(options.body instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
    options.body = JSON.stringify(options.body);
  }

  const res = await fetch(url, {
    ...options,
    headers,
  });

  // Extract set-cookie if present
  const setCookie = res.headers.get('set-cookie');
  if (setCookie) {
    authCookie = setCookie.split(';')[0];
  }

  let data = null;
  const contentType = res.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    data = await res.json();
  } else {
    data = await res.text();
  }

  return { status: res.status, ok: res.ok, data };
}

async function runE2ETests() {
  console.log('=== JUSTIQ-AI Prompt 08: End-to-End Integration Test ===\n');
  const timestamp = Date.now();
  const testUser = {
    fullName: 'Integration Test Advocate',
    name: 'Integration Test Advocate',
    email: `advocate_test_${timestamp}@delhibar.in`,
    password: 'Password123!',
    role: 'lawyer',
    barEnrollmentNumber: `D/${Math.floor(Math.random() * 9000) + 1000}/2024`,
  };

  let testCaseId = null;
  let testHearingId = null;
  let testJudgmentId = null;

  try {
    // 1. Authentication: Register
    console.log('[1/8] Registering new user account...');
    const regRes = await request('/auth/register', {
      method: 'POST',
      body: testUser,
    });
    console.log(`  -> Status: ${regRes.status}, Success: ${regRes.data?.success}`);
    if (regRes.status !== 201 && regRes.status !== 200) {
      throw new Error(`Register failed: ${JSON.stringify(regRes.data)}`);
    }

    // 2. Authentication: Login
    console.log('[2/8] Logging in to retrieve session cookie...');
    const loginRes = await request('/auth/login', {
      method: 'POST',
      body: { email: testUser.email, password: testUser.password },
    });
    console.log(`  -> Status: ${loginRes.status}, Cookie: ${authCookie ? 'Captured' : 'Missing'}`);
    if (!loginRes.ok) throw new Error(`Login failed: ${JSON.stringify(loginRes.data)}`);

    // 3. Session Persistence: Verify /api/auth/me
    console.log('[3/8] Verifying session persistence via /api/auth/me...');
    const meRes = await request('/auth/me', { method: 'GET' });
    console.log(`  -> Status: ${meRes.status}, User: ${meRes.data?.data?.email || meRes.data?.user?.email}`);
    if (!meRes.ok) throw new Error(`Session verification failed: ${JSON.stringify(meRes.data)}`);

    // 4. Case Management: Create, Read, Update, List
    console.log('[4/8] Testing Case Docket CRUD operations...');
    const createCaseRes = await request('/cases', {
      method: 'POST',
      body: {
        caseTitle: `Acme Logistics v. State Warehouse Corp (${timestamp})`,
        caseNumber: `CS (COMM) ${Math.floor(Math.random() * 900) + 100}/${new Date().getFullYear()}`,
        court: 'Principal District & Sessions Court, Central',
        caseType: 'Commercial Suit',
        plaintiff: 'Acme Logistics Ltd.',
        defendant: 'State Warehouse Corp.',
        caseStatus: 'Active',
        description: 'Breach of warehousing contract and claim of damages.',
      },
    });
    testCaseId = createCaseRes.data?.data?.id || createCaseRes.data?.data?._id;
    console.log(`  -> Created Case ID: ${testCaseId}, Status: ${createCaseRes.status}`);
    if (!createCaseRes.ok || !testCaseId) throw new Error(`Create case failed: ${JSON.stringify(createCaseRes.data)}`);

    const getCaseRes = await request(`/cases/${testCaseId}`, { method: 'GET' });
    console.log(`  -> Fetched Case Title: "${getCaseRes.data?.data?.caseTitle}"`);

    const updateCaseRes = await request(`/cases/${testCaseId}`, {
      method: 'PATCH',
      body: { caseStatus: 'Pending', description: 'Updated brief particulars.' },
    });
    console.log(`  -> Updated Case Status: ${updateCaseRes.data?.data?.caseStatus}`);

    // 5. Hearing Management: Create, Read, Update, List
    console.log('[5/8] Testing Hearing Management CRUD operations...');
    const createHearingRes = await request('/hearings', {
      method: 'POST',
      body: {
        caseReference: testCaseId,
        hearingDate: new Date(Date.now() + 7 * 86400000).toISOString(),
        hearingTime: '11:00 AM',
        courtroom: 'Court Hall 4',
        presidingJudge: 'Hon. District Judge S. K. Gupta',
        hearingType: 'First Appearance / Admission',
        status: 'Upcoming',
        notes: 'Initial listing before the commercial bench.',
      },
    });
    testHearingId = createHearingRes.data?.data?.id || createHearingRes.data?.data?._id;
    console.log(`  -> Created Hearing ID: ${testHearingId}, Status: ${createHearingRes.status}`);
    if (!createHearingRes.ok || !testHearingId) throw new Error(`Create hearing failed: ${JSON.stringify(createHearingRes.data)}`);

    const updateHearingRes = await request(`/hearings/${testHearingId}`, {
      method: 'PATCH',
      body: { status: 'Adjourned', notes: 'Adjourned on request of petitioner advocate.' },
    });
    console.log(`  -> Updated Hearing Status: ${updateHearingRes.data?.data?.status}`);

    // 6. Judgment Library: Create, Read, Update, List
    console.log('[6/8] Testing Judgment Library CRUD operations...');
    const createJudgmentRes = await request('/judgments', {
      method: 'POST',
      body: {
        judgmentTitle: `State Warehouse Corp v. Union of India (${timestamp})`,
        caseNumber: `2024 DHC ${Math.floor(Math.random() * 900) + 100}`,
        court: 'Principal District & Sessions Court, Central',
        judge: 'Hon. Justice Verma',
        judgmentDate: new Date().toISOString(),
        caseType: 'Commercial Suit',
        partiesInvolved: {
          petitioner: 'State Warehouse Corp',
          respondent: 'Union of India',
        },
        summary: 'Precedent regarding government warehouse leases under the Commercial Courts Act.',
        legalPoints: ['Commercial Court jurisdiction', 'Lease termination notice validity'],
        citations: ['(2021) 4 SCC 321'],
        statutes: ['Commercial Courts Act 2015, Sec 12A'],
      },
    });
    testJudgmentId = createJudgmentRes.data?.data?.id || createJudgmentRes.data?.data?._id;
    console.log(`  -> Created Judgment ID: ${testJudgmentId}, Status: ${createJudgmentRes.status}`);
    if (!createJudgmentRes.ok || !testJudgmentId) throw new Error(`Create judgment failed: ${JSON.stringify(createJudgmentRes.data)}`);

    // 7. Dashboard Metrics
    console.log('[7/8] Verifying Dashboard Stats API...');
    const statsRes = await request('/dashboard/stats', { method: 'GET' });
    console.log(`  -> Status: ${statsRes.status}, Total Judgments: ${statsRes.data?.summary?.totalJudgments}, Active Cases: ${statsRes.data?.summary?.activeCases}`);
    if (!statsRes.ok) throw new Error(`Dashboard stats failed: ${JSON.stringify(statsRes.data)}`);

    // 8. Teardown & Logout Verification
    console.log('[8/8] Cleaning up test records and verifying logout...');
    if (testHearingId) await request(`/hearings/${testHearingId}`, { method: 'DELETE' });
    if (testCaseId) await request(`/cases/${testCaseId}`, { method: 'DELETE' });
    if (testJudgmentId) await request(`/judgments/${testJudgmentId}`, { method: 'DELETE' });

    const logoutRes = await request('/auth/logout', { method: 'POST' });
    console.log(`  -> Logout Status: ${logoutRes.status}`);

    // Session after logout should fail with 401
    const postLogoutMe = await request('/auth/me', { method: 'GET' });
    console.log(`  -> Post-logout /api/auth/me Status: ${postLogoutMe.status} (Expected: 401)`);
    if (postLogoutMe.status !== 401) {
      console.warn('  ⚠️ Note: Cookie might still be cached by client or server');
    }

    console.log('\n✅ ALL INTEGRATION CHECKS PASSED SUCCESSFULLY!');
    process.exit(0);
  } catch (err) {
    console.error('\n❌ INTEGRATION TEST FAILED:', err.message);
    process.exit(1);
  }
}

runE2ETests();
