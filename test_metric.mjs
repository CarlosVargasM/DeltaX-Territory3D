import assert from 'node:assert/strict';
const R=6378137, rad=Math.PI/180;
const local=(lon,lat)=>[lon*111319.49079327358*Math.cos(8.98*rad),lat*110574];
const inverse=(x,y)=>local(x/R/rad,Math.atan(Math.sinh(y/R))/rad);
let max=0;
for(const lon of [-79.6,-79.55,-79.5])for(const lat of [8.9,8.98,9.1]){
 const a=local(lon,lat),b=inverse(R*lon*rad,R*Math.asinh(Math.tan(lat*rad)));
 max=Math.max(max,Math.hypot(a[0]-b[0],a[1]-b[1]));
}
assert.ok(max<1e-6);
console.log('Coordinate transformation numerical residual (m):',max);
