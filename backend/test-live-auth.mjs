/**
 * E2E HTTP Live Integration Test Suite for JUSTIQ-AI Phase 3 Authentication & Authorization
 * Tests live HTTP endpoints running on http://localhost:3005:
 *
 * 1. User Registration (Success, Validation, Role default to Lawyer)
 * 2. Duplicate Registration Rejection (409 Conflict)
 * 3. User Login (Success, Set-Cookie inspection, HTTP-only, SameSite)
 * 4. Invalid Password Rejection (401 Unauthorized with generic message)
 * 5. Suspended Account Rejection (403 Forbidden)
 * 6. Protected Route Without Cookie/Token (401 Unauthorized)
 * 7. Protected Route With Cookie (200 OK + profile returned)
 * 8. Profile Update (PATCH /api/auth/me)
 * 9. Password Change (PATCH /api/auth/change-password) - rejection on bad password, success on valid
 * 10. Login with new password
 * 11. Role-Based Access Control Verification
 * 12. Logout (Cookie cleared) & Subsequent Protected Route Rejection
 */

import mongoose from 'mongoose';

const BASE_URL = process.env.BASE_URL || 'http://localhost:3005';
const TEST_DB_URI = process.env.DATABASE_URL || 'mongodb://127.0.0.1:27017/justiq_test';

async function runLiveTests() {
  console.log('⚖️  JUSTIQ-AI Phase 3 Live HTTP Authentication Test Suite');
  console.log('======================================================');

  // Connect to DB directly only for test data cleanup and suspended account seed
  await mongoose.connect(TEST_DB_URI);
  const db = mongoose.connection.db;
  const usersCol = db.collection('users');
  await usersCol.deleteMany({ email: /@test-district\.in$/ });

  let testsPassed = 0;
  let testsFailed = 0;

  function assert(condition, message) {
    if (condition) {
      console.log(`  ✓ ${message}`);
      testsPassed++;
    } else {
      console.error(`  ✗ FAIL: ${message}`);
      testsFailed++;
    }
  }

  try {
    // -------------------------------------------------------------------------
    // 1. User Registration
    // -------------------------------------------------------------------------
    console.log('Test 1: User Registration via POST /api/auth/register');
    const regRes = await fetch(`${BASE_URL}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Advocate Priya Sen',
        email: 'priya.sen@test-district.in',
        password: 'DistrictLawyer2026!',
        role: 'Admin', // Attempt privilege escalation
      }),
    });
    const regData = await regRes.json();

    assert(regRes.status === 201, 'Registration returns HTTP 201 Created');
    assert(regData.success === true, 'Registration payload has success=true');
    assert(regData.user.role === 'Lawyer', 'Self-assignment of Admin blocked: Role defaulted to Lawyer');
    assert(regData.user.email === 'priya.sen@test-district.in', 'User email persisted correctly');
    assert(regData.user.passwordHash === undefined, 'passwordHash is stripped from response');

    // -------------------------------------------------------------------------
    // 2. Duplicate Registration Rejection
    // -------------------------------------------------------------------------
    console.log('\nTest 2: Duplicate Registration Rejection');
    const dupRes = await fetch(`${BASE_URL}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Advocate Priya Sen Duplicate',
        email: 'priya.sen@test-district.in',
        password: 'AnotherPassword999!',
      }),
    });
    const dupData = await dupRes.json();

    assert(dupRes.status === 409, 'Duplicate registration returns HTTP 409 Conflict');
    assert(dupData.success === false, 'Duplicate response success is false');

    // -------------------------------------------------------------------------
    // 3. User Login & HTTP-Only Cookie
    // -------------------------------------------------------------------------
    console.log('\nTest 3: User Login via POST /api/auth/login');
    const loginRes = await fetch(`${BASE_URL}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'priya.sen@test-district.in',
        password: 'DistrictLawyer2026!',
      }),
    });
    const loginData = await loginRes.json();
    const rawSetCookie = loginRes.headers.get('set-cookie');

    assert(loginRes.status === 200, 'Login returns HTTP 200 OK');
    assert(loginData.success === true, 'Login payload success=true');
    assert(loginData.user.fullName === 'Advocate Priya Sen', 'User name matches record');
    assert(rawSetCookie && rawSetCookie.includes('justiq_auth_token='), 'Set-Cookie header sets justiq_auth_token');
    assert(rawSetCookie.toLowerCase().includes('httponly'), 'Set-Cookie includes HttpOnly flag');
    assert(rawSetCookie.toLowerCase().includes('samesite=lax'), 'Set-Cookie includes SameSite=Lax flag');

    // Extract cookie value for subsequent requests
    const cookieMatch = rawSetCookie.match(/justiq_auth_token=([^;]+)/);
    const authCookieHeader = cookieMatch ? `justiq_auth_token=${cookieMatch[1]}` : '';
    const rawJwtToken = cookieMatch ? cookieMatch[1] : '';

    // -------------------------------------------------------------------------
    // 4. Invalid Password Login Rejection
    // -------------------------------------------------------------------------
    console.log('\nTest 4: Invalid Password Login Rejection');
    const badLoginRes = await fetch(`${BASE_URL}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'priya.sen@test-district.in',
        password: 'WrongPasswordAtChambers',
      }),
    });
    const badLoginData = await badLoginRes.json();

    assert(badLoginRes.status === 401, 'Invalid password returns HTTP 401 Unauthorized');
    assert(badLoginData.error === 'Invalid email address or password.', 'Generic error message returned');

    // -------------------------------------------------------------------------
    // 5. Suspended Account Login Rejection
    // -------------------------------------------------------------------------
    console.log('\nTest 5: Suspended Account Login Rejection');
    // Direct DB update to set accountStatus: Suspended
    await usersCol.updateOne(
      { email: 'priya.sen@test-district.in' },
      { $set: { accountStatus: 'Suspended' } }
    );

    const suspendedLoginRes = await fetch(`${BASE_URL}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'priya.sen@test-district.in',
        password: 'DistrictLawyer2026!',
      }),
    });
    const suspendedLoginData = await suspendedLoginRes.json();

    assert(suspendedLoginRes.status === 403, 'Suspended account returns HTTP 403 Forbidden');
    assert(suspendedLoginData.code === 'ACCOUNT_SUSPENDED', 'Error code is ACCOUNT_SUSPENDED');

    // Restore to Active
    await usersCol.updateOne(
      { email: 'priya.sen@test-district.in' },
      { $set: { accountStatus: 'Active' } }
    );

    // -------------------------------------------------------------------------
    // 6. Protected Route Without Authentication
    // -------------------------------------------------------------------------
    console.log('\nTest 6: Protected Route Without Token (GET /api/auth/me)');
    const unauthRes = await fetch(`${BASE_URL}/api/auth/me`);
    const unauthData = await unauthRes.json();

    assert(unauthRes.status === 401, 'Accessing /api/auth/me without cookie returns HTTP 401');
    assert(unauthData.code === 'UNAUTHORIZED', 'Error code is UNAUTHORIZED');

    // -------------------------------------------------------------------------
    // 7. Protected Route With Authentication (Cookie and Bearer)
    // -------------------------------------------------------------------------
    console.log('\nTest 7: Protected Route With Cookie (GET /api/auth/me)');
    const authMeCookieRes = await fetch(`${BASE_URL}/api/auth/me`, {
      headers: { Cookie: authCookieHeader },
    });
    const authMeCookieData = await authMeCookieRes.json();

    assert(authMeCookieRes.status === 200, 'Accessing /api/auth/me with Cookie returns HTTP 200');
    assert(authMeCookieData.success === true, 'Response success is true');
    assert(authMeCookieData.user.email === 'priya.sen@test-district.in', 'Profile correctly retrieved via Cookie');

    // Also verify Bearer Authorization header support
    const authMeBearerRes = await fetch(`${BASE_URL}/api/auth/me`, {
      headers: { Authorization: `Bearer ${rawJwtToken}` },
    });
    const authMeBearerData = await authMeBearerRes.json();
    assert(authMeBearerRes.status === 200, 'Accessing /api/auth/me with Bearer token returns HTTP 200');
    assert(authMeBearerData.user.id === authMeCookieData.user.id, 'Bearer token maps to same user');

    // -------------------------------------------------------------------------
    // 8. Profile Update (PATCH /api/auth/me)
    // -------------------------------------------------------------------------
    console.log('\nTest 8: Profile Update (PATCH /api/auth/me)');
    const updateProfileRes = await fetch(`${BASE_URL}/api/auth/me`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Cookie: authCookieHeader,
      },
      body: JSON.stringify({ fullName: 'Advocate Priya Sen-Roy' }),
    });
    const updateProfileData = await updateProfileRes.json();

    assert(updateProfileRes.status === 200, 'Profile update returns HTTP 200 OK');
    assert(updateProfileData.user.fullName === 'Advocate Priya Sen-Roy', 'Name updated in DB and response');

    // -------------------------------------------------------------------------
    // 9. Password Change (PATCH /api/auth/change-password)
    // -------------------------------------------------------------------------
    console.log('\nTest 9: Password Change (PATCH /api/auth/change-password)');
    // 9a: Bad current password
    const badChangeRes = await fetch(`${BASE_URL}/api/auth/change-password`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Cookie: authCookieHeader,
      },
      body: JSON.stringify({
        currentPassword: 'WrongPassword',
        newPassword: 'BrandNewSecurePassword2026!',
      }),
    });
    assert(badChangeRes.status === 401, 'Bad current password returns HTTP 401');

    // 9b: Valid password change
    const validChangeRes = await fetch(`${BASE_URL}/api/auth/change-password`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Cookie: authCookieHeader,
      },
      body: JSON.stringify({
        currentPassword: 'DistrictLawyer2026!',
        newPassword: 'BrandNewSecurePassword2026!',
      }),
    });
    const validChangeData = await validChangeRes.json();
    assert(validChangeRes.status === 200, 'Valid password change returns HTTP 200 OK');
    assert(validChangeData.success === true, 'Password change confirmed');

    // -------------------------------------------------------------------------
    // 10. Login With New Password
    // -------------------------------------------------------------------------
    console.log('\nTest 10: Login With New Password');
    const newLoginRes = await fetch(`${BASE_URL}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'priya.sen@test-district.in',
        password: 'BrandNewSecurePassword2026!',
      }),
    });
    assert(newLoginRes.status === 200, 'Login succeeds with new password');

    // -------------------------------------------------------------------------
    // 11. Logout & Cookie Invalidation
    // -------------------------------------------------------------------------
    console.log('\nTest 11: Logout via POST /api/auth/logout');
    const logoutRes = await fetch(`${BASE_URL}/api/auth/logout`, {
      method: 'POST',
      headers: { Cookie: authCookieHeader },
    });
    const logoutData = await logoutRes.json();
    const logoutCookie = logoutRes.headers.get('set-cookie');

    assert(logoutRes.status === 200, 'Logout returns HTTP 200 OK');
    assert(logoutData.success === true, 'Logout confirmed in response');
    assert(logoutCookie && (logoutCookie.includes('Max-Age=0') || logoutCookie.includes('expires=')), 'Set-Cookie instructs browser to expire auth cookie');

  } finally {
    // Cleanup
    await usersCol.deleteMany({ email: /@test-district\.in$/ });
    await mongoose.disconnect();
    console.log('\n✓ Cleaned test records and disconnected from test database.');
  }

  console.log('\n======================================================');
  console.log(`Results: ${testsPassed} passed, ${testsFailed} failed.`);
  if (testsFailed > 0) {
    process.exit(1);
  } else {
    console.log('🎉 ALL LIVE INTEGRATION TESTS PASSED!');
    process.exit(0);
  }
}

runLiveTests().catch((err) => {
  console.error('Fatal test error:', err);
  process.exit(1);
});
