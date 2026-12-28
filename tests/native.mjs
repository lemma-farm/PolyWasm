// Compare each exported solution at its spatial coordinates. Assembly order
// can differ between architectures, so do not compare the raw file bytes.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync, rmSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { project } from './helpers.mjs';
import { examples, linear, suiteSparse } from '../docs/examples.mjs';
import { run } from '../docs/engine/run.mjs';
import { readVTU } from '../docs/vtu.mjs';

if (!process.argv[2]) throw Error('Pass the native PolyFEM_bin executable path.');
const exe = resolve(process.argv[2]);
const key = (p,i) => [0,1,2].map(j=>Math.round(p[3*i+j]*1e10)).join(',');
function difference(a,b) {
  assert.equal(a.components,b.components);
  assert.equal(a.solution.length,b.solution.length);
  assert.equal(a.cells.length,b.cells.length);
  const refs = new Map(), d = a.components;
  let error = 0;
  for (let i=0; i<a.points.length/3; i++) {
    const k=key(a.points,i);
    if (!refs.has(k)) refs.set(k,[]);
    refs.get(k).push(i);
  }
  for (let i=0; i<b.points.length/3; i++) {
    const k=key(b.points,i), ref=refs.get(k)?.pop();
    assert.notEqual(ref,undefined,'Unmatched coordinate '+k);
    for (let j=0; j<d; ++j) error=Math.max(error,Math.abs(a.solution[ref*d+j]-b.solution[i*d+j]));
  }
  return error;
}

for (const {id,params:controls} of examples) {
  const {files,args,primary} = project(id);
  const cwd = mkdtempSync(join(tmpdir(),'polywasm-'));
  try {
    for (const [file,body] of Object.entries(files)) writeFileSync(join(cwd,file),body);
    const child = spawnSync(exe,args,{cwd,encoding:'utf8',timeout:120000});
    assert.equal(child.status,0,child.error?.message || child.stderr + child.stdout);
    const { outputs,status } = await run(files,args);
    assert.equal(status,0);
    const native = readdirSync(cwd).filter(n=>n.endsWith('.vtu')).sort();
    assert.ok(native.length);
    assert.deepEqual(Object.keys(outputs).filter(n=>n.endsWith('.vtu')).sort(),native);
    const max = Math.max(...native.map(n=>difference(readVTU(readFileSync(join(cwd,n))),readVTU(outputs[n]))));
    console.log(id, native.length, 'frames, max component error',max);
    assert.ok(max < 1e-8);
    if (process.argv.includes('--suitesparse') && controls.includes(linear)) {
      // Reuse the native example's default linear solver as an independent
      // reference for each alternative. No native SuiteSparse install needed.
      for (const name of Object.keys(suiteSparse)) {
        const config=JSON.parse(files[primary]);
        config.solver.linear.solver=name;
        const candidate=await run({...files,[primary]:JSON.stringify(config)},args);
        assert.equal(candidate.status,0,name);
        assert.deepEqual(Object.keys(candidate.outputs).filter(n=>n.endsWith('.vtu')).sort(),native);
        const error=Math.max(...native.map(n=>difference(
          readVTU(readFileSync(join(cwd,n))),readVTU(candidate.outputs[n]))));
        console.log(id,name,native.length,'frames, max component error',error);
        assert.ok(error < 1e-8,name);
      }
    }
    if (id === 'fit') {
      const params = text => text.trim().split('\n').map(l=>+l.split(':')[1]);
      const reference = params(readFileSync(join(cwd,'parameters.txt'),'utf8'));
      const actual = params(new TextDecoder().decode(outputs['parameters.txt']));
      assert.equal(actual.length,reference.length);
      actual.forEach((v,i)=>assert.ok(Math.abs(v-reference[i])<1e-8));
    }
  } finally { rmSync(cwd,{recursive:true,force:true}); }
}
