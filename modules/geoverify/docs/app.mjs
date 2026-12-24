import { analyze } from './engine.mjs';
import {readKml,readKmz,writeKml,writeKmz,validPolygons} from './interop.mjs';
import {digest,dateDeclared} from './evidence.mjs';

const strings = {
  es: {
    territories:'TERRITORIOS',country:'País (declarado)',territory:'Región / municipio / distrito / cantón (declarado)',digest:'SHA-256 del archivo original (local)',digestNote:'La huella comprueba identidad de bytes, no autenticidad ni ubicación. Referencias privadas excluidas de exportaciones.',methodLink:'Metodología y referencias',title: 'Verificación GeoJSON', lead: 'Inspecciona geometrías en 2D, localiza errores y exporta el diagnóstico.',
    demo: 'Cargar demo', import: 'Abrir GeoJSON / KML / KMZ', kml:'Exportar KML', kmz:'Exportar KMZ', confirmGeo:'La descarga contiene coordenadas. Solo se exportan polígonos válidos; se excluyen puntos, errores y propiedades. ¿Continuar?', noPolygons:'No hay polígonos válidos para exportar.', total: 'Geometrías', valid: 'Válidas', invalid: 'Inválidas',
    issues: 'Incidencias', summary: 'Resumen', view: 'Visor 2D', canvas: 'Visor GeoJSON interactivo',
    zoomIn: 'Acercar', zoomOut: 'Alejar', reset: 'Ajustar', emptyMap: 'Sin geometrías para dibujar.',
    mapHelp: 'Arrastra o usa las flechas para mover el mapa.', diagnostics: 'Diagnóstico',
    filterLabel: 'Tipo de incidencia', all: 'Todas', noIssues: 'Sin incidencias en esta vista.',
    csv: 'Exportar CSV', json: 'Exportar JSON', provenance: 'Procedencia', source: 'Fuente',
    date: 'Fecha de la fuente', reviewDate: 'Fecha de revisión', unknown: 'Sin declarar', method: 'Método', methodValue: 'Validación geométrica local',
    confidence: 'Confianza', privacy: 'Los archivos se procesan en el navegador. El diagnóstico excluye coordenadas; KML/KMZ contiene coordenadas con confirmación.',
    demoSource: 'Demo sintética · DeltaX', inputSource: 'Archivo local · procedencia sin verificar',
    badFile: 'No se pudo leer el archivo. Abre un documento GeoJSON, KML o KMZ compatible.',
    bigFile: 'El archivo supera el límite de 5 MB.', feature: 'Geometría', document: 'Documento',
  },
  en: {
    territories:'TERRITORIES',country:'Declared country',territory:'Declared region / municipality / district / canton',digest:'Original file SHA-256 (local)',digestNote:'The digest identifies bytes, not authenticity or location. Private references excluded from exports.',methodLink:'Methodology and references',title: 'GeoJSON verification', lead: 'Inspect geometries in 2D, locate errors and export diagnostics.',
    demo: 'Load demo', import: 'Open GeoJSON / KML / KMZ', kml:'Export KML', kmz:'Export KMZ', confirmGeo:'Download contains coordinates. Only valid polygons are exported; points, invalid geometries and properties are excluded. Continue?', noPolygons:'No valid polygons to export.', total: 'Geometries', valid: 'Valid', invalid: 'Invalid',
    issues: 'Issues', summary: 'Summary', view: '2D viewer', canvas: 'Interactive GeoJSON viewer',
    zoomIn: 'Zoom in', zoomOut: 'Zoom out', reset: 'Fit view', emptyMap: 'No geometries to draw.',
    mapHelp: 'Drag or use the arrow keys to move the map.', diagnostics: 'Diagnostics',
    filterLabel: 'Issue type', all: 'All', noIssues: 'No issues in this view.',
    csv: 'Export CSV', json: 'Export JSON', provenance: 'Provenance', source: 'Source',
    date: 'Source date', reviewDate: 'Review date', unknown: 'Unspecified', method: 'Method', methodValue: 'Local geometry validation',
    confidence: 'Confidence', privacy: 'Files are processed in your browser. Diagnostics omit coordinates; KML/KMZ includes coordinates with confirmation.',
    demoSource: 'Synthetic demo · DeltaX', inputSource: 'Local file · unverified provenance',
    badFile: 'Could not read the file. Open a supported GeoJSON, KML or KMZ document.',
    bigFile: 'The file exceeds the 5 MB limit.', feature: 'Geometry', document: 'Document',
  },
};

const issues = {
  invalid_document: ['Documento GeoJSON inválido', 'Invalid GeoJSON document'],
  empty_collection: ['Colección vacía', 'Empty collection'],
  unsupported_type: ['Tipo de geometría fuera de alcance', 'Unsupported geometry type'],
  invalid_position: ['Posición inválida', 'Invalid position'],
  invalid_polygon: ['Polígono inválido', 'Invalid polygon'],
  invalid_ring: ['Anillo inválido', 'Invalid ring'],
  mixed_dimensions: ['Dimensiones mezcladas', 'Mixed dimensions'],
  unclosed_ring: ['Anillo abierto', 'Unclosed ring'],
  too_few_vertices: ['Vértices insuficientes', 'Too few vertices'],
  repeated_vertex: ['Vértice repetido', 'Repeated vertex'],
  zero_area: ['Área nula', 'Zero area'],
  self_intersection: ['Autointersección', 'Self-intersection'],
  antimeridian: ['Cruce del antimeridiano', 'Antimeridian crossing'],
  hole_outside: ['Hueco fuera del exterior', 'Hole outside shell'],
  ring_intersection: ['Intersección de anillos', 'Intersecting rings'],
  nested_holes: ['Huecos anidados', 'Nested holes'],
  polygon_overlap: ['Polígonos superpuestos', 'Overlapping polygons'],
  limit_exceeded: ['Límite de tamaño superado', 'Size limit exceeded'],
};

const demo = {
  type: 'FeatureCollection',
  features: [
    { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [
      [[0.010, 0.016], [0.034, 0.011], [0.049, 0.023], [0.047, 0.047], [0.021, 0.053], [0.010, 0.032], [0.010, 0.016]],
      [[0.022, 0.027], [0.022, 0.035], [0.033, 0.037], [0.036, 0.029], [0.022, 0.027]],
    ] } },
    { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [
      [[0.056, 0.015], [0.079, 0.040], [0.054, 0.045], [0.083, 0.022], [0.056, 0.015]],
    ] } },
    { type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: [0.034, 0.044] } },
  ],
};

const byId = id => document.getElementById(id);
const map = byId('map');
const ctx = map.getContext('2d');
const view = { zoom: 1, x: 0, y: 0 };
let lang = 'es';
let result;
let currentInput;
let source;
let reviewedAt;
let focused = null;
let errorKey;
let loadVersion = 0;
let pointer;
const t = key => strings[lang][key];
const issueLabel = code => issues[code]?.[lang === 'es' ? 0 : 1] ?? code;

function showMessage(key) {
  errorKey = key;
  byId('message').hidden = !key;
  byId('message').textContent = key ? t(key) : '';
}

function display(input, origin, hash=null) {
  byId('digest').textContent=hash??'—';byId('declared-date').value='';byId('country').value='';byId('territory').value='';
  currentInput=input;
  result = analyze(input);
  source = origin;
  reviewedAt = new Date();
  focused = null;
  byId('filter').value = '';
  showMessage(null);
  resetView();
  render();
}

function render() {
  document.documentElement.lang = lang;
  const language = byId('language');
  language.textContent = lang === 'es' ? 'English' : 'Español';
  language.lang = lang === 'es' ? 'en' : 'es';
  document.querySelectorAll('[data-t]').forEach(element => { element.textContent = t(element.dataset.t); });
  document.querySelectorAll('[data-aria]').forEach(element => { element.setAttribute('aria-label', t(element.dataset.aria)); });
  byId('source').textContent = t(source === 'demo' ? 'demoSource' : 'inputSource');
  const reviewDate = byId('review-date');
  reviewDate.dateTime = reviewedAt.toISOString();
  reviewDate.textContent = new Intl.DateTimeFormat(lang, { dateStyle: 'medium' }).format(reviewedAt);
  for (const [key, value] of Object.entries(result.summary)) byId(key).textContent = value;
  const filter = byId('filter');
  const previous = filter.value;
  filter.replaceChildren(new Option(t('all'), ''));
  for (const code of new Set(result.issues.map(issue => issue.code))) {
    filter.add(new Option(issueLabel(code), code));
  }
  if ([...filter.options].some(option => option.value === previous)) filter.value = previous;
  showMessage(errorKey);
  renderIssues();
}

function renderIssues() {
  const code = byId('filter').value;
  const filtered = result.issues.filter(issue => !code || issue.code === code);
  const list = byId('issue-list');
  list.replaceChildren();
  for (const issue of filtered) {
    const row = document.createElement('li');
    const feature = result.features.find(item => item.id === issue.id);
    const label = document.createElement(feature?.coordinates ? 'button' : 'strong');
    label.textContent = `${issue.id == null ? t('document') : `${t('feature')} ${issue.id}`} · ${issueLabel(issue.code)}`;
    if (label.tagName === 'BUTTON') {
      label.type = 'button';
      label.addEventListener('click', () => {
        focused = focused === issue.id ? null : issue.id;
        for (const button of list.querySelectorAll('button')) {
          button.setAttribute('aria-pressed', String(Number(button.dataset.id) === focused));
        }
        draw();
      });
      label.dataset.id = issue.id;
      label.setAttribute('aria-pressed', String(issue.id === focused));
    }
    const path = document.createElement('code');
    path.textContent = issue.path;
    row.append(label, path);
    list.append(row);
  }
  byId('empty-issues').hidden = filtered.length > 0;
}

function points(feature) {
  if (feature.coordinates == null) return [];
  if (feature.type === 'Point') return [feature.coordinates];
  if (feature.type === 'Polygon') return feature.coordinates.flat();
  if (feature.type === 'MultiPolygon') return feature.coordinates.flat(2);
  return [];
}

function draw() {
  const { width, height } = map.getBoundingClientRect();
  if (!width || !height) return;
  const dpr = window.devicePixelRatio || 1;
  map.width = Math.round(width * dpr);
  map.height = Math.round(height * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.strokeStyle = '#252e2e';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = 0; x < width; x += 32) { ctx.moveTo(x, 0); ctx.lineTo(x, height); }
  for (let y = 0; y < height; y += 32) { ctx.moveTo(0, y); ctx.lineTo(width, y); }
  ctx.stroke();

  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const feature of result?.features ?? []) {
    for (const [x, y] of points(feature)) {
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
    }
  }
  byId('empty-map').hidden = Number.isFinite(minX);
  if (!Number.isFinite(minX)) return;
  const scale = Math.min(width * .78 / Math.max(maxX - minX, 1e-9), height * .76 / Math.max(maxY - minY, 1e-9)) * view.zoom;
  const project = ([x, y]) => [
    (x - (minX + maxX) / 2) * scale + width / 2 + view.x,
    ((minY + maxY) / 2 - y) * scale + height / 2 + view.y,
  ];

  for (const feature of result.features) {
    if (feature.coordinates == null) continue;
    const selected = focused === feature.id;
    ctx.globalAlpha = focused === null || selected ? 1 : .3;
    ctx.strokeStyle = feature.valid ? '#f8d629' : '#ff716e';
    ctx.fillStyle = feature.valid ? '#f8d62935' : '#ff716e35';
    ctx.lineWidth = selected ? 4 : 2;
    ctx.setLineDash(feature.valid ? [] : [6, 4]);
    if (feature.type === 'Point') {
      const [x, y] = project(feature.coordinates);
      ctx.beginPath();
      ctx.arc(x, y, 5, 0, 2 * Math.PI);
      ctx.fillStyle = ctx.strokeStyle;
      ctx.fill();
      continue;
    }
    const polygons = feature.type === 'Polygon' ? [feature.coordinates] : feature.coordinates;
    for (const polygon of polygons) {
      ctx.beginPath();
      for (const ring of polygon) {
        ring.forEach((position, i) => {
          const [x, y] = project(position);
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        });
      }
      ctx.fill('evenodd');
      ctx.stroke();
    }
  }
}

function resetView() {
  Object.assign(view, { zoom: 1, x: 0, y: 0 });
  draw();
}

function zoom(factor) {
  view.zoom = Math.max(.2, Math.min(30, view.zoom * factor));
  draw();
}

function exportReport(format) {
  const report = {
    source: source === 'demo' ? 'synthetic_demo' : 'unverified_local_file',
    sourceDate: dateDeclared(byId('declared-date').value), reviewedAt: reviewedAt.toISOString(), method: 'local_geometry_validation', confidence: null,
    summary: result.summary,
    issues: result.issues.map(({ id, code, path }) => ({ id, code, path })),
  };
  const quote = value => `"${String(value ?? '').replaceAll('"', '""')}"`;
  const { total, valid, invalid, issues: issueCount } = report.summary;
  const metadata = [report.source, report.sourceDate, report.reviewedAt, report.method, report.confidence, total, valid, invalid, issueCount];
  const header = [
    'source', 'source_date', 'reviewed_at', 'method', 'confidence', 'total', 'valid', 'invalid', 'issue_count',
    'feature', 'code', 'path',
  ];
  const rows = report.issues.map(({ id, code, path }) => [...metadata, id, code, path]);
  if (!rows.length) rows.push([...metadata, '', '', '']);
  const content = format === 'json' ? JSON.stringify(report, null, 2)
    : [header, ...rows].map(row => row.map(quote).join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob([content], {
    type: format === 'json' ? 'application/json' : 'text/csv;charset=utf-8',
  }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `geoverify-diagnostics.${format}`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

byId('language').addEventListener('click', () => { lang = lang === 'es' ? 'en' : 'es'; render(); });
byId('demo').addEventListener('click', () => { loadVersion += 1; display(demo, 'demo'); });
byId('import').addEventListener('click', () => byId('file').click());
byId('file').addEventListener('change', async ({ target }) => {
  const [file] = target.files;
  target.value = '';
  if (!file) return;
  const version = ++loadVersion;
  try {
    const bytes=await file.arrayBuffer();const name=file.name.toLowerCase();const raw=name.endsWith('.kmz')?await readKmz(bytes):new TextDecoder('utf-8',{fatal:true}).decode(bytes).replace(/^\uFEFF/, '');const input=name.endsWith('.kml')||name.endsWith('.kmz')?readKml(raw):JSON.parse(raw);let hash=null;try{hash=await digest(bytes)}catch{}if(version===loadVersion)display(input,'local',hash);
  } catch {
    if (version === loadVersion) showMessage('badFile');
  }
});
byId('filter').addEventListener('change', renderIssues);
byId('download-csv').addEventListener('click', () => exportReport('csv'));
byId('download-json').addEventListener('click', () => exportReport('json'));
function exportGeometry(format){if(!validPolygons(currentInput).length){showMessage('noPolygons');return}if(!window.confirm(t('confirmGeo')))return;const kml=writeKml(currentInput);const data=format==='kmz'?writeKmz(kml):kml;const url=URL.createObjectURL(new Blob([data],{type:format==='kmz'?'application/vnd.google-earth.kmz':'application/vnd.google-earth.kml+xml'}));const link=document.createElement('a');link.href=url;link.download='geoverify-polygons.'+format;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
byId('download-kml').addEventListener('click',()=>exportGeometry('kml'));
byId('download-kmz').addEventListener('click',()=>exportGeometry('kmz'));
byId('zoom-in').addEventListener('click', () => zoom(1.25));
byId('zoom-out').addEventListener('click', () => zoom(.8));
byId('reset').addEventListener('click', resetView);
map.addEventListener('wheel', event => {
  if (document.activeElement !== map) return;
  event.preventDefault();
  zoom(event.deltaY < 0 ? 1.18 : 1 / 1.18);
}, { passive: false });
map.addEventListener('keydown', event => {
  const movement = { ArrowUp: [0, -24], ArrowDown: [0, 24], ArrowLeft: [-24, 0], ArrowRight: [24, 0] };
  if (!Object.hasOwn(movement, event.key)) return;
  event.preventDefault();
  view.x += movement[event.key][0];
  view.y += movement[event.key][1];
  draw();
});
map.addEventListener('pointerdown', event => {
  if (!event.isPrimary || event.button !== 0) return;
  map.setPointerCapture(event.pointerId);
  pointer = { id: event.pointerId, x: event.clientX, y: event.clientY };
});
map.addEventListener('pointermove', event => {
  if (pointer?.id !== event.pointerId) return;
  view.x += event.clientX - pointer.x;
  view.y += event.clientY - pointer.y;
  pointer.x = event.clientX;
  pointer.y = event.clientY;
  draw();
});
map.addEventListener('lostpointercapture', event => { if (pointer?.id === event.pointerId) pointer = null; });
new ResizeObserver(draw).observe(map);
display(demo, 'demo');
