'use strict';

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const projectRoot = path.resolve(__dirname, '..');
const auditResults = [];

function runCheck(checkName, command, commandArguments, workingDirectory = projectRoot) {
  const checkResult = spawnSync(command, commandArguments, {
    cwd: workingDirectory,
    encoding: 'utf8',
    shell: process.platform === 'win32',
  });
  const passed = checkResult.status === 0;
  auditResults.push({ checkName, passed });
  process.stdout.write(`${passed ? 'PASS' : 'FAIL'}  ${checkName}\n`);
  if (!passed) {
    process.stdout.write(`${checkResult.stdout || ''}${checkResult.stderr || ''}\n`);
  }
  return passed;
}

function readProjectFile(relativePath) {
  return fs.readFileSync(path.join(projectRoot, relativePath), 'utf8');
}

function checkProjectRules() {
  const requiredFiles = [
    'backend/.env.example',
    'frontend/.env.example',
    'backend/src/routes/api.js',
    'frontend/src/App.jsx',
    'wordpress-plugin/df-optimize/df-optimize.php',
  ];
  const missingFiles = requiredFiles.filter((relativePath) => !fs.existsSync(path.join(projectRoot, relativePath)));
  const gitignoreContent = readProjectFile('.gitignore');
  const sourceFiles = [
    'backend/src/routes/api.js',
    'backend/src/services/optimizer.js',
    'frontend/src/App.jsx',
    'frontend/src/lib/api.js',
  ];
  const forbiddenPattern = /\b(alert|confirm|prompt)\s*\(|\bvar\s+/;
  const forbiddenMatches = sourceFiles.filter((relativePath) => forbiddenPattern.test(readProjectFile(relativePath)));
  const passed = missingFiles.length === 0
    && gitignoreContent.includes('.env')
    && gitignoreContent.includes('node_modules')
    && forbiddenMatches.length === 0;
  auditResults.push({ checkName: 'Project structure, gitignore and forbidden-code rules', passed });
  process.stdout.write(`${passed ? 'PASS' : 'FAIL'}  Project structure, gitignore and forbidden-code rules\n`);
  if (missingFiles.length) process.stdout.write(`Missing: ${missingFiles.join(', ')}\n`);
  if (forbiddenMatches.length) process.stdout.write(`Forbidden pattern found in: ${forbiddenMatches.join(', ')}\n`);
  return passed;
}

function writeAuditReport() {
  const reportLines = [
    '# DF Optimize automatic audit report',
    '',
    `Generated: ${new Date().toISOString()}`,
    '',
    ...auditResults.map((result) => `- ${result.passed ? 'PASS' : 'FAIL'} — ${result.checkName}`),
    '',
    'This report is generated automatically. No AI prompt is required.',
  ];
  fs.writeFileSync(path.join(projectRoot, 'docs', 'AUTO-AUDIT-REPORT.md'), `${reportLines.join('\n')}\n`);
}

const npmCommand = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const allChecksPassed = [
  checkProjectRules(),
  runCheck('Backend unit, integration and system tests', npmCommand, ['--prefix', 'backend', 'test']),
  runCheck('Frontend component tests', npmCommand, ['--prefix', 'frontend', 'test']),
  runCheck('Frontend production build', npmCommand, ['--prefix', 'frontend', 'run', 'build']),
].every(Boolean);

writeAuditReport();
process.stdout.write(allChecksPassed ? '\nAutomatic audit completed successfully.\n' : '\nAutomatic audit found a failing check.\n');
process.exitCode = allChecksPassed ? 0 : 1;
