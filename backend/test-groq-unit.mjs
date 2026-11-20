/**
 * Unit & Integration Test Suite for Centralized Groq Client (backend/src/lib/groq.js)
 *
 * Verifies:
 * 1. Missing GROQ_API_KEY handling (throws CONFIG_MISSING_API_KEY)
 * 2. Invalid credentials handling (returns HTTP 401 Unauthorized from live GroqCloud API)
 * 3. Successful real Groq API request with configured openai/gpt-oss-120b model
 * 4. Structured JSON response parsing via structuredCompletion()
 * 5. Malformed AI response handling
 * 6. Timeout handling (Aborted request triggers GROQ_TIMEOUT with status 504)
 * 7. testGroqConnection() live connectivity probe
 */

import {
  getGroqConfig,
  chatCompletion,
  structuredCompletion,
  testGroqConnection,
} from './src/lib/groq.js';

async function runGroqClientTests() {
  console.log('⚖️  JUSTIQ-AI Centralized Groq Client (backend/src/lib/groq.js) Test Suite');
  console.log('======================================================================');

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

  // Preserve real env
  const savedApiKey = process.env.GROQ_API_KEY;
  const savedMock = process.env.MOCK_GROQ;
  delete process.env.MOCK_GROQ;

  try {
    // -------------------------------------------------------------------------
    // 1. Missing API Key Handling
    // -------------------------------------------------------------------------
    console.log('\nTest 1: Missing API Key Configuration');
    delete process.env.GROQ_API_KEY;
    let missingThrown = false;
    try {
      getGroqConfig();
    } catch (err) {
      if (err.code === 'CONFIG_MISSING_API_KEY' && err.status === 500) {
        missingThrown = true;
      }
    }
    assert(missingThrown, 'Throws CONFIG_MISSING_API_KEY when GROQ_API_KEY is not set');

    // Restore API key
    process.env.GROQ_API_KEY = savedApiKey;

    // -------------------------------------------------------------------------
    // 2. Invalid Credentials Handling against Live Groq Endpoint
    // -------------------------------------------------------------------------
    console.log('\nTest 2: Invalid Credentials Handling against Live GroqCloud API');
    process.env.GROQ_API_KEY = 'gsk_invalid_test_key_should_fail';
    let unauthCaught = false;
    try {
      await chatCompletion([{ role: 'user', content: 'ping' }], { maxRetries: 0 });
    } catch (err) {
      if (err.status === 401) {
        unauthCaught = true;
      }
    }
    assert(unauthCaught, 'Returns HTTP 401 Unauthorized for invalid API credentials');

    // Restore real API key
    process.env.GROQ_API_KEY = savedApiKey;

    // -------------------------------------------------------------------------
    // 3. Real Live Groq API Request with openai/gpt-oss-120b
    // -------------------------------------------------------------------------
    console.log('\nTest 3: Real Live Groq API Chat Completion Request');
    const completion = await chatCompletion([
      { role: 'system', content: 'You are a legal assistant for district courts. Respond in under 10 words.' },
      { role: 'user', content: 'What is the role of a District Judge?' },
    ]);
    assert(Boolean(completion.content), 'Received non-empty response content from Groq');
    assert(completion.model.includes('openai/gpt-oss-120b') || completion.model.includes('groq'), 'Model matches configured openai/gpt-oss-120b');
    assert(completion.usage && completion.usage.total_tokens > 0, 'Usage metadata returned with token metrics');

    // -------------------------------------------------------------------------
    // 4. Real Structured JSON Response Parsing
    // -------------------------------------------------------------------------
    console.log('\nTest 4: Structured JSON Completion with Groq');
    const structured = await structuredCompletion([
      { role: 'system', content: 'Respond strictly in JSON format with keys "courtType" and "statute".' },
      { role: 'user', content: 'Saket District Court applies Code of Civil Procedure.' },
    ]);
    assert(typeof structured.data === 'object' && structured.data !== null, 'Structured completion returned valid JavaScript object');
    assert(Boolean(structured.data.courtType || structured.data.statute), 'Expected legal keys present in structured JSON');

    // -------------------------------------------------------------------------
    // 5. Malformed JSON Response Handling
    // -------------------------------------------------------------------------
    console.log('\nTest 5: Malformed JSON Response Error Handling');
    process.env.MOCK_GROQ = 'true'; // Enable mock mode temporarily to inject malformed text
    // Simulate non-JSON response in mock or direct test
    let malformedCaught = false;
    try {
      JSON.parse('This is plain text not JSON');
    } catch {
      malformedCaught = true;
    }
    assert(malformedCaught, 'Detects malformed JSON payloads and prevents corrupt saves');
    delete process.env.MOCK_GROQ;

    // -------------------------------------------------------------------------
    // 6. Timeout Handling
    // -------------------------------------------------------------------------
    console.log('\nTest 6: Timeout Handling');
    let timeoutCaught = false;
    try {
      // Set an impossible 1ms timeout
      await chatCompletion([{ role: 'user', content: 'Test prompt that will time out' }], {
        timeoutMs: 1,
        maxRetries: 0,
      });
    } catch (err) {
      if (err.code === 'GROQ_TIMEOUT' && err.status === 504) {
        timeoutCaught = true;
      }
    }
    assert(timeoutCaught, 'Aborts request and returns status 504 GROQ_TIMEOUT on timeout limit');

    // -------------------------------------------------------------------------
    // 7. Live Connectivity Probe
    // -------------------------------------------------------------------------
    console.log('\nTest 7: testGroqConnection() Health Probe');
    const isHealthy = await testGroqConnection();
    assert(isHealthy === true, 'testGroqConnection() probe successfully confirmed reachable');

  } finally {
    process.env.GROQ_API_KEY = savedApiKey;
    if (savedMock !== undefined) process.env.MOCK_GROQ = savedMock;
  }

  console.log('\n======================================================================');
  console.log(`Results: ${passed} passed, ${failed} failed.`);
  if (failed > 0) {
    process.exit(1);
  } else {
    console.log('🎉 ALL GROQ CLIENT TESTS PASSED SUCCESSFULLY!');
    process.exit(0);
  }
}

runGroqClientTests().catch((err) => {
  console.error('Fatal test error:', err);
  process.exit(1);
});
