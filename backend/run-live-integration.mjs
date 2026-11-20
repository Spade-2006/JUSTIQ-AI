/**
 * run-live-integration.mjs
 * Orchestrates a live Next.js server instance and runs all live HTTP test suites:
 * 1. Health check & warmup
 * 2. test-e2e-integration.mjs
 * 3. test-live-auth.mjs
 * 4. test-live-crud.mjs
 */

import { spawn } from 'child_process';
import path from 'path';

const PORT = 3000;
const SERVER_URL = `http://localhost:${PORT}`;

async function waitForServer(maxAttempts = 30, interval = 1000) {
  for (let i = 0; i < maxAttempts; i++) {
    try {
      const res = await fetch(`${SERVER_URL}/api/health`);
      if (res.ok || res.status === 200) {
        return true;
      }
    } catch {
      // not ready yet
    }
    await new Promise((r) => setTimeout(r, interval));
  }
  return false;
}

function runScript(scriptPath, env = {}) {
  return new Promise((resolve) => {
    console.log(`\n======================================================`);
    console.log(`RUNNING: ${path.basename(scriptPath)}`);
    console.log(`======================================================`);

    const child = spawn(process.execPath, [scriptPath], {
      env: { ...process.env, ...env },
      stdio: 'inherit',
    });

    child.on('close', (code) => {
      resolve(code === 0);
    });
  });
}

async function main() {
  console.log(`Starting Next.js production server on port ${PORT}...`);
  const server = spawn('npx', ['next', 'start', '-p', String(PORT)], {
    stdio: 'pipe',
    shell: true,
  });

  server.stdout.on('data', (d) => {
    const s = d.toString();
    if (s.includes('Ready') || s.includes('started')) {
      console.log(`[Next.js] ${s.trim()}`);
    }
  });

  server.stderr.on('data', (d) => {
    // console.error(`[Next.js Error] ${d.toString().trim()}`);
  });

  const ready = await waitForServer();
  if (!ready) {
    console.error('❌ Server failed to become ready within timeout.');
    server.kill('SIGTERM');
    process.exit(1);
  }

  console.log(`✓ Next.js server is active and responding on ${SERVER_URL}/api/health\n`);

  const results = {};

  // 1. E2E Integration Suite
  results.e2e = await runScript(path.resolve('test-e2e-integration.mjs'), {
    API_BASE_URL: `${SERVER_URL}/api`,
    DATABASE_URL: 'mongodb://127.0.0.1:27017/justiq_dev',
  });

  // 2. Live Auth Suite
  results.auth = await runScript(path.resolve('test-live-auth.mjs'), {
    BASE_URL: SERVER_URL,
    DATABASE_URL: 'mongodb://127.0.0.1:27017/justiq_dev',
  });

  // 3. Live CRUD Suite
  results.crud = await runScript(path.resolve('test-live-crud.mjs'), {
    BASE_URL: SERVER_URL,
    DATABASE_URL: 'mongodb://127.0.0.1:27017/justiq_dev',
  });

  console.log('\nShutting down test server...');
  server.kill('SIGTERM');

  console.log('\n=== INTEGRATION TEST SUMMARY ===');
  console.log(`E2E Integration: ${results.e2e ? 'PASSED ✓' : 'FAILED ✗'}`);
  console.log(`Live Auth:        ${results.auth ? 'PASSED ✓' : 'FAILED ✗'}`);
  console.log(`Live CRUD:        ${results.crud ? 'PASSED ✓' : 'FAILED ✗'}`);

  const allPassed = Object.values(results).every(Boolean);
  process.exit(allPassed ? 0 : 1);
}

main().catch((err) => {
  console.error('Execution error:', err);
  process.exit(1);
});
