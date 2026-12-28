const paths = {
  upload:'M4 16v4h16v-4M12 16V4m-5 5 5-5 5 5',
  download:'M4 16v4h16v-4M12 3v12m-5-5 5 5 5-5',
  plus:'M4 12h16M12 4v16', minus:'M4 12h16',
  focus:'M3 9V4h5m8 0h5v5M3 15v5h5m8 0h5v-5M8 12a4 4 0 1 0 8 0 4 4 0 1 0-8 0',
  expand:'M4 9V4h5m6 0h5v5M4 15v5h5m6 0h5v-5',
  play:'M6 4v16l13-8Z',pause:'M6 4h3v16H6zM15 4h3v16h-3z',
  reset:'M4 4v6h6M4 10a8.6 8.6 0 1 1 1 7',
  code:'M7 6 1.5 12 7 18m10-12 5.5 6-5.5 6M14 4 10 20',
  mesh:'M3 6 12 2l9 5v10l-9 5-9-5zm0 0 9 5 9-4m-9 4v11L3 6m9 16 9-15M12 2v9',
  terminal:'M3 6l6 6-6 6m9 0h9', up:'M6 15l6-6 6 6', x:'M5 5l14 14m0-14L5 19'
};
export function icon(name) {
  return `<svg class="icon" viewBox="0 0 24 24" fill="${['play','pause'].includes(name)?'currentColor':'none'}" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[name]}"/></svg>`;
}

// Small schematic illustrations, independent of the computed fields.
export function thumbnail(id) {
  const shape = {
    cantilever:'M2 5Q19 3 35 18L32 29Q15 14 2 15Z M2 5 9 2Q25 2 41 13L35 18M41 13 38 24 32 29M2 5 10 16 11 6 18 19 21 9 25 23 29 13 32 29 M10 16 8 3M18 19 18 4M25 23 27 6',
    twist:'M2 6 9 3Q19 6 25 21L34 30 41 26 38 15Q30 18 20 9T2 6L5 17Q12 13 21 20T34 30 M2 6Q14 5 22 17T41 26M5 17 10 6 13 15 18 10 20 19 25 14 27 25 32 16 34 30 38 15',
    stretch:'M6 8 18 3 37 10 25 15zM6 8v14l19 8 12-6V10M25 15v15L6 8M25 30 37 10M6 15l19 8 12-6M16 12v14M18 3 25 15M2 19V9m39 14V13',
    plate:'M4 5H39V28H4Z M15 16.5a6.5 6.5 0 1 0 13 0 6.5 6.5 0 1 0-13 0M4 5 15 16.5 4 28 17 21 21.5 28 26 21 39 28 28 16.5 39 5 26 12 21.5 5 17 12Z M4 16.5h11m13 0h11M21.5 5v5m0 13v5',
    laplace:'M8 9 21 2 35 9 22 16ZM8 9v15l14 7 13-7V9M22 16v15M8 14l14 7 13-7M8 19l14 7 13-7M13 27V12l13-7M17 29V14l13-7M26 29V14L13 6M31 26V11L17 4',
    impact:'M11 5 21 1 32 5 22 9Z M11 5v8l11 4 10-4V5m-10 4v8L11 5M11 21 21 17 32 21 22 25Z M11 21v8l11 4 10-4v-8m-10 4v8L11 21M6 9v9l-3-4m3 4 3-4',
    fit:'M2 7 9 4Q27 3 36 11L30 15Q17 7 2 7v11Q16 18 30 26L36 22V11M30 15v11L20 10 19 21 11 8 10 19 2 7M7 5l24 7M33 2h7v7M40 2l-8 7'
  };
  return `<svg viewBox="0 0 44 34" stroke="currentColor" stroke-width="1.05" stroke-linejoin="round" stroke-linecap="round" fill="currentColor" fill-opacity=".08" aria-hidden="true"><path d="${shape[id]}"/></svg>`;
}
