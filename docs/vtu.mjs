// PolyFEM's ParaViewO writer uses little-endian appended data. The XML
// prefix is text, but treating the entire file as UTF-8 corrupts the fields.
const decode = new TextDecoder();
const types = { Float64: Float64Array, Float32: Float32Array, UInt8: Uint8Array, Int32: Int32Array };
export function readVTU(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const xml = decode.decode(bytes.subarray(0, 65536));
  const tag = xml.match(/<AppendedData encoding="raw">\s*_/);
  if (!tag || !xml.includes('byte_order="LittleEndian"') || !xml.includes('header_type="UInt64"'))
    throw Error('Expected PolyFEM raw VTU output.');
  const base = new TextEncoder().encode(xml.slice(0, tag.index + tag[0].length)).length;
  const data = Object.create(null);
  for (const match of xml.slice(0, tag.index).matchAll(/<DataArray\s+([^>]+)>/g)) {
    const attr = Object.fromEntries([...match[1].matchAll(/(\w+)="([^"]+)"/g)].map(([,k,v]) => [k,v]));
    const key = attr.Name || 'points';
    if (!['points', 'solution', 'types', 'connectivity', 'offsets'].includes(key)) continue;
    const at = base + Number(attr.offset);
    const length = Number(view.getBigUint64(at, true));
    const Type = types[attr.type];
    if (!Type || length % Type.BYTES_PER_ELEMENT || length > view.byteLength - at - 8)
      throw Error('Invalid VTU array: ' + key);
    data[key] = new Type(bytes.buffer.slice(bytes.byteOffset + at + 8, bytes.byteOffset + at + 8 + length));
  }
  const { points, solution, connectivity, offsets, types: cells } = data;
  if (!points?.length || !solution || !connectivity || !cells?.length || offsets?.length !== cells.length ||
      offsets.at(-1) !== connectivity.length) throw Error('No usable solution in VTU file.');
  const components = 3 * solution.length / points.length;
  if (![1, 2, 3].includes(components)) throw Error('Expected a scalar or vector solution.');
  return { points, solution, connectivity, offsets, cells, components };
}

// VTU points are duplicated across elements. Match rest coordinates before
// cancelling shared faces. Keep the original point IDs for field sampling.
function exterior({ points, connectivity, offsets, cells }) {
  const ids = new Uint32Array(points.length / 3);
  const unique = new Map(), faces = new Map(), indices = [];
  for (let i = 0; i < ids.length; ++i) {
    const p = i * 3;
    const key = [points[p], points[p+1], points[p+2]].map(n => n.toPrecision(12)).join(',');
    if (!unique.has(key)) unique.set(key, unique.size);
    ids[i] = unique.get(key);
  }
  function face(i,j,k) {
    const a=ids[i], b=ids[j], c=ids[k];
    const lo=Math.min(a,b,c), hi=Math.max(a,b,c);
    const key=lo+','+(a+b+c-lo-hi)+','+hi;
    if (!faces.delete(key)) faces.set(key, [i,j,k]);
  }
  let offset = 0;
  for (let i = 0; i < cells.length; ++i) {
    const a=connectivity[offset], b=connectivity[offset+1], c=connectivity[offset+2], d=connectivity[offset+3];
    switch (cells[i]) {
      case 5: indices.push(a,b,c); break;
      case 9: indices.push(a,b,c,a,c,d); break;
      case 10: face(a,c,b); face(a,b,d); face(a,d,c); face(b,c,d); break;
      default: throw Error('Unsupported VTK cell type ' + cells[i] + '. Try linear tetrahedra or triangles.');
    }
    offset = offsets[i];
  }
  for (const [a,b,c] of faces.values()) indices.push(a,b,c);
  if (!indices.length || indices.some(i => i < 0 || i >= ids.length)) throw Error('Invalid surface mesh.');
  return indices;
}

export function preview(outputs) {
  const names = Object.keys(outputs).filter(name => /\.vtu$/i.test(name)
    && !/_(?:surf|points|wire|surf_contact)\.vtu$|opt_state_[1-9]\d*_/.test(name))
    .sort((a,b) => a.localeCompare(b, 'en', { numeric: true }));
  if (!names.length) throw Error('No VTU field. Set output.paraview.file_name to result.vtu for a preview.');
  let min = Infinity, max = -Infinity;
  const frames = names.map(name => {
    const raw = readVTU(outputs[name]);
    const { points, solution, components: dim, cells } = raw;
    const indices = exterior(raw);
    // Interleaved position, displacement and field. Compute global extrema on
    // the entire volume so scrubbing never silently renormalizes the colors.
    const values = new Float32Array(points.length / 3);
    for (let i = 0; i < values.length; i++) {
      const v = dim === 1 ? solution[i] : Math.hypot(solution[dim*i], solution[dim*i+1], dim === 3 ? solution[dim*i+2] : 0);
      if (!Number.isFinite(v)) throw Error('Non-finite solution.');
      min = Math.min(min, v);
      max = Math.max(max, v);
      values[i] = v;
    }
    const vertices = new Float32Array(7 * indices.length);
    let at = 0;
    for (const i of indices) {
      for (let j = 0; j < 3; j++) vertices[at++] = points[3*i+j];
      for (let j = 0; j < 3; j++) vertices[at++] = dim > 1 && j < dim ? solution[dim*i+j] : 0;
      vertices[at++] = values[i];
    }
    if (!vertices.every(Number.isFinite)) throw Error('Non-finite mesh data.');
    return { name, vertices, count: cells.length, scalar: dim === 1 };
  });
  return { min, max, frames };
}
