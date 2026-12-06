import fs from 'node:fs/promises';
import path from 'node:path';
import { isDeepStrictEqual } from 'node:util';

const LIMIT = 1024 * 1024;
const SKIP = new Set(['node_modules', 'vendor', 'dist', 'build', 'coverage']);
const START = '<!-- docvalue:';
const END = '-->';
const scalar = v => v === null || ['string', 'number', 'boolean'].includes(typeof v);

function failure(code, message) {
  return { code, message };
}

// Small, intentionally strict grammar: one marker and one adjacent JSON scalar
// code span per line, outside fenced code blocks.
export function parseMarkdown(text) {
  const result = [];
  let fence = null;
  for (const [idx, line] of text.split(/\r?\n/).entries()) {
    const f = line.match(/^ {0,3}(`{3,}|~{3,})(.*)$/);
    if (fence) {
      if (f && f[1][0] === fence[0] && f[1].length >= fence.length && !f[2].trim()) fence = null;
      continue;
    }
    if (f) { fence = f[1]; continue; }
    const at = line.indexOf(START);
    if (at === -1 || /^( {4}|\t)/.test(line)) continue;
    const item = { line: idx + 1, column: at + 1 };
    const end = line.indexOf(END, at + START.length);
    if (end < 0 || line.indexOf(START, at + START.length) !== -1 || line.slice(end + END.length).trim()) {
      result.push({...item, error: failure('MARKER', 'Use one complete marker at the end of a line.')});
      continue;
    }
    // No backticks in the documented scalar; no ambiguous multi-backtick spans.
    const span = line.slice(0, at).match(/(?:^|[^`])`([^`]+)`\s*$/);
    try {
      if (!span) throw Error();
      const expected = JSON.parse(span[1]);
      const ref = JSON.parse(line.slice(at + START.length, end).trim());
      if (!scalar(expected) || !ref || typeof ref !== 'object' || Array.isArray(ref) ||
          Object.keys(ref).sort().join(',') !== 'file,pointer' ||
          typeof ref.file !== 'string' || typeof ref.pointer !== 'string') throw Error();
      result.push({...item, expected, ref});
    } catch {
      result.push({...item, error: failure('MARKER', 'Expected an adjacent JSON scalar code span and a valid file/pointer marker.')});
    }
  }
  return result;
}

export function resolvePointer(value, pointer) {
  if (pointer === '') return {found: true, value};
  if (!pointer.startsWith('/') || /~(?![01])/.test(pointer)) return {found: false};
  for (const token of pointer.slice(1).split('/')) {
    const key = token.replace(/~1/g, '/').replace(/~0/g, '~');
    if (value === null || typeof value !== 'object' ||
        (Array.isArray(value) && (!/^(0|[1-9]\d*)$/.test(key) || Number(key) >= value.length)) ||
        !Object.hasOwn(value, key)) return {found: false};
    value = value[key];
  }
  return {found: true, value};
}

function validSource(name) {
  return name.length <= 1024 && !name.includes('\\') && !name.includes(':') &&
    !/[\x00-\x1f\x7f]/.test(name) && name.endsWith('.json') &&
    name.split('/').every(s => s && !s.startsWith('.') && !SKIP.has(s));
}

async function readSafe(root, rel) {
  let file = root;
  for (const segment of rel.split('/')) {
    file = path.join(file, segment);
    const stat = await fs.lstat(file);
    if (stat.isSymbolicLink()) throw Error('symlink');
  }
  const real = await fs.realpath(file);
  const relative = path.relative(root, real);
  if (relative.startsWith('..' + path.sep) || relative === '..' || path.isAbsolute(relative)) throw Error('outside');
  const stat = await fs.stat(real);
  if (!stat.isFile() || stat.size > LIMIT) throw Error('invalid');
  const buffer = await fs.readFile(real);
  if (buffer.length > LIMIT || buffer.includes(0)) throw Error('invalid');
  return new TextDecoder('utf-8', {fatal: true}).decode(buffer);
}

async function* markdownFiles(root, rel = '') {
  const entries = await fs.readdir(path.join(root, rel), {withFileTypes: true});
  entries.sort((a,b) => a.name.localeCompare(b.name, 'en'));
  for (const entry of entries) {
    if (entry.name.startsWith('.') || SKIP.has(entry.name) || entry.isSymbolicLink()) continue;
    const child = rel ? rel + '/' + entry.name : entry.name;
    if (entry.isDirectory()) yield* markdownFiles(root, child);
    else if (entry.isFile() && /\.md$/i.test(entry.name)) yield child;
  }
}

// No source values, expected values, raw marker contents or absolute paths
// leave this function. The caller sees only counts and diagnostic locations.
export async function scan(directory) {
  const root = await fs.realpath(directory);
  const diagnostics = [];
  const cache = new Map();
  let files = 0, checks = 0, passed = 0;
  for await (const file of markdownFiles(root)) {
    files++;
    let text;
    try { text = await readSafe(root, file); }
    catch { diagnostics.push({file, line: 1, column: 1, ...failure('READ', 'Cannot read Markdown safely (size limit or encoding).')}); continue; }
    for (const item of parseMarkdown(text)) {
      checks++;
      const location = {file, line: item.line, column: item.column};
      const report = (code, message) => diagnostics.push({...location, code, message});
      if (item.error) { diagnostics.push({...location, ...item.error}); continue; }
      const {file: source, pointer} = item.ref;
      if (!validSource(source)) { report('SOURCE', 'Use a safe workspace-relative JSON file path.'); continue; }
      if (!cache.has(source)) {
        try { cache.set(source, {value: JSON.parse(await readSafe(root, source))}); }
        catch { cache.set(source, {error: true}); }
      }
      const data = cache.get(source);
      if (data.error) { report('SOURCE', 'Cannot read JSON source safely.'); continue; }
      const found = resolvePointer(data.value, pointer);
      if (!found.found) { report('POINTER', 'JSON Pointer is invalid or not found.'); continue; }
      if (!scalar(found.value) || !isDeepStrictEqual(item.expected, found.value)) {
        report('DRIFT', 'Documented value does not match the JSON source.'); continue;
      }
      passed++;
    }
  }
  return {files, checks, passed, diagnostics};
}
