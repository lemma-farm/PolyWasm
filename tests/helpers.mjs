import { readFileSync } from 'node:fs';
import { examples } from '../docs/examples.mjs';

export function project(id) {
  const { assets } = examples.find(scene => scene.id === id);
  const primary = id + '.json';
  const files = Object.fromEntries([primary,...assets].map(name => [
    name, readFileSync(new URL('../docs/examples/' + name, import.meta.url), name.endsWith('.json') ? 'utf8' : undefined)
  ]));
  const args = ['-j',primary,'--max_threads','1','--log_level','warning'];
  if (id === 'fit') args.push('--ns');
  return { files, args, primary };
}
