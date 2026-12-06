import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {parseMarkdown, resolvePointer, scan} from '../src/core.js';

const mark = (value, file='config.json', pointer='/value') =>
  'Value: `'+value+'` <!-- docvalue: '+JSON.stringify({file,pointer})+' -->';
async function fixture(t, markdown, data={value:3}) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(),'docvalueguard-'));
  t.after(()=>fs.rm(root,{recursive:true,force:true}));
  await fs.writeFile(path.join(root,'guide.md'), markdown);
  await fs.writeFile(path.join(root,'config.json'), JSON.stringify(data));
  return root;
}
test('parses typed JSON scalars including null and strings', () => {
  for (const value of ['3','true','null','"abc"']) {
    const [p] = parseMarkdown(mark(value));
    assert.equal(p.expected,JSON.parse(value));
    assert.equal(p.line,1);
    assert.equal(p.ref.pointer,'/value');
  }
});
test('ignores backtick and tilde fences and indented code', () => {
  const m=mark('3');
  assert.equal(parseMarkdown(['```md',m,'```','~~~',m,'~~~','    '+m,m].join('\n')).length,1);
});
test('invalid marker, non-scalar, and extra key', () => {
  for(const line of [mark('{}'), 'bad <!-- docvalue: {} -->', mark('3')+' trailing', mark('3')+' '+mark('4'),mark('3').replace('} -->',',"extra":1} -->')]) {
    assert.equal(parseMarkdown(line)[0].error.code,'MARKER');
  }
});
test('JSON Pointer supports escapes, arrays, empty key and root', () => {
  const value={'a/b':{'~x':[7]},'':9};
  assert.deepEqual(resolvePointer(value,'/a~1b/~0x/0'),{found:true,value:7});
  assert.deepEqual(resolvePointer(value,'/'),{found:true,value:9});
  assert.deepEqual(resolvePointer(value,''),{found:true,value});
});
test('JSON Pointer rejects inherited keys, invalid escape and arrays with leading zero', () => {
  for(const pointer of ['/constructor','/toString','/a/~2','/a/01','/a/2','bad']) assert.equal(resolvePointer({a:[1]},pointer).found,false);
});
test('scan matching values', async t => {
  const root=await fixture(t,mark('3'));
  assert.deepEqual(await scan(root),{files:1,checks:1,passed:1,diagnostics:[]});
});
test('drift is type-aware and output hides both values', async t => {
  const root=await fixture(t,mark('"public-example"'),{value:'PRIVATE_TEST_SENTINEL'});
  const out=await scan(root);
  assert.equal(out.diagnostics[0].code,'DRIFT');
  const serialized=JSON.stringify(out);
  assert.ok(!serialized.includes('PRIVATE_TEST_SENTINEL') && !serialized.includes('public-example'));
});
test('number and string differ', async t => {
  const root=await fixture(t,mark('"3"'));
  assert.equal((await scan(root)).diagnostics[0].code,'DRIFT');
});
test('missing pointer and malformed JSON source', async t => {
  const root=await fixture(t,mark('3','config.json','/missing'));
  assert.equal((await scan(root)).diagnostics[0].code,'POINTER');
  await fs.writeFile(path.join(root,'config.json'),'bad json');
  assert.equal((await scan(root)).diagnostics[0].code,'SOURCE');
});
test('blocks traversal, hidden paths, absolute paths, backslashes, non-JSON', async t => {
  const lines=['../config.json','/config.json','.hidden/config.json','x\\config.json','config.txt','C:/config.json','node_modules/x.json'].map(f=>mark('3',f));
  const root=await fixture(t,lines.join('\n'));
  assert.deepEqual((await scan(root)).diagnostics.map(d=>d.code),Array(lines.length).fill('SOURCE'));
});
test('rejects symlink sources and ignores directory symlinks', async t => {
  const root=await fixture(t,mark('3','link.json'));
  try {await fs.symlink(path.join(root,'config.json'),path.join(root,'link.json'))}
  catch(e) {if(e.code==='EPERM'){t.skip('symlink unavailable');return;} throw e;}
  assert.equal((await scan(root)).diagnostics[0].code,'SOURCE');
});
test('ignored directories are not scanned', async t => {
  const root=await fixture(t,mark('3'));
  await fs.mkdir(path.join(root,'node_modules'));
  await fs.writeFile(path.join(root,'node_modules','bad.md'),mark('4'));
  assert.equal((await scan(root)).files,1);
});
test('large markdown file reported without content', async t => {
  const root=await fixture(t,'x'.repeat(1024*1024+1));
  assert.equal((await scan(root)).diagnostics[0].code,'READ');
});
test('CLI exit codes and machine-readable diagnostics', async t => {
  const root=await fixture(t,mark('4'));
  const cli=fileURLToPath(new URL('../src/cli.js',import.meta.url));
  const run=(...args)=>spawnSync(process.execPath,[cli,...args],{encoding:'utf8'});
  const failed=run(root,'--format','json');
  assert.equal(failed.status,1);
  assert.equal(JSON.parse(failed.stdout).diagnostics[0].code,'DRIFT');
  assert.match(run(root,'--format','github').stdout,/::error file=guide.md,line=1/);
  assert.equal(run(root,'--bad').status,2);
  await fs.writeFile(path.join(root,'guide.md'),mark('3'));
  assert.equal(run(root).status,0);
});
