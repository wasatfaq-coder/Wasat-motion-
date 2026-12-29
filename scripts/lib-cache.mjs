// Cache slow audit checks only for the exact command, runtime and input bytes that actually passed.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const FILE = path.join('.cache', 'checks.json');
const VERSION = 'wasat-check-cache-v2';
const runtime = () => ({node: process.version, execPath: process.execPath, platform: process.platform,
  arch: process.arch, nodeOptions: process.env.NODE_OPTIONS ?? '', tsxConfig: process.env.TSX_TSCONFIG_PATH ?? ''});
// Include the complete shared and topic source and helper scripts, not just the immediate imports.
// A permitted cross-topic import, change of a transitive validator or dependency update must invalidate a pass.
export const AUDIT_INPUTS = ['src', 'scripts', 'package.json', 'package-lock.json',
  'node_modules/.package-lock.json', 'tsconfig.json'];

/** A framed, full SHA-256 fingerprint. Missing optional inputs are explicit; unsafe inputs are not cacheable. */
export const hashInputs = (inputs, context = '') => {
  const h = crypto.createHash('sha256');
  const frame = value => {
    const bytes = Buffer.isBuffer(value) ? value : Buffer.from(String(value));
    const size = Buffer.alloc(8); size.writeBigUInt64BE(BigInt(bytes.length));
    h.update(size).update(bytes);
  };
  const seen = new Set();
  const walk = raw => {
    const file = path.resolve(raw);
    if (seen.has(file)) return;
    seen.add(file);
    frame(path.relative(process.cwd(), file));
    let stat;
    try { stat = fs.lstatSync(file); }
    catch (error) { if (error.code !== 'ENOENT') throw error; frame('missing'); return; }
    // Never follow symlinks or read special files: an untracked dependency must force a real check.
    if (stat.isSymbolicLink()) throw Error('symlink input');
    if (stat.isDirectory()) {
      frame('directory');
      for (const name of fs.readdirSync(file).sort()) walk(path.join(file, name));
    } else if (stat.isFile()) { frame('file'); frame(fs.readFileSync(file)); }
    else throw Error('non-regular input');
  };
  try {
    frame(VERSION); frame(JSON.stringify(runtime())); frame(context);
    for (const file of [...new Set(inputs.map(f => path.resolve(f)))].sort()) walk(file);
    return h.digest('hex');
  } catch { return null; }
};
const load = () => {
  try {
    const value = JSON.parse(fs.readFileSync(FILE, 'utf8'));
    if (value && typeof value === 'object' && !Array.isArray(value)) return value;
  } catch { /* malformed or missing cache is a miss */ }
  return {};
};
export const passedBefore = (name, snapshot) => {
  const cache = load();
  return typeof snapshot === 'string' && /^[a-f0-9]{64}$/.test(snapshot) &&
    Object.hasOwn(cache, name) && cache[name] === snapshot;
};

/** Never certify bytes that appeared while the validator was running. A cache write failure is only a miss. */
export const markPassed = (name, inputs, context, snapshot) => {
  if (!snapshot || hashInputs(inputs, context) !== snapshot) return false;
  const temp = `${FILE}.${process.pid}.${crypto.randomUUID()}.tmp`;
  try {
    const c = {...load(), [name]: snapshot};
    fs.mkdirSync(path.dirname(FILE), {recursive: true});
    fs.writeFileSync(temp, JSON.stringify(c, null, 1) + '\n', {flag: 'wx'});
    fs.renameSync(temp, FILE);
    return true;
  } catch { return false; }
  finally { try { fs.rmSync(temp, {force: true}); } catch { /* cache is optional */ } }
};
