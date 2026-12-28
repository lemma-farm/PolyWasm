import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { examples, suiteSparse } from '../docs/examples.mjs';
import { readVTU } from '../docs/vtu.mjs';

const base = process.argv[2] || 'http://127.0.0.1:8806/';
const browser = await chromium.launch({executablePath:process.env.CHROMIUM, args:['--enable-unsafe-swiftshader']});
const page = await browser.newPage({viewport:{width:1366,height:768}});
const requests = [], errors = [];
page.on('pageerror', e => errors.push(e.message));
page.on('request', r => requests.push(r.url()));
page.on('console', m => { if (m.type()==='error') errors.push(m.text()); });

async function solved() {
  await page.waitForFunction(()=>['ready','error'].includes(document.querySelector('#status').dataset.kind));
  assert.equal(await page.locator('#status').getAttribute('data-kind'),'ready',await page.locator('#message span').textContent());
  assert.equal(await page.locator('#message').isVisible(),false,await page.locator('#message span').textContent());
  // Force a redraw and inspect pixels before WebGL clears the drawing buffer.
  const pixels=await page.evaluate(()=>{
    document.querySelector('#reset').click();
    const gl=document.querySelector('canvas').getContext('webgl2');
    const w=gl.drawingBufferWidth, h=gl.drawingBufferHeight;
    const rgba=new Uint8Array(w*h*4);
    gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,rgba);
    let count=0;
    for(let i=3;i<rgba.length;i+=4) if (rgba[i]) count++;
    return count/(w*h);
  });
  assert.ok(pixels>.015,'Expected a rendered mesh, got '+pixels);
  console.log(await page.locator('h1').textContent(), (await page.locator('#metrics').innerText()).replaceAll('\n',' '));
}
async function choose(id) {
  await page.click('[data-id="'+id+'"]');
  await solved();
}
try {
  await page.goto(base+'?example=cantilever&solver=CholmodSupernodalLLT');
  await solved();
  assert.equal(await page.inputValue('#parameters select'),'Eigen::CholmodSupernodalLLT');
  assert.match(await page.locator('#log').textContent(),/Eigen::CholmodSupernodalLLT\.\.\./);
  assert.match(await page.locator('#metrics').textContent(),/0\.449/);
  const download=page.waitForEvent('download');
  await page.click('#vtu');
  const vtu=readVTU(await readFile(await (await download).path()));
  assert.equal(vtu.cells.length,2886);
  // Cancel and restart in the same event loop turn to exercise the loading race.
  await page.evaluate(()=>{
    const run = document.querySelector('#run');
    run.click();
    run.click();
  });
  assert.equal(await page.locator('#status').textContent(),'Stopped');
  await page.fill('input[type=number]:first-of-type','-10');
  await page.click('#run');
  await solved();
  assert.match(await page.locator('#metrics').textContent(),/0\.225/);
  for(const name of Object.keys(suiteSparse)) {
    await page.selectOption('#parameters select', name);
    await page.click('#run');
    await solved();
    assert.ok((await page.locator('#log').textContent()).includes(name+'...'));
    assert.match(await page.locator('#metrics').textContent(),/0\.225/);
  }
  await page.click('#defaults');
  await solved();
  assert.equal(await page.inputValue('#parameters select'),'Eigen::SimplicialLDLT');
  assert.equal(new URL(page.url()).searchParams.has('solver'),false);
  await page.click('#mesh');
  assert.equal(await page.locator('#mesh').getAttribute('aria-pressed'),'false');
  await page.locator('#warp').press('Home');
  assert.equal(await page.locator('#factor').textContent(),'0.0×');
  await page.click('#mesh');
  for(const {id} of examples.slice(1)) {
    await choose(id);
    if(['impact','fit','twist'].includes(id)) {
      const ticks=await page.locator('#ticks').innerText();
      const last=await page.inputValue('#frame');
      await page.click('#play');
      await page.waitForFunction(()=>Number(document.querySelector('#frame').value)>0);
      await page.click('#play');
      assert.notEqual(await page.inputValue('#frame'),last);
      await page.locator('#frame').press('Home');
      assert.equal(await page.inputValue('#frame'),'0');
      await page.locator('#frame').press('End');
      assert.equal(await page.inputValue('#frame'),last);
      assert.equal(await page.locator('#ticks').innerText(),ticks);
    }
  }
  await page.selectOption('#parameters select','ADAM');
  await page.click('#run');
  await solved();
  assert.match(await page.locator('#metrics').textContent(),/9763\.80/);
  await page.click('#details');
  assert.match(await page.locator('#log').innerText(),/\[ADAM\].*Finished/);
  await page.keyboard.press('Escape');
  assert.equal(requests.filter(url=>url.includes('polyfem.wasm.gz')).length,1);
  assert.ok(requests.every(url=>url.startsWith(base) && !/\.(vtu|pvd|vtm)($|\?)/.test(url)));
  // Import and render a mesh with networking disabled.
  await page.context().setOffline(true);
  await page.click('#import');
  await page.setInputFiles('#files',['docs/examples/laplace.json','docs/examples/cube.msh']);
  await page.fill('#json','{');
  await page.click('#apply');
  assert.ok(await page.locator('#invalid').textContent());
  await page.fill('#json',await readFile('docs/examples/laplace.json','utf8'));
  await page.click('#apply');
  await solved();
  await page.setViewportSize({width:375,height:812});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth));
  assert.deepEqual(errors,[]);
} finally { await browser.close(); }
