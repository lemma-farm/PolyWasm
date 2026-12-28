let compiled;
export function compile() {
  return compiled ??= loadBinary().catch(error => {
    compiled = undefined;
    throw error;
  });
}

async function loadBinary() {
  const url = new URL('./polyfem.wasm.gz', import.meta.url);
  if (url.protocol === 'file:' && typeof process !== 'undefined') {
    const { readFile } = await import('node:fs/promises');
    const { gunzipSync } = await import('node:zlib');
    return WebAssembly.compile(gunzipSync(await readFile(url)));
  }
  const response = await fetch(url);
  if (!response.ok) throw Error(`Engine download failed (HTTP ${response.status})`);
  // GitHub Pages serves the precompressed file as data. Also support servers
  // that transparently serve this asset with Content-Encoding: gzip.
  const body = response.headers.get('Content-Encoding') === 'gzip'
    ? response.body : response.body.pipeThrough(new DecompressionStream('gzip'));
  return WebAssembly.compileStreaming(new Response(body, {
    headers: { 'Content-Type': 'application/wasm' }
  }));
}
