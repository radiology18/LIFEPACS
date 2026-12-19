import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const tags = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)];
let checked = 0;
for (const [, attrs, body] of tags) {
  if (/\bsrc\s*=/.test(attrs) || !body.trim()) continue;
  const match = attrs.match(/\btype\s*=\s*["']([^"']+)["']/i);
  const type = match?.[1]?.toLowerCase() || 'text/javascript';
  if (!['text/javascript', 'application/javascript', 'module'].includes(type)) continue;
  if (type === 'module') {
    execFileSync(process.execPath, ['--check', '--input-type=module'], {
      input: body, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe']
    });
  } else {
    new vm.Script(body, { filename: 'index.html:inline-script-' + (checked + 1) });
  }
  checked++;
}
if (!checked) throw new Error('No inline scripts found.');
console.log('Syntax valid in ' + checked + ' inline JavaScript block(s).');
