// The compiled code is immutable. Every job gets a new heap, C++ globals and MEMFS.
import createPolyFEM from './polyfem.mjs';

import { compile } from './binary.mjs';
export { compile };

export async function instantiate(print = console.log, code) {
  code ??= await compile();
  return createPolyFEM({
    print, printErr: print,
    instantiateWasm(imports, receive) {
      const instance = new WebAssembly.Instance(code, imports);
      receive(instance);
      return instance.exports;
    }
  });
}

function collect(fs, inputs, path, outputs) {
  for (const child of fs.readdir(path || '.')) {
    if (child === '.' || child === '..') continue;
    const name = path ? path + '/' + child : child;
    const stat = fs.lstat(name);
    if (fs.isDir(stat.mode)) collect(fs, inputs, name, outputs);
    else if (fs.isFile(stat.mode) && !Object.hasOwn(inputs, name)) outputs[name] = fs.readFile(name);
  }
}

// files is a record of relative paths to strings or Uint8Arrays. args is
// the original CLI argument vector, excluding argv[0].
export async function run(files, args, print = console.log, code) {
  const { FS, callMain } = await instantiate(print, code);
  FS.mkdir('/job');
  FS.chdir('/job');
  for (const [name, content] of Object.entries(files)) {
    if (name.split('/').some(part => !part || part === '.' || part === '..' || /[\\\0]/.test(part)))
      throw Error('Expected a relative input path: ' + name);
    if (name.includes('/')) FS.mkdirTree('/job/' + name.slice(0, name.lastIndexOf('/')));
    FS.writeFile(name, content);
  }
  const start = performance.now();
  const status = callMain([...args]);
  const elapsed = performance.now() - start;
  const outputs = Object.create(null);
  collect(FS, files, '', outputs);
  return { status, elapsed, outputs };
}
