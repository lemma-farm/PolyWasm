import { compile, run } from './engine/run.mjs';
import { preview } from './vtu.mjs';

onmessage = async ({ data: { files, entry } }) => {
  const log = [];
  function print(line) {
    line = line.replace(/\x1b\[[0-9;]*m/g, '');
    log.push(line);
    if (log.length > 3000) log.splice(0, 500);
    const step = line.match(/Saving (?:iteration (\d+)|vtu to .*?step_(\d+)\.vtu)/);
    if (step) postMessage({ stage: step[1] ? 'Iteration ' + step[1] : 'Step ' + step[2] });
  }
  try {
    await compile();
    postMessage({ stage: 'Solving locally' });
    // The pinned optimization schema validates functionals separately from
    // top-level keys, as in PolyFEM's own test_opt.cpp.
    const options = JSON.parse(files[entry]).states ? ['--ns'] : [];
    const result = await run(files, ['-j', entry, '--max_threads', '1', '--log_level', 'info', ...options], print);
    if (result.status !== 0) throw Error(log.at(-1) || 'PolyFEM exited with status ' + result.status);
    const buffers = Object.values(result.outputs).map(file => file.buffer);
    try {
      result.field = preview(result.outputs);
      for (const frame of result.field.frames) buffers.push(frame.vertices.buffer);
    } catch (e) {
      // The CLI can emit files other than renderable volume solutions.
      result.notice = e.message;
    }
    postMessage({ ...result, log }, buffers);
  } catch (error) {
    postMessage({ error: error.message || String(error), log });
  }
};
