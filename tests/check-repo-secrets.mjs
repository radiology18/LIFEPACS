import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { extname } from 'node:path';

const tracked = execFileSync('git', ['ls-files', '-z'], { encoding: 'utf8' })
  .split('\0').filter(Boolean);
const detectors = [
  ['Private key PEM', /-----BEGIN (?:RSA |EC |OPENSSH |DSA |PGP )?PRIVATE KEY-----/],
  ['AWS access key ID', /\bAKIA[0-9A-Z]{16}\b/],
  ['GitHub access token', /\b(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{50,})\b/],
  ['Slack token', /\bxox[baprs]-[A-Za-z0-9-]{20,}\b/],
  ['Stripe secret/restricted key', /\b(?:sk|rk)_(?:live|test)_[A-Za-z0-9]{20,}\b/],
  ['npm token', /\bnpm_[A-Za-z0-9]{30,}\b/],
  ['SendGrid API key', /\bSG\.[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{30,}\b/],
  ['Twilio secret key', /\bSK[0-9a-fA-F]{32}\b/],
  ['Google service-account private key field', /"private_key"\s*:\s*"-----BEGIN PRIVATE KEY-----/]
];
const findings = [];
for (const path of tracked) {
  if (path === 'tests/check-repo-secrets.mjs') continue; // The scanner contains detector patterns, not credentials.
  if (path.startsWith('icons/') || ['.png', '.jpg', '.jpeg', '.webp', '.ico'].includes(extname(path).toLowerCase())) continue;
  let buffer;
  try { buffer = readFileSync(path); } catch { continue; }
  if (buffer.includes(0)) continue;
  const content = buffer.toString('utf8');
  for (const [name, pattern] of detectors) {
    if (pattern.test(content)) findings.push(path + ': ' + name);
  }
}
if (findings.length) {
  console.error('Possible private credentials found in tracked files:');
  for (const finding of findings) console.error(' - ' + finding);
  process.exit(1);
}
console.log('No recognized private credential patterns found in ' + tracked.length + ' tracked paths.');
