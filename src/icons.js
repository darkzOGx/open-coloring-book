// Original studio glyphs. All paths use the same 24-unit drawing grid.
const paths={
  butterfly:'<path d="M12 12C8 4 1 1 2 7q0 6 5 6c-6 4 1 12 5 2 4 10 11 2 5-2 5 0 5-6 5-6 1-6-6-3-10 5ZM12 16v-6q0-5 3-7m-3 7q0-5-3-7"/>',
  pause:'<circle cx="12" cy="12" r="9.5"/><path d="M10 9v6m4-6v6"/>',
  glow:'<path d="M8 15c-5-10 13-10 8 0s-8 0-8 0Zm0-1h8M9 9c-6-8-11 0-2 3m8-3c6-8 11 0 2 3M11 8 9 3m4 5 2-5"/>',
  waves:'<path d="M2 7q2.5 3 5 0t5 0 5 0 5 0M2 12q2.5 3 5 0t5 0 5 0 5 0M2 17q2.5 3 5 0t5 0 5 0 5 0"/>',
  rain:'<path d="M6 13C0 13 1 6 6 6c2-6 11-5 11 1 6-1 6 6 1 6H6Zm2 3-2 4m7-4-3 6m8-6-2 4"/>',
  texture:'<path d="M4 4h16v16H4zM4 12l8-8M4 18 18 4M8 20 20 8M14 20l6-6M4 6l2-2"/>',
  link:'<path d="m10 7 3-3a5 5 0 0 1 7 7l-3 3M7 10l-3 3a5 5 0 0 0 7 7l3-3M8.5 15.5l7-7"/>',
  light:'<circle cx="12" cy="12" r="4.6" fill="#ffc757"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>',
  visible:'<path d="M2 12Q12-3 22 12 12 27 2 12Z"/><circle cx="12" cy="12" r="3"/>',
  invisible:'<path d="M2 10q10 13 20 0M6 14l-2 3m8-1v4m6-6 2 3"/>',
  swap:'<path d="M3 8h17l-4-4m5 12H4l4 4"/>',
  recipe:'<path d="M5 4a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v17l-7-4-7 4z"/><path d="M9 9h6m-3-3v6"/>',
  detail:'<circle cx="10" cy="10" r="7.5"/><path d="m16 16 5 5M7 10h6m-3-3v6"/>',
  prism:'<path d="m2 9 5-6h10l5 6-10 12ZM2 9h20M7 3l5 18 5-18M9 9l3-6 3 6"/>',
  resetBrush:'<path d="M3 10a8 8 0 0 1 11-7M3 5v5h5M9 15l9-10c2-2 4 0 3 2L13 18M9 15c-5 0-3 5-7 5 4 2 10 2 11-2Z"/>',
  pair:'<rect x="2" y="4" width="20" height="16" rx="2"/><path d="M12 4v16M2 16l4-5 3 3 3-4m0 6 4-5 3 3 3-4"/><circle cx="8" cy="8" r="1" fill="currentColor"/><circle cx="18" cy="8" r="1"/>',
  layers:'<path d="m2 7 10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5"/><path d="m2 7 10-5 10 5-10 5z" fill="currentColor" opacity=".24"/>',
  library:'<path d="M3 4q5-2 9 1 4-3 9-1v16q-5-2-9 1-4-3-9-1ZM12 5v16"/>',
  undo:'<path d="M8 5 3 10l5 5M3 10h11c6 0 8 5 6 9"/>',
  redo:'<path d="m16 5 5 5-5 5m5-5H10c-6 0-8 5-6 9"/>',
  menu:'<g fill="currentColor" stroke="none"><circle cx="4.5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19.5" cy="12" r="2"/></g>',
  heart:'<path d="M12 21C6 17 2 13 2 8a5.3 5.3 0 0 1 10-2A5.3 5.3 0 0 1 22 8c0 5-4 9-10 13Z"/>',
  lock:'<rect x="5" y="10" width="14" height="11" rx="3"/><path d="M8 10V7a4 4 0 1 1 8 0v3m-4 5v2"/>',
  unlock:'<rect x="4" y="10" width="14" height="11" rx="3"/><path d="M8 10V7a5 5 0 0 1 10 0m-7 8v2"/>',
  pin:'<path d="m13 3 8 8-2 2-1.5-1.5L13 16v3L5 11h3l4.5-4.5L11 5Zm-4 12-6 6"/>',
  play:'<circle cx="12" cy="12" r="9.5"/><path d="M10 8v8l6-4Z" fill="currentColor"/>',
  feather:'<path d="M3 21 15 9m-9 9 1-7 6-7a5 5 0 0 1 7 7l-2 2h-4l2 2-3 2Z"/>',
  shapes:'<circle cx="8.5" cy="14.5" r="6.5"/><path d="M4 10V4h6m8 10v5H13M17 1l1.5 4.5L23 7l-4.5 1.5L17 13l-1.5-4.5L11 7l4.5-1.5Z"/>',
  free:'<path d="M2.5 16C6 9 12 1 13 5S6 21 9 20s7-11 8-9c1 1 0 4 2 4l3-2"/>',
  line:'<path d="M4 20 20 4"/>',
  ellipse:'<ellipse cx="12" cy="12" rx="10" ry="7.5"/>',
  rect:'<rect x="2.5" y="4.5" width="19" height="15" rx=".6"/>',
  star:'<path d="m12 2 3 6.6 7.2.9-5.4 5 .9 7.1-5.7-3.4-5.7 3.4.9-7.1-5.4-5L9 8.6Z"/>',
  share:'<path d="M12 15V2m-5 5 5-5 5 5M8 10H5a2 2 0 0 0-2 2v8q0 2 2 2h14q2 0 2-2v-8q0-2-2-2h-3"/>',
  save:'<path d="M12 2v13m-5-5 5 5 5-5M4 15v4q0 2 2 2h12q2 0 2-2v-4"/>',
  copy:'<rect x="7" y="7" width="14" height="14" rx="3"/><path d="M3 16V6q0-3 3-3h10m-2 8v6m-3-3h6"/>',
  plus:'<path d="M12 5v14M5 12h14"/>', minus:'<path d="M5 12h14"/>',
  full:'<path d="M3 8V3h5m8 0h5v5m0 8v5h-5m-8 0H3v-5"/>',
  mini:'<path d="M8 3v5H3m18 0h-5V3M3 16h5v5m8 0v-5h5"/>',
  check:'<path d="m4 12 5 5 11-11"/>',close:'<path d="M6 6l12 12m0-12L6 18"/>',
  palette:'<path d="M13 21a9.5 9.5 0 1 1 8.5-10q.5 4-4.5 4h-2q-2.5 0-1.3 2.3Q16 21 13 21Z"/><path d="M7.1 12H7m2-4h.1M13 6.8h.1m3.7 2.6h.1" stroke-width="3"/>',
  pan:'<path d="M6 13V6a1.75 1.75 0 0 1 3.5 0v6-8a1.8 1.8 0 0 1 3.6 0v8-7a1.75 1.75 0 0 1 3.5 0v8-5a1.75 1.75 0 0 1 3.5 0v8c0 8-10 8-13 4l-5-7c-1.4-2 1-4 3-2l2 2"/>',
  down:'<path d="m6 9 6 6 6-6"/>',
  art:'<rect x="3" y="3" width="18" height="18" rx="4"/><path d="m3 17 5-6 6 6 3-3 4 4"/><circle cx="15.5" cy="8" r="2"/>',
  file:'<path d="M5 4q0-2 2-2h7l5 5v13q0 2-2 2H7q-2 0-2-2Zm8-2v6h6m-7 3v7m-3-3 3 3 3-3"/>',
  import:'<path d="M2 18V6q0-2 2-2h5l3 3h8q2 0 2 2v9q0 2-2 2H4q-2 0-2-2Zm10-1v-7m-3 3 3-3 3 3"/>',
  trash:'<path d="M3 6h18M9 6V3h6v3M5.5 6l1 14q.2 1 2 1h7q1.8 0 2-1l1-14M10 10v7m4-7v7"/>',
  more:'<path d="m9 5 7 7-7 7"/>',
  help:'<circle cx="12" cy="12" r="9.5"/><path d="M9 9a3 3 0 1 1 4 3l-1 1v1m0 3h.01"/>',
  browse:'<rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/>',
  search:'<circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/>',
  pencil:'<path d="m4 15-1 6 6-1L21 8l-5-5Zm9-9 5 5M4 15l5 5"/>',
  cloud:'<path d="M6 18a4.5 4.5 0 0 1-1-9 7 7 0 0 1 13.5 1 4 4 0 0 1-.5 8H6Z"/><path d="m9 12 2 2 4-4"/>'
}
export function icon(name){
  return '<svg aria-hidden="true" class="symbol" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" fill="none">'+paths[name]+'</svg>'
}
const tools={
  marker:['Marker','<path fill="var(--pigment)" d="M16 14V8l2-6h4l2 6v6Z"/><path fill="#404544" d="m14 19 1-9h10l1 9"/><path fill="#fffaf0" d="M13 16h14v23q-7 3-14 0Z"/><path fill="var(--pigment)" d="M13 20h14v12H13Zm0 17h14v3H13Z"/><path fill="#ffffff70" stroke="none" d="M16 18h2v21h-2z"/>'],
  pencil:['Colored pencil','<path d="M14 15 20 1l6 14v24H14Z" fill="#f5d3a5"/><path d="M17 8 20 1l3 7Z" fill="var(--pigment)"/><path fill="var(--pigment)" d="M14 14q2-3 4 0 2-3 4 0 2-3 4 0v25H14Z"/><path d="M18 14v25h-4V14Z" fill="#ffffff45" stroke="none"/><path d="M22 14v25h4V14Z" fill="#24162636" stroke="none"/>'],
  wash:['Watercolor','<path d="M21 1c-1 5-8 7-7 13a6 6 0 0 0 12-1q0-5-5-12Z" fill="var(--pigment)"/><path fill="#d8a268" d="M16 18h8l-1 22h-6Z"/><path fill="#efc269" d="M14.5 16q5.5 2 11 0L24 26h-8Z"/><path d="M16 23h8m-7-4h7"/><path d="M17 13q0-3 2-4" stroke="#ffffff99"/>'],
  blend:['Blend','<g transform="rotate(-42 20 20)"><path fill="#e78a87" stroke="none" d="M3 31Q11 18 30 25L18 35Q-3 41 3 31Z"/><path fill="#5aa7b3" opacity=".8" stroke="none" d="M9 33Q16 39 30 31L18 28Z"/></g><path fill="#fff6e0" d="M14 5Q20 0 26 5V26L20 39 14 26Z"/><path fill="#acb6cd" d="M14 26Q20 30 26 26L20 39Z"/><path stroke="#987c64" d="m14 11 12-4m-12 9 12-4m-12 9 12-4m-12 9 12-4"/><path fill="#6a534627" stroke="none" d="M21 3Q25 3 26 5V26L20 39Q24 17 21 3Z"/>'],
  fill:['Fill','<g transform="rotate(-42 20 20)"><path d="m3 21 15-15 17 16-15 15q-2 1-4-1L3 24Z" fill="#dae5df"/><path d="M3 21h31l-14 15q-2 2-4 0L3 24Z" fill="var(--pigment)"/><path d="M17 17 5 4" stroke-width="3"/><path fill="var(--pigment)" d="M34 24c-2 4-5 7-4 10a4.4 4.4 0 0 0 8-1q0-3-4-9Z"/></g>'],
  gradient:['Gradient','<g transform="rotate(-42 20 20)"><defs><linearGradient id="twoColors" x1="0" y1="1" x2="1" y2="0"><stop stop-color="var(--pigment)"/><stop offset="1" stop-color="var(--gradientEnd)"/></linearGradient></defs><rect x="3" y="3" width="34" height="34" rx="8" fill="url(#twoColors)"/><path d="M11 29 29 11" stroke="white" stroke-width="3"/><circle cx="11" cy="29" r="4" fill="white"/><circle cx="29" cy="11" r="4" fill="white"/></g>'],
  magic:['Magic Selector','<rect x="16" y="10" width="8" height="31" rx="3" fill="#317569"/><path d="M16 18h8v6h-8Z" fill="#ffcf73"/><path d="m20 0 3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1Z" fill="#ffe080"/><path d="M6 12v8m-4-4h8m23 0v10m-5-5h10" stroke="#af6427" stroke-width="2.2"/>'],
  eraser:['Eraser','<rect width="18" height="35" x="11" y="3" rx="4" fill="#f5a099"/><path fill="#faebd0" d="M11 16h18v14H11Z"/><path d="M11 26h18v4H11Z" fill="#427d76"/><path d="M14 7v5" stroke="#fff9"/>'],
  dropper:['Eyedropper','<path d="M15 14h10v17l-4 5-1 3-3-4-2-4Z" fill="#f5fcff"/><path d="M15 24h10v7l-4 5-1 3-3-4-2-4Z" fill="var(--pigment)"/><path d="M14 14V7a6 6 0 0 1 12 0v7Z" fill="#46605f"/><rect x="11" y="12" width="18" height="5" rx="2.5" fill="#afc8c5"/>']
}
export const toolNames=Object.fromEntries(Object.entries(tools).map(([id,[label]])=>[id,label]))
export function toolButtons(){
  return Object.entries(tools).map(([id,[label,art]])=>'<button type="button" data-tool="'+id+'" aria-label="'+label+'" title="'+label+'"><svg aria-hidden="true" viewBox="-1 -1 42 42" fill="none" stroke="#373b38" stroke-width="1.35" stroke-linejoin="round" stroke-linecap="round"><g transform="rotate(42 20 20)">'+art+'</g></svg></button>').join('')
}
