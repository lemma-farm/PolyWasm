import test from 'node:test';
import assert from 'node:assert/strict';
import { project } from './helpers.mjs';
import { run } from '../docs/engine/run.mjs';
import { preview, readVTU } from '../docs/vtu.mjs';
import { examples, setParameter, suiteSparse } from '../docs/examples.mjs';

const text = data => new TextDecoder().decode(data);
const close = (x,y,eps=1e-8) => assert.ok(Math.abs(x-y)<eps, `${x} != ${y}`);
async function solve(id, modify) {
  const {args,files,primary} = project(id);
  const config = JSON.parse(files[primary]);
  modify?.(config,files);
  files[primary] = JSON.stringify(config);
  const log = [];
  args[args.indexOf('warning')] = 'info';
  const {status,outputs} = await run(files,args,line=>log.push(line));
  assert.equal(status,0,log.slice(-4).join('\n'));
  return {outputs,log:log.join('\n')};
}

// Native references use PolyFEM 76205bf. See native.mjs for full comparisons.
const expected = {
  cantilever:[2886,1,.4492613028023184], twist:[651,11,1.3181023160366745],
  stretch:[384,1,.1], plate:[16797,1,1.2199499696469174],
  laplace:[3072,1,1.0004115751817582], impact:[12,17,.38137760706862245],
  fit:[48,16,.3370960055245731]
};
for (const {id} of examples) test(id+' solves and yields a finite field',async()=>{
  const {outputs} = await solve(id);
  const {min,max,frames} = preview(outputs);
  const [count,length,peak] = expected[id];
  assert.ok(min<max);
  close(max,peak);
  assert.equal(frames.length,length);
  assert.ok(frames.every(frame=>frame.count===count && frame.vertices.length%21===0));
  if (id==='stretch') {
    // Surface of a 4x4x4 cube after cancelling interior faces.
    assert.equal(frames[0].vertices.length/21,192);
    close(JSON.parse(text(outputs['stats.json'])).err_l2,.06061186780779941);
  }
  if (id==='plate') close(JSON.parse(text(outputs['stats.json'])).err_l2,.00010197866706619797);
  if (id==='impact') {
    let gap = Infinity;
    for (const {name} of frames) {
      const {points,solution} = readVTU(outputs[name]);
      for (let j=1;j<points.length;j+=3) {
        if (points[j]>.5) gap=Math.min(gap,points[j]+solution[j]-.5);
        else close(solution[j],0);
      }
    }
    assert.ok(gap > 0 && gap < .01, 'the falling body enters the barrier and stays above the fixed block');
  }
  if (id==='fit') assert.match(text(outputs['opt_state_0_iter_0.msh']),/4\.1 0 8/);
});

test('changing traction recomputes the linear field with AMGCL',async()=>{
  const {outputs} = await solve('cantilever', config=>{
    config.solver.linear.solver='AMGCL';
    config.boundary_conditions.neumann_boundary[0].value[1] *= .5;
  });
  close(preview(outputs).max,expected.cantilever[2]/2);
});

test('all six SuiteSparse choices solve the 3D beam without fallback',async t=>{
  const field = outputs => readVTU(outputs['result.vtu']).solution;
  const baseline = field((await solve('cantilever')).outputs);
  assert.equal(Object.keys(suiteSparse).length,6);
  for (const name of Object.keys(suiteSparse)) {
    await t.test(name,async()=>{
      const {outputs,log}=await solve('cantilever', config=>{config.solver.linear.solver=name;});
      assert.ok(log.includes(name+'...'));
      assert.doesNotMatch(log,/falling back/i);
      const stats=JSON.parse(text(outputs['stats.json']));
      assert.equal(stats.args.solver.linear.solver,name);
      assert.equal(stats.solver_info.solver_info,'Success');
      const values=field(outputs);
      assert.equal(values.length,baseline.length);
      assert.ok(values.every((v,i)=>Math.abs(v-baseline[i])<1e-8));
    });
  }
});

test('constraint factors remain usable across nonlinear steps',async t=>{
  const reference=await solve('twist');
  for (const name of ['Eigen::UmfPackLU','Eigen::SPQR','Eigen::CholmodSupernodalLLT']) {
    await t.test(name,async()=>{
      const {outputs}=await solve('twist',config=>{config.solver.linear.solver=name;});
      const {frames,max}=preview(outputs);
      assert.equal(frames.length,11);
      close(max,expected.twist[2]);
      // A prescribed end rotation alone cannot validate the interior field.
      for (const frame of frames) {
        const values=readVTU(outputs[frame.name]).solution;
        const expectedField=readVTU(reference.outputs[frame.name]).solution;
        assert.equal(values.length,expectedField.length);
        assert.ok(values.every((v,i)=>Math.abs(v-expectedField[i])<1e-8));
      }
    });
  }
});

for (const solver of ['L-BFGS','BFGS','L-BFGS-B','GradientDescent','MMA','ADAM','StochasticADAM','StochasticGradientDescent']) {
  test(solver+' fits the modulus',async()=>{
    const {outputs,log} = await solve('fit', config=>{
      setParameter(config,'solver.nonlinear.solver',solver);
      if (solver.startsWith('Stochastic')) {
        // With one parameter a random mask can drop the whole direction.
        config.solver.nonlinear[solver] = {erase_component_probability:0};
        if (solver.endsWith('ADAM')) config.solver.nonlinear[solver].alpha=.1;
      }
    });
    const xs=text(outputs['parameters.txt']).trim().split('\n').map(l=>+l.split(':')[1]);
    close(Math.exp(xs.at(-1)),9763.798,.1);
    if (solver.endsWith('ADAM')) {
      // Verify bias correction and the accumulated moments, including t=1.
      close(xs[1],9.80348755392507);
      close(xs[2],9.703502854747743);
      assert.ok(log.includes('['+solver+']['));
    }
  });
}

for (const prefix of ['', 'Dense']) {
  for (const strategy of ['Newton','ProjectedNewton','RegularizedNewton','RegularizedProjectedNewton']) {
    const name=prefix+strategy;
    test(name+' uses the FE Hessian on a small cube',async()=>{
      const {outputs,log}=await solve('stretch',config=>{
        config.geometry.n_refs=1;
        config.solver.nonlinear.solver=strategy==='Newton' ? name : [{type:name}];
        if (prefix) config.solver.linear.solver='Eigen::PartialPivLU';
      });
      close(preview(outputs).max,.1);
      // RegularizedNewton uses the same log label for both projection flags.
      const label=(prefix || 'Sparse')+strategy.replace('RegularizedProjected','Regularized');
      assert.ok(log.split('\n').some(line=>line.includes(label) && line.includes('Finished')));
    });
  }
}

test('mesh input supports binary MSH 4.1 desktop tags',async()=>{
  const pieces = [];
  function write(method,size,...values) {
    const b=Buffer.alloc(size*values.length);
    values.forEach((v,i)=>b[method](v,i*size));
    pieces.push(b);
  }
  const int=(...v)=>write('writeInt32LE',4,...v);
  const tags=(...v)=>write('writeBigUInt64LE',8,...v.map(BigInt));
  const floats=(...v)=>write('writeDoubleLE',8,...v);
  const put=s=>pieces.push(Buffer.from(s));
  put('$MeshFormat\n4.1 1 8\n'); int(1); put('\n$EndMeshFormat\n$Nodes\n');
  tags(1,8,1,8); int(3,0,0); tags(8,1,2,3,4,5,6,7,8);
  const rows=project('laplace').files['cube.msh'].toString().trim().split('\n');
  const nodes=rows.slice(rows.indexOf('$EndNodes')-8,rows.indexOf('$EndNodes'));
  floats(...nodes.join(' ').split(/\s+/).map(Number));
  put('\n$EndNodes\n$Elements\n'); tags(1,6,1,6); int(3,0,4); tags(6);
  tags(...rows.slice(-7,-1).join(' ').split(/\s+/).map(Number));
  put('\n$EndElements\n');
  const {outputs}=await solve('laplace',(_,files)=>{files['cube.msh']=Buffer.concat(pieces);});
  close(preview(outputs).max,expected.laplace[2]);
});

test('an invalid input fails and a fresh instance can run in a subdirectory',async()=>{
  const bad = await run({'bad.json':'{'},['-j','bad.json'],()=>{});
  assert.notEqual(bad.status,0);
  const {files} = project('stretch');
  const nested = Object.fromEntries(Object.entries(files).map(([k,v])=>['inputs/'+k,v]));
  const good = await run(nested,['-j','inputs/stretch.json','-o','outputs','--max_threads','1'],()=>{});
  assert.equal(good.status,0);
  assert.ok(good.outputs['outputs/result.vtu']);
  await assert.rejects(run({'../bad':'a'},[],()=>{}),/relative input/);
});
