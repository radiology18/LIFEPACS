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
if (!/^'none'$/i.test(scriptAttr.trim())) throw new Error('script-src-attr must be none.');

const markupOnly = html.replace(/<script\b[\s\S]*?<\/script\s*>/gi, '');
if (/\son[a-z][a-z0-9_-]*\s*=/i.test(markupOnly)) {
  throw new Error('Executable inline event-handler attributes remain in HTML markup.');
}

const mainScript = inlineBodies.find(body => body.includes('LP_CSP_EVENT_HANDLERS'));
if (!mainScript || !mainScript.includes('data-lp-token="\${LP_CSP_EVENT_TOKEN}"')) {
  throw new Error('Dynamic event templates must carry the per-session handler token.');
}
const declaredHandlerIds = new Set([...mainScript.matchAll(/"(h\\d+)":\\s*function\\s*\\(/g)].map(match => match[1]));
const referencedHandlerIds = new Set([...html.matchAll(/data-lp-(?:click|submit|change|input|keydown|mouseenter)="(h\\d+)"/g)].map(match => match[1]));
for (const id of referencedHandlerIds) {
  if (!declaredHandlerIds.has(id)) throw new Error('No delegated handler is defined for ' + id + '.');
}
for (const id of declaredHandlerIds) {
  if (!referencedHandlerIds.has(id)) throw new Error('Unused delegated handler mapping: ' + id + '.');
}

const unsafeDynamicArgs = [...html.matchAll(/data-lp-arg="\\$\\{([^}]+)\\}"/g)]
  .map(match => match[1])
  .filter(expression => !/^(?:escapeHtml|escapeJsStringAttr)\\(/.test(expression));
if (unsafeDynamicArgs.length) {
  throw new Error('Dynamic delegated-handler arguments must be HTML-escaped: ' + unsafeDynamicArgs.join(', '));
}


const inlineEventAttributes = [...html.matchAll(/\son(?:click|dblclick|change|input|submit|keydown|keyup|focus|blur|mouseenter|mouseleave)\s*=\s*["']/gi)]
  .filter(match => {
    const lineStart = html.lastIndexOf('\n', match.index) + 1;
    return !html.slice(lineStart, match.index).trimStart().startsWith('//');
  });
if (inlineEventAttributes.length) {
  throw new Error('Executable event-handler attributes remain, including in generated HTML templates.');
}

const declaredHandlerIds = new Set([...mainScript.matchAll(/"(h\d+)":\s*function\s*\(/g)].map(match => match[1]));
const referencedHandlerIds = new Set([...html.matchAll(/data-lp-(?:click|submit|change|input|keydown|mouseenter)="(h\d+)"/g)].map(match => match[1]));
for (const id of referencedHandlerIds) {
  if (!declaredHandlerIds.has(id)) throw new Error('No delegated handler is defined for ' + id + '.');
}
for (const id of declaredHandlerIds) {
  if (!referencedHandlerIds.has(id)) throw new Error('Unused delegated handler mapping: ' + id + '.');
}

const unsafeDynamicArgs = [...html.matchAll(/data-lp-arg="\$\{([^}]+)\}"/g)]
  .map(match => match[1])
  .filter(expression => !/^(?:escapeHtml|escapeJsStringAttr)\(/.test(expression));
if (unsafeDynamicArgs.length) {
  throw new Error('Dynamic delegated-handler arguments must be HTML-escaped: ' + unsafeDynamicArgs.join(', '));
}

if ((mainScript.match(/node\.getAttribute\('data-lp-token'\) === LP_CSP_EVENT_TOKEN/g) || []).length !== 2) {
  throw new Error('Delegated handlers must validate the per-session token in both dispatch paths.');
}
if (!mainScript.includes("document.querySelectorAll('[' + attr + ']')")) {
  throw new Error('Static handler elements must be tagged with the per-session token before app rendering.');
}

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
console.log('Syntax valid in ' + checked + ' inline JavaScript block(s); CSP hashes verified (' + expectedHashes.length + '); no inline event attributes.');
