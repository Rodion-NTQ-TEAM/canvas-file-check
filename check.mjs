import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';

async function check(root) {
  const files = new Set();
  async function walk(dir) {
    for (const entry of await readdir(path.join(root, dir), {withFileTypes:true})) {
      const name = path.posix.join(dir, entry.name);
      if (entry.isDirectory() && !['.git','.obsidian','.trash'].includes(entry.name)) await walk(name);
      if (entry.isFile()) files.add(name);
    }
  }
  await walk('');
  const caseIndex = new Map();
  const basenameIndex = new Map();
  for (const file of files) {
    const key = file.normalize('NFC').toLowerCase();
    if (!caseIndex.has(key)) caseIndex.set(key, []);
    caseIndex.get(key).push(file);
    const basename = path.posix.basename(key);
    if (!basenameIndex.has(basename)) basenameIndex.set(basename, []);
    basenameIndex.get(basename).push(file);
  }
  const issues = [];
  let boards = 0, references = 0;
  for (const board of [...files].filter(f => /\.canvas$/i.test(f)).sort()) {
    boards++;
    let data;
    try { data = JSON.parse((await readFile(path.join(root, board), 'utf8')).replace(/^\uFEFF/, '')); }
    catch (error) {
      if (!(error instanceof SyntaxError)) throw error;
      issues.push({board, issue:'invalid-json'}); continue;
    }
    if (!data || typeof data !== 'object' || Array.isArray(data) || (data.nodes !== undefined && !Array.isArray(data.nodes))) {
      issues.push({board, issue:'invalid-board'}); continue;
    }
    for (const [index, node] of (data.nodes ?? []).entries()) {
      if (node?.type !== 'file') continue;
      references++;
      const location = {board, node:node.id ?? index};
      if (typeof node.file !== 'string' || !node.file.trim()) {
        issues.push({...location, issue:'invalid-reference'}); continue;
      }
      const target = path.posix.normalize(node.file.replaceAll('\\','/'));
      if (target.startsWith('/') || /^[a-z]:/i.test(target) || target === '..' || target.startsWith('../')) {
        issues.push({...location, target, issue:'outside-vault'}); continue;
      }
      if (files.has(target)) continue;
      const key = target.normalize('NFC').toLowerCase();
      const variants = caseIndex.get(key);
      const candidates = variants ?? basenameIndex.get(path.posix.basename(key));
      issues.push({...location, target, issue:variants ? 'spelling' : 'missing', candidates:candidates?.sort()});
    }
  }
  return {boards, references, issues};
}

const args = process.argv.slice(2);
try {
  if (args.length === 1 && args[0] === '--help') console.log('node check.mjs VAULT_FOLDER');
  else {
    if (args.length !== 1) throw Error('Expected one vault folder; see --help.');
    const report = await check(args[0]);
    console.log(JSON.stringify(report, null, 2));
    if (report.issues.length) process.exitCode = 1;
  }
} catch (error) { console.error(error.message); process.exitCode = 2; }
