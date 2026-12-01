import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';
import { formatFileContent } from './apply-formatting.mjs';

const backendFiles = [
  'JUSTIQ-AI/backend/src/utils/constants.js',
  'JUSTIQ-AI/backend/src/app/api/admin/users/route.js',
  'JUSTIQ-AI/backend/src/app/api/auth/change-password/route.js',
  'JUSTIQ-AI/backend/src/app/api/auth/login/route.js',
  'JUSTIQ-AI/backend/src/app/api/auth/logout/route.js',
  'JUSTIQ-AI/backend/src/app/api/auth/me/route.js',
  'JUSTIQ-AI/backend/src/app/api/auth/register/route.js',
  'JUSTIQ-AI/backend/src/app/api/cases/route.js',
  'JUSTIQ-AI/backend/src/app/api/cases/[id]/route.js',
  'JUSTIQ-AI/backend/src/app/api/dashboard/stats/route.js',
  'JUSTIQ-AI/backend/src/app/api/hearings/route.js',
  'JUSTIQ-AI/backend/src/app/api/hearings/[id]/route.js',
  'JUSTIQ-AI/backend/src/app/api/judgments/route.js',
  'JUSTIQ-AI/backend/src/app/api/judgments/[id]/route.js',
  'JUSTIQ-AI/backend/src/app/api/judgments/[id]/analysis/route.js',
  'JUSTIQ-AI/backend/src/app/api/judgments/[id]/analyze/route.js',
  'JUSTIQ-AI/backend/src/app/api/judgments/[id]/processing-status/route.js',
  'JUSTIQ-AI/backend/src/app/api/judgments/[id]/retry-analysis/route.js',
  'JUSTIQ-AI/backend/src/app/api/judgments/[id]/upload/route.js',
];

console.log('Formatting backend route files...');
let successCount = 0;

for (const relPath of backendFiles) {
  const fullPath = path.resolve(relPath);
  if (!fs.existsSync(fullPath)) {
    console.error(`File not found: ${fullPath}`);
    continue;
  }

  const original = fs.readFileSync(fullPath, 'utf8');
  const formatted = formatFileContent(original);

  // Write to a temporary file first and verify syntax with node --check
  const tempPath = fullPath + '.tmp.js';
  fs.writeFileSync(tempPath, formatted, 'utf8');

  try {
    execSync(`node --check "${tempPath}"`, { stdio: 'pipe' });
    fs.renameSync(tempPath, fullPath);
    console.log(`[OK] Formatted: ${relPath}`);
    successCount++;
  } catch (err) {
    console.error(`[SYNTAX ERROR] Failed on ${relPath}:`, err.message);
    if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath);
  }
}

console.log(`\nSuccessfully formatted ${successCount}/${backendFiles.length} backend files.`);
