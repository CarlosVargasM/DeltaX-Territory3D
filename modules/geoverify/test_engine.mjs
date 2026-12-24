import assert from 'node:assert/strict';
import test from 'node:test';
import {analyze} from './docs/engine.mjs';

const rect = (x, y, size) => [[x,y], [x+size,y], [x+size,y+size], [x,y+size], [x,y]];
const outer = rect(0, 0, 10);
const hole = rect(2, 2, 5);
const geom = (...coordinates) => ({type: 'Polygon', coordinates});
const multi = (...coordinates) => ({type: 'MultiPolygon', coordinates});
const feature = geometry => ({type: 'Feature', properties: {}, geometry});
const codes = input => analyze(input).issues.map(issue => issue.code);

test('accepts points, polygons with holes and islands inside multipolygon holes', () => {
  for (const geometry of [
    {type: 'Point', coordinates: [180, -90, 50]},
    geom(outer, hole),
    multi([outer, hole], [rect(3, 3, 1)]),
  ]) assert.deepEqual(codes(geometry), []);
});

test('diagnoses bad input without exposing properties in results', () => {
  const report = analyze({type: 'FeatureCollection', features: [
    {...feature({type: 'Point', coordinates: [0, 91]}), properties: {secret: 'sample'}},
    feature(geom(outer)), null,
  ]});
  assert.deepEqual(report.summary, {total: 3, valid: 1, invalid: 2, issues: 2});
  assert.deepEqual(report.issues[0], {id: 1, code: 'invalid_position', path: '/features/0/geometry/coordinates'});
  assert.ok(!JSON.stringify(report).includes('secret'));
});

test('diagnoses malformed rings and positions', () => {
  assert.ok(codes(geom(outer.slice(0, -1))).includes('unclosed_ring'));
  assert.ok(codes(geom([[0,0], [0,0], [2,2], [0,0]])).includes('repeated_vertex'));
  assert.ok(codes(geom([[0,0], [1,0,10], [2,1], [0,0]])).includes('mixed_dimensions'));
  assert.deepEqual(codes(geom([null])), ['invalid_position']);
  assert.deepEqual(codes({type: 'FeatureCollection', features: []}), ['empty_collection']);
});

test('detects crossings, backtracking and zero signed area', () => {
  const bowtie = geom([[0,0], [4,4], [4,0], [0,4], [0,0]]);
  assert.deepEqual(codes(bowtie), ['zero_area', 'self_intersection']);
  assert.ok(codes(geom([[0,0], [4,0], [2,0], [4,4], [0,0]])).includes('self_intersection'));
});

test('checks containment and intersections between polygon rings and parts', () => {
  assert.deepEqual(codes(geom(outer, rect(20,20,5))), ['hole_outside']);
  assert.deepEqual(codes(geom(outer, rect(0,2,3))), ['ring_intersection']);
  assert.deepEqual(codes(geom(outer, hole, rect(3,3,1))), ['nested_holes']);
  assert.deepEqual(codes(multi([outer], [rect(2,2,2)])), ['polygon_overlap']);
});

test('flags antimeridian edges and accepts larger collections', () => {
  assert.deepEqual(codes(geom([[179,0], [-179,0], [-179,1], [179,0]])), ['antimeridian']);
  const ring=Array.from({length:2500},(_,i)=>[Math.cos(i*2*Math.PI/2500),Math.sin(i*2*Math.PI/2500)]);
  ring.push(ring[0]);
  assert.deepEqual(codes(geom(ring)), []);
  const report=analyze({type:'FeatureCollection',features:Array.from({length:2100},()=>feature(geom(outer)))});
  assert.equal(report.summary.valid,2100);
});
