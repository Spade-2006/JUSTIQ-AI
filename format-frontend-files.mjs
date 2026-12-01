import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';
import { formatFileContent } from './apply-formatting.mjs';

const frontendFiles = [
  'JUSTIQ-AI/frontend/src/services/dataStorage.js',
  'JUSTIQ-AI/frontend/src/App.jsx',
  'JUSTIQ-AI/frontend/src/main.jsx',
  'JUSTIQ-AI/frontend/src/components/ProtectedRoute.jsx',
  'JUSTIQ-AI/frontend/src/layouts/AppLayout.jsx',
  'JUSTIQ-AI/frontend/src/layouts/Header.jsx',
  'JUSTIQ-AI/frontend/src/layouts/Sidebar.jsx',
  'JUSTIQ-AI/frontend/src/pages/PlaceholderPage.jsx',
  'JUSTIQ-AI/frontend/src/pages/Login.jsx',
  'JUSTIQ-AI/frontend/src/pages/Register.jsx',
  'JUSTIQ-AI/frontend/src/pages/ForgotPassword.jsx',
  'JUSTIQ-AI/frontend/src/pages/Dashboard.jsx',
  'JUSTIQ-AI/frontend/src/pages/JudgmentsLibrary.jsx',
  'JUSTIQ-AI/frontend/src/pages/UploadJudgment.jsx',
  'JUSTIQ-AI/frontend/src/pages/JudgmentDetails.jsx',
  'JUSTIQ-AI/frontend/src/pages/CasesLibrary.jsx',
  'JUSTIQ-AI/frontend/src/pages/CreateCase.jsx',
  'JUSTIQ-AI/frontend/src/pages/CaseDetails.jsx',
  'JUSTIQ-AI/frontend/src/pages/HearingsManagement.jsx',
  'JUSTIQ-AI/frontend/src/pages/AddHearing.jsx',
  'JUSTIQ-AI/frontend/src/pages/HearingDetails.jsx',
  'JUSTIQ-AI/frontend/src/pages/Settings.jsx',
];

console.log('Formatting frontend files...');
for (const relPath of frontendFiles) {
  const fullPath = path.resolve(relPath);
  if (!fs.existsSync(fullPath)) {
    console.error(`Not found: ${relPath}`);
    continue;
  }

  const original = fs.readFileSync(fullPath, 'utf8');
  const formatted = formatFileContent(original);
  fs.writeFileSync(fullPath, formatted, 'utf8');
  console.log(`[FORMATTED] ${relPath}`);
}

console.log('All frontend files formatted. Running vite build to verify syntax...');
try {
  const out = execSync('npm run build --prefix "JUSTIQ-AI/frontend"', { encoding: 'utf8' });
  console.log('[BUILD SUCCESS]');
  console.log(out);
} catch (err) {
  console.error('[BUILD FAILED]');
  console.error(err.stdout || err.message);
  process.exit(1);
}
