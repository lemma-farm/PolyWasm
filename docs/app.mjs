import { examples, setParameter, linear, suiteSparse } from './examples.mjs';
import { icon, thumbnail } from './icons.mjs';
import { View, colors } from './view.mjs';
import { compile } from './engine/binary.mjs';

const $ = id => document.getElementById(id);
const decoder = new TextDecoder();
let view, graphicsError, worker, selection, files, entry, result, input, timer, solving;
let revision = 0;
for (const el of document.querySelectorAll('[data-icon]')) el.outerHTML = icon(el.dataset.icon);
try { view = new View($('canvas'), $('axes')); }
catch (e) { graphicsError = e.message; }

function message(text, busy = false) {
  $('message').hidden = !text;
  $('message').querySelector('span').textContent = text || '';
  $('message').querySelector('.spinner').hidden = !busy;
}
function status(text, kind) {
  $('status').textContent = text;
  $('status').dataset.kind = kind;
}
function buttons() {
  $('run').classList.toggle('stopping', solving);
  $('run').innerHTML = solving ? 'Stop solve' : icon('play') + 'Run simulation';
  $('run').disabled = $('edit').disabled = !files;
  $('controls').noValidate = !!solving;
  for (const control of $('parameters').querySelectorAll('input,select')) control.disabled = !!solving;
}
function pause() {
  clearInterval(timer);
  timer = null;
  $('play').innerHTML = icon('play');
  $('play').setAttribute('aria-label','Play frames');
}
function clear() {
  pause();
  result = null;
  $('display').hidden = $('legend').hidden = $('axes').hidden = true;
  $('metrics').replaceChildren();
  $('log').textContent = '';
  $('downloads').replaceChildren();
  $('download').disabled = true;
  view?.set(null);
}
function cancel() {
  if (solving) {
    worker.terminate();
    worker = null;
    solving = false;
    buttons();
    status('Stopped','idle');
    message('Solve stopped. Run again to restart.');
  }
}
function fail(reason) {
  solving = false;
  buttons();
  status('Run failed','error');
  message(reason);
  $('log').textContent += '\n' + reason;
}
function download(name, body) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([body]));
  link.download = name.split('/').pop();
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 5000);
}
function metric(label, value) {
  const span = document.createElement('span'), tag = document.createElement('strong');
  tag.textContent = value;
  span.append(label, tag);
  $('metrics').append(span);
}
function format(n) {
  if (!n) return '0.000';
  return Math.abs(n) < .001 || Math.abs(n) >= 1000 ? n.toExponential(2) : n.toFixed(3);
}
function progress(slider) {
  slider.style.setProperty('--progress', 100 * (slider.value-slider.min)/(slider.max-slider.min || 1) + '%');
}
function frame(i) {
  const frames = result.field.frames;
  $('frame').value = i;
  progress($('frame'));
  if (result.history) {
    $('time').textContent = 'Iter ' + i + ' · E ' + Math.exp(result.history[i]).toLocaleString('en-US',{maximumFractionDigits:1});
  } else if (selection.id && input.time) {
    $('time').textContent = (input.time.tend*i / (frames.length - 1)).toFixed(3) + ' s';
  } else $('time').textContent = (i+1) + ' / ' + frames.length;
  view?.frame(i);
}
function show(data) {
  if (data.stage) {
    status(data.stage,'busy');
    message(data.stage + '…', true);
    return;
  }
  solving = false;
  buttons();
  $('log').textContent = data.log.join('\n');
  if (data.error) { fail(data.error); return; }
  result = data;
  for (const name of Object.keys({...files, ...data.outputs}).sort())
    $('downloads').add(new Option(name, name));
  $('download').disabled = false;
  status('Solved locally','ready');
  const stats = data.outputs['stats.json'];
  let metadata = {};
  if (stats) {
    try { metadata = JSON.parse(decoder.decode(stats)); } catch {}
  }
  const field = data.field;
  if (field) {
    const current = field.frames.at(-1);
    $('downloads').value = current.name;
    metric('Elements', (metadata.num_elements || current.count).toLocaleString('en-US'));
    if (metadata.num_dofs) metric('DOFs', metadata.num_dofs.toLocaleString('en-US'));
    if (selection.id === 'fit' && data.outputs['parameters.txt']) {
      result.history = decoder.decode(data.outputs['parameters.txt']).trim().split('\n').map(line => Number(line.split(':')[1]));
      metric('Fitted E', Math.exp(result.history.at(-1)).toFixed(2));
    }
    metric(current.scalar ? 'Max value' : 'Max |u|', format(field.max));
    $('warp-label').hidden = current.scalar;
    $('warp').value = selection.warp;
    progress($('warp'));
    $('factor').textContent = selection.warp.toFixed(1)+'×';
    $('quantity').textContent = current.scalar ? 'Solution' : 'Displacement';
    $('ticks').replaceChildren();
    for (let i=0; i<=5; ++i) {
      const tick = document.createElement('span');
      tick.textContent = format((field.max*(5-i) + field.min*i)/5);
      $('ticks').append(tick);
    }
    $('gradient').style.background = 'linear-gradient(to top,'+colors.join(',')+')';
    $('display').hidden = false;
    $('legend').hidden = $('axes').hidden = !view;
    $('frame').max = field.frames.length-1;
    $('timeline').hidden = field.frames.length === 1;
    view?.set(field, selection.warp);
    frame(field.frames.length-1);
  }
  if (selection.params.includes(linear) && !input.solver.nonlinear && Number.isFinite(metadata.time_solving))
    metric('Linear solve', Math.round(1000 * metadata.time_solving) + ' ms');
  metric('Run time', Math.round(data.elapsed) + ' ms');
  message(data.notice || graphicsError);
}

async function solve() {
  cancel();
  clear();
  solving = true;
  buttons();
  status('Running','busy');
  message('Loading PolyFEM…', true);
  const active = solverWorker();
  try {
    // The browser compiles asynchronously while we load the input and worker.
    // Keep the module when a cancellation discards the worker's entire heap.
    const code = await compile();
    if (active === worker) active.postMessage({files,entry,code});
  } catch (error) {
    if (active === worker) fail(error.message);
  }
}

function solverWorker() {
  if (worker) return worker;
  const active = worker = new Worker(new URL('./worker.mjs', import.meta.url), {type:'module'});
  active.onmessage = ({data}) => { if (worker === active) show(data); };
  active.onerror = e => {
    if (worker !== active) return;
    active.terminate();
    worker = null;
    fail(e.message || 'The solver worker stopped.');
  };
  return active;
}

function parameters() {
  $('parameters').replaceChildren();
  for (const spec of selection.params) {
    const value = spec.path.split('.').reduce((obj, key) => obj[key], input);
    const label = document.createElement('label');
    const control = document.createElement(spec.choices ? 'select' : 'input');
    if (spec.choices) {
      const suite = document.createElement('optgroup');
      suite.label = 'SuiteSparse';
      for (const name of spec.choices) {
        if (Object.hasOwn(suiteSparse,name)) suite.append(new Option(suiteSparse[name],name));
        else control.add(new Option(name.replace('Eigen::',''), name));
      }
      if (suite.childElementCount) control.append(suite);
    } else {
      Object.assign(control, { type:'number', min:spec.min, max:spec.max, step:spec.step, required:true });
    }
    control.value = value;
    control.oninput = () => {
      if (!control.validity.valid) return;
      setParameter(input, spec.path, spec.choices ? control.value : control.valueAsNumber);
      if (spec === linear) solverLink(control.value);
      files[entry] = JSON.stringify(input,null,2);
      status('Changes pending','idle');
    };
    label.append(spec.label, control);
    $('parameters').append(label);
  }
  if (!selection.id) $('parameters').textContent = 'Use the JSON editor to change this project.';
}

function solverLink(name) {
  const url = new URL(location.href);
  url.searchParams.set('solver',name.replace('Eigen::',''));
  history.replaceState(null,'',url);
}
function begin(example) {
  ++revision;
  cancel();
  clear();
  selection = example;
  files = undefined;
  $('parameters').replaceChildren();
  $('title').textContent = example.title;
  $('description').textContent = example.detail;
  $('model').textContent = example.type;
  $('dimension').textContent = !example.id ? 'JSON' : example.flat ? '2D' : '3D';
  for (const el of $('examples').children) el.setAttribute('aria-current', el.dataset.id === example.id);
  $('mobile').value = example.id || '';
  $('defaults').hidden = !example.id;
  const url = new URL(location.href);
  url.searchParams.delete('solver');
  if (example.id) url.searchParams.set('example',example.id);
  else url.searchParams.delete('example');
  history.replaceState(null,'',url);
  buttons();
  return revision;
}
async function load(example, requestedSolver) {
  const token = begin(example);
  status('Loading','busy');
  message('Loading input…', true);
  const primary = example.id+'.json';
  try {
    const entries = await Promise.all([primary,...example.assets].map(async name => {
      const response = await fetch(new URL('./examples/'+name,import.meta.url));
      if (!response.ok) throw Error('Could not load '+name);
      return [name, name.endsWith('.json') ? await response.text() : new Uint8Array(await response.arrayBuffer())];
    }));
    if (token !== revision) return;
    entry = primary;
    files = Object.fromEntries(entries);
    input = JSON.parse(files[entry]);
    if (requestedSolver && example.params.includes(linear)) {
      const choice = linear.choices.find(s => s.replace('Eigen::','') === requestedSolver);
      if (choice) {
        setParameter(input,linear.path,choice);
        files[entry] = JSON.stringify(input,null,2);
        solverLink(choice);
      }
    }
    parameters();
    solve();
  } catch (e) { if (token === revision) fail(e.message); }
}

for (const example of examples) {
  const button = document.createElement('button');
  button.className = 'example';
  button.dataset.id = example.id;
  button.innerHTML = thumbnail(example.id) + example.title + '<small>' + (example.flat?'2D':'3D') + '</small>';
  button.onclick = () => load(example);
  $('examples').append(button);
  $('mobile').add(new Option(example.title, example.id));
}
$('mobile').onchange = e => load(examples.find(x => x.id === e.target.value));
$('defaults').onclick = () => load(selection);
$('controls').onsubmit = e => {
  e.preventDefault();
  if (solving) cancel();
  else solve();
};
$('warp').oninput = e => {
  const warp = Number(e.target.value);
  progress(e.target);
  $('factor').textContent = warp.toFixed(1)+'×';
  if (view) { view.warp = warp; view.draw(); }
};
$('mesh').onclick = () => {
  if (!view) return;
  view.mesh = !view.mesh;
  $('mesh').setAttribute('aria-pressed',view.mesh);
  view.draw();
};
$('plus').onclick = () => view?.zoomBy(1.2);
$('minus').onclick = () => view?.zoomBy(1/1.2);
$('reset').onclick = () => view?.reset();
$('full').onclick = async () => {
  if (document.fullscreenElement) return document.exitFullscreen();
  if (document.fullscreenEnabled) {
    try { await $('workspace').requestFullscreen(); return; } catch {}
  }
  document.body.classList.toggle('expanded');
};
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') document.body.classList.remove('expanded');
});
$('vtu').onclick = () => {
  const name = result.field.frames[Number($('frame').value)].name;
  download(name,result.outputs[name]);
};
$('play').onclick = () => {
  if (timer) { pause(); return; }
  const last = Number($('frame').max);
  if (Number($('frame').value) === last) frame(0);
  $('play').innerHTML = icon('pause');
  $('play').setAttribute('aria-label','Pause frames');
  timer = setInterval(() => {
    const i = Number($('frame').value)+1;
    frame(i);
    if (i === last) pause();
  }, selection.id === 'fit' ? 350 : 170);
};
$('frame').oninput = e => { pause(); frame(Number(e.target.value)); };
$('details').onclick = () => { $('info').showModal(); $('log').scrollTop = $('log').scrollHeight; };
$('download').onclick = () => {
  const name = $('downloads').value;
  download(name, result.outputs[name] ?? files[name]);
};
for (const button of document.querySelectorAll('.close')) button.onclick = () => button.closest('dialog').close();

let drafts, current;
function edit(project, primary) {
  drafts = {...project};
  $('entry').replaceChildren();
  for (const name of Object.keys(project).filter(file => /\.json$/i.test(file)))
    $('entry').add(new Option(name,name));
  current = $('entry').value = primary;
  $('json').value = drafts[current];
  $('invalid').textContent = '';
  $('assets').textContent = 'Project files · '+Object.keys(project).join(', ');
  $('editor').showModal();
}
$('entry').onchange = e => {
  drafts[current] = $('json').value;
  current = e.target.value;
  $('json').value = drafts[current];
};
$('edit').onclick = () => edit(files,entry);
$('save').onclick = () => download(current,$('json').value);
$('apply').onclick = () => {
  drafts[current] = $('json').value;
  try {
    const config = JSON.parse(drafts[current]);
    if (!config || Array.isArray(config) || typeof config !== 'object') throw Error('Expected a JSON object.');
    $('editor').close();
    begin({title:current, detail:'Local project · '+Object.keys(drafts).length+' input files',
      type:config.states?'Adjoint optimization':'PolyFEM', params:[], warp:1});
    entry = current;
    files = drafts;
    input = config;
    parameters();
    solve();
  } catch (e) { $('invalid').textContent = e.message; }
};
$('import').onclick = () => { $('file-error').textContent = ''; $('importer').showModal(); };
$('choose').onclick = () => $('files').click();
$('folder').onclick = () => $('directory').click();
$('files').onchange = $('directory').onchange = async e => {
  const picked = [...e.target.files];
  e.target.value = '';
  try {
    const project = Object.create(null);
    for (const file of picked) {
      const name = file.webkitRelativePath?.split('/').slice(1).join('/') || file.name;
      if (Object.hasOwn(project,name)) throw Error('Duplicate file name: '+name);
      project[name] = /\.json$/i.test(name) ? await file.text() : new Uint8Array(await file.arrayBuffer());
    }
    const names = Object.keys(project).filter(f => /\.json$/i.test(f));
    if (!names.length) throw Error('Select at least one JSON file.');
    $('importer').close();
    edit(project, names.find(f => /(^|\/)run\.json$/i.test(f)) || names[0]);
  } catch (e) { $('file-error').textContent = e.message; }
};
// Start the three independent downloads together. solve() reports errors
// and can retry a failed engine download through compile().
compile().catch(() => {});
solverWorker();
const initial = new URLSearchParams(location.search);
load(examples.find(x => x.id === initial.get('example')) || examples[0],initial.get('solver'));
