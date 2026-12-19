import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const tags = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)];
let checked = 0;
const inlineBodies = [];
for (const [, attrs, body] of tags) {
  if (/\bsrc\s*=/.test(attrs) || !body.trim()) continue;
  const match = attrs.match(/\btype\s*=\s*[\"']([^\"']+)[\"']/i);
  const type = match?.[1]?.toLowerCase() || 'text/javascript';
  if (!['text/javascript', 'application/javascript', 'module'].includes(type)) continue;
  if (type === 'module') {
    execFileSync(process.execPath, ['--check', '--input-type=module'], {
      input: body, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe']
    });
  } else {
    new vm.Script(body, { filename: 'index.html:inline-script-' + (checked + 1) });
  }
  inlineBodies.push(body);
  checked++;
}
if (!checked) throw new Error('No inline scripts found.');

const csp = html.match(/<meta\s+http-equiv="Content-Security-Policy"\s+content="([^"]+)"/i)?.[1];
if (!csp) throw new Error('Content Security Policy meta tag is missing.');
const scriptSrc = csp.match(/(?:^|;)\s*script-src\s+([^;]+)/i)?.[1] || '';
const scriptAttr = csp.match(/(?:^|;)\s*script-src-attr\s+([^;]+)/i)?.[1] || '';
if (!scriptSrc) throw new Error('script-src directive is missing.');
if (/'unsafe-inline'/i.test(scriptSrc)) throw new Error('script-src must not allow unsafe-inline.');
if (/'unsafe-eval'/i.test(scriptSrc)) throw new Error('script-src must not allow unsafe-eval.');
if (!/'unsafe-inline'/i.test(scriptAttr)) throw new Error('script-src-attr must explicitly document current inline-handler compatibility.');

const expectedHashes = inlineBodies.map(body =>
  "'sha256-" + createHash('sha256').update(body, 'utf8').digest('base64') + "'"
);
console.log('Computed CSP hashes: ' + expectedHashes.join(' '));
for (const hash of expectedHashes) {
  if (!scriptSrc.includes(hash)) throw new Error('CSP hash missing or stale: ' + hash);
}
if (!/frame-src\s+'none'/i.test(csp) || !/object-src\s+'none'/i.test(csp)) {
  throw new Error('frame-src/object-src restrictions are missing.');
}
console.log('Syntax valid in ' + checked + ' inline JavaScript block(s); CSP hashes verified (' + expectedHashes.length + ').');
