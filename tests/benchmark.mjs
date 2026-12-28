// Alternate direct solvers on the same loaded, refined 3D cube in Chromium.
// The first pass of each solver is a warm-up. Only the engine is reused.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { project } from './helpers.mjs';
import { readVTU } from '../docs/vtu.mjs';

const base = process.argv[2] || 'http://127.0.0.1:8806/';
const { files, primary } = project('stretch');
const input = JSON.parse(files[primary]);
input.geometry.n_refs = 4;
input.materials.type = 'LinearElasticity';
input.boundary_conditions = {
  dirichlet_boundary:[{id:1,value:[0,0,0]}],
  neumann_boundary:[{id:3,value:[0,-100,0]}]
};
delete input.solver.nonlinear;
const solvers = ['Eigen::SimplicialLDLT','Eigen::CholmodSupernodalLLT'];
const median = values => values.sort((a,b)=>a-b)[1];
const times = new Map(solvers.map(name=>[name,[]]));
const browser = await chromium.launch({executablePath:process.env.CHROMIUM});
try {
  const page = await browser.newPage();
  await page.goto(base);
  await page.waitForSelector('#status[data-kind="ready"]');
  await page.evaluate(()=>{
    window.benchmarkWorker = new Worker('./worker.mjs',{type:'module'});
  });
  let baseline;
  for (let pass=0; pass<4; pass++) {
    for (const name of pass%2 ? [...solvers].reverse() : solvers) {
      input.solver.linear.solver = name;
      const sample = await page.evaluate(({input,mesh})=>new Promise((resolve,reject)=>{
        const worker=window.benchmarkWorker;
        worker.onerror = e=>reject(Error(e.message));
        worker.onmessage = ({data})=>{
          if (data.stage) return;
          if (data.error) return reject(Error(data.error));
          const stats=JSON.parse(new TextDecoder().decode(data.outputs['stats.json']));
          const field=data.outputs['result.vtu'];
          // Serialize the VTU after timing so we can compare every node.
          const chunks=[];
          for (let i=0;i<field.length;i+=32768)
            chunks.push(String.fromCharCode(...field.subarray(i,i+32768)));
          resolve({stats,elapsed:data.elapsed,vtu:btoa(chunks.join(''))});
        };
        worker.postMessage({entry:'test.json',files:{'test.json':JSON.stringify(input),'cube.msh':mesh}});
      }),{input,mesh:files['cube.msh'].toString()});
      assert.equal(sample.stats.args.solver.linear.solver,name);
      assert.equal(sample.stats.solver_info.solver_info,'Success');
      assert.equal(sample.stats.num_dofs,14739);
      const {solution}=readVTU(Buffer.from(sample.vtu,'base64'));
      baseline??=solution;
      assert.equal(solution.length,baseline.length);
      assert.ok(solution.every((v,i)=>Math.abs(v-baseline[i])<1e-8));
      const linear=Math.round(1000*sample.stats.time_solving);
      const total=Math.round(sample.elapsed);
      console.log(pass || 'warm-up',name,linear,'ms linear',total,'ms CLI');
      if (pass) times.get(name).push({linear,total});
    }
  }
  for (const [name,runs] of times)
    console.log('Median',name,median(runs.map(r=>r.linear)),'ms linear',median(runs.map(r=>r.total)),'ms CLI');
} finally { await browser.close(); }
