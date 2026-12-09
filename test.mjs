import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

test('check boards after a cross-platform move', async t => {
  const root = await mkdtemp(path.join(tmpdir(), 'canvas-check-'));
  t.after(() => rm(root,{recursive:true,force:true}));
  const run = () => spawnSync(process.execPath,[fileURLToPath(new URL('check.mjs',import.meta.url)),root],{encoding:'utf8'});
  await mkdir(path.join(root,'Boards'));
  await writeFile(path.join(root,'Été.pdf'),'fixture');
  const board = path.join(root,'Boards','Study.canvas');
  const node = (id,file) => ({type:'file',id,file});
  await writeFile(board,JSON.stringify({nodes:[node('good','Été.pdf')]}));
  assert.equal(run().status,0);
  await writeFile(board,JSON.stringify({nodes:[node('case','été.pdf'),node('gone','x.png'),node('outside','../a'),{type:'text',text:'hello'}]}));
  await writeFile(path.join(root,'bad.canvas'),'{');
  const result = run();
  assert.equal(result.status,1);
  const report = JSON.parse(result.stdout);
  assert.equal(report.boards,2);
  assert.equal(report.references,3);
  assert.deepEqual(report.issues.map(i=>i.issue),['spelling','missing','outside-vault','invalid-json']);
  assert.deepEqual(report.issues[0].candidates,['Été.pdf']);
});
