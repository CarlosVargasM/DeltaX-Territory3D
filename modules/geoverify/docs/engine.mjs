// Geographic positions from RFC 7946, with local planar topology checks.
const position = value => Array.isArray(value) && [2, 3].includes(value.length)
  && value.every(Number.isFinite) && Math.abs(value[0]) <= 180 && Math.abs(value[1]) <= 90;
const object = value => value && typeof value === 'object' && !Array.isArray(value);

function cross(a, b, c) {
  return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
}

function onSegment(a, b, p) {
  return p[0] >= Math.min(a[0], b[0]) && p[0] <= Math.max(a[0], b[0])
    && p[1] >= Math.min(a[1], b[1]) && p[1] <= Math.max(a[1], b[1]);
}

function intersects(a, b, c, d) {
  const u = Math.sign(cross(a, b, c));
  const v = Math.sign(cross(a, b, d));
  const w = Math.sign(cross(c, d, a));
  const x = Math.sign(cross(c, d, b));
  return (u * v < 0 && w * x < 0)
    || (u === 0 && onSegment(a, b, c)) || (v === 0 && onSegment(a, b, d))
    || (w === 0 && onSegment(c, d, a)) || (x === 0 && onSegment(c, d, b));
}

function segments(ring, group) {
  return ring.slice(0,-1).map((a,i)=>{
    const b=ring[i+1];
    return {a,b,i,group,minX:Math.min(a[0],b[0]),maxX:Math.max(a[0],b[0]),minY:Math.min(a[1],b[1]),maxY:Math.max(a[1],b[1])};
  });
}
function sweep(edges, skip) {
  edges.sort((a,b)=>a.minX-b.minX);
  let active=[];
  for(const e of edges){
    active=active.filter(p=>p.maxX>=e.minX);
    for(const p of active){
      if(skip(p,e)||p.maxY<e.minY||e.maxY<p.minY)continue;
      if(intersects(p.a,p.b,e.a,e.b))return true;
    }
    active.push(e);
  }
  return false;
}
function selfIntersects(ring) {
  const n=ring.length-1;
  for(let i=0;i<n;i++){
    const prev=ring[(i+n-1)%n],next=ring[i+1];
    if(cross(prev,ring[i],next)===0&&(onSegment(prev,ring[i],next)||onSegment(ring[i],next,prev)))return true;
  }
  return sweep(segments(ring,0),(a,b)=>Math.abs(a.i-b.i)===1||Math.abs(a.i-b.i)===n-1);
}
function ringsIntersect(a,b){
  return sweep([...segments(a,0),...segments(b,1)],(p,q)=>p.group===q.group);
}

function inside([x, y], ring) {
  let result = false;
  for (let i = 0; i < ring.length - 1; i++) {
    const [ax, ay] = ring[i];
    const [bx, by] = ring[i + 1];
    if ((ay > y) !== (by > y) && x < ax + (bx - ax) * (y - ay) / (by - ay)) {
      result = !result;
    }
  }
  return result;
}

function insidePolygon(point, [outer, ...holes]) {
  return inside(point, outer) && !holes.some(hole => inside(point, hole));
}

function checkRing(ring, path, report) {
  if (ring.length < 4) report('invalid_ring', path);
  const closed = ring.length > 0 && ring[0].length === ring.at(-1).length
    && ring[0].every((value, index) => value === ring.at(-1)[index]);
  if (!closed) report('unclosed_ring', path);
  const vertices = closed ? ring.slice(0, -1) : ring;
  const distinct = new Set(vertices.map(vertex => vertex.slice(0, 2).join(','))).size;
  if (distinct < 3) report('too_few_vertices', path);
  if (distinct !== vertices.length) report('repeated_vertex', path);
  if (ring.some(([x], i) => i && Math.abs(x - ring[i - 1][0]) > 180)) {
    report('antimeridian', path);
    return;
  }
  if (!closed || distinct < 3 || distinct !== vertices.length) return;
  let area = 0;
  for (let i = 1; i < vertices.length - 1; i++) area += cross(ring[0], ring[i], ring[i + 1]);
  if (area === 0) report('zero_area', path);
  if (selfIntersects(ring)) report('self_intersection', path);
}

function checkHoles([outer, ...holes], path, report) {
  for (let i = 0; i < holes.length; i++) {
    const hole = holes[i];
    const holePath = path + '/' + (i + 1);
    if (ringsIntersect(outer, hole)) report('ring_intersection', holePath);
    else if (!inside(hole[0], outer)) report('hole_outside', holePath);
    for (const peer of holes.slice(0, i)) {
      if (ringsIntersect(peer, hole)) report('ring_intersection', holePath);
      else if (inside(hole[0], peer) || inside(peer[0], hole)) report('nested_holes', holePath);
    }
  }
}

function checkPolygons(polygons, path, multi, report) {
  let dimension;
  let malformed = false;
  for (const [p, polygon] of polygons.entries()) {
    const polygonPath = multi ? path + '/' + p : path;
    if (!Array.isArray(polygon) || !polygon.length) {
      report('invalid_polygon', polygonPath);
      malformed = true;
      continue;
    }
    for (const [r, ring] of polygon.entries()) {
      const ringPath = polygonPath + '/' + r;
      if (!Array.isArray(ring)) {
        report('invalid_ring', ringPath);
        malformed = true;
        continue;
      }
      let renderableRing = true;
      for (const [v, point] of ring.entries()) {
        const vertexPath = ringPath + '/' + v;
        if (!position(point)) {
          report('invalid_position', vertexPath);
          renderableRing = false;
          continue;
        }
        dimension ??= point.length;
        if (point.length !== dimension) report('mixed_dimensions', vertexPath);
      }
      if (renderableRing) checkRing(ring, ringPath, report);
      else malformed = true;
    }
  }
  return !malformed;
}

function checkRelationships(polygons, path, multi, report) {
  for (const [i, polygon] of polygons.entries()) {
    const polygonPath = multi ? path + '/' + i : path;
    checkHoles(polygon, polygonPath, report);
    for (const peer of polygons.slice(0, i)) {
      if (polygon.some(a => peer.some(b => ringsIntersect(a, b)))
          || insidePolygon(polygon[0][0], peer) || insidePolygon(peer[0][0], polygon)) {
        report('polygon_overlap', polygonPath);
      }
    }
  }
}

export function analyze(input) {
  const features = [];
  const issues = [];
  function inspect(entry, path) {
    const id = features.length + 1;
    const start = issues.length;
    const report = (code, location) => issues.push({id, code, path: location});
    const feature = object(entry) && entry.type === 'Feature';
    const geometry = feature ? entry.geometry : entry;
    const geometryPath = path + (feature ? '/geometry' : '');
    const coordinatesPath = geometryPath + '/coordinates';
    const type = object(geometry) && typeof geometry.type === 'string' ? geometry.type : null;
    const raw = geometry?.coordinates;
    let coordinates = null;
    if (type === 'Point') {
      if (position(raw)) coordinates = raw;
      else report('invalid_position', coordinatesPath);
    } else if (type === 'Polygon' || type === 'MultiPolygon') {
      const multi = type === 'MultiPolygon';
      const polygons = multi ? raw : [raw];
      if (!Array.isArray(polygons) || !polygons.length) report('invalid_polygon', coordinatesPath);
      else if (checkPolygons(polygons, coordinatesPath, multi, report)) {
        coordinates = raw;
        if (start === issues.length) checkRelationships(polygons, coordinatesPath, multi, report);
      }
    } else {
      report('unsupported_type', geometryPath + '/type');
    }
    features.push({id, type, coordinates, valid: start === issues.length});
  }

  if (!object(input)) issues.push({id: null, code: 'invalid_document', path: ''});
  else if (input.type === 'FeatureCollection') {
    if (!Array.isArray(input.features)) issues.push({id: null, code: 'invalid_document', path: '/features'});
    else if (!input.features.length) issues.push({id: null, code: 'empty_collection', path: '/features'});
    else input.features.forEach((entry, i) => {
      const path = '/features/' + i;
      if (object(entry) && entry.type === 'Feature') inspect(entry, path);
      else {
        const id = features.length + 1;
        issues.push({id, code: 'invalid_document', path});
        features.push({id, type: null, coordinates: null, valid: false});
      }
    });
  } else inspect(input, '');
  const total = features.length;
  const valid = features.filter(feature => feature.valid).length;
  return {features, issues, summary: {total, valid, invalid: total - valid, issues: issues.length}};
}
