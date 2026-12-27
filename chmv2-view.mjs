import {nativeTerrain} from './dem.mjs';
const base='https://raw.githubusercontent.com/CarlosVargasM/DeltaX-EarthEngine/main/data/chmv2/panama/';
const $=id=>document.getElementById(id), status=$('status'), canvas=$('view'), ctx=canvas.getContext('2d');
let db, points=[], bounds, terrain=[], terrainBounds, canopySite, terrainSite;
function commonBounds(){if(bounds&&terrainBounds&&canopySite===terrainSite)return [Math.min(bounds[0],terrainBounds[0]),Math.max(bounds[1],terrainBounds[1]),Math.min(bounds[2],terrainBounds[2]),Math.max(bounds[3],terrainBounds[3])];return null;}
const local=(lon,lat)=>[lon*111319.49079327358*Math.cos(8.98*Math.PI/180),lat*110574];
function drawTerrain(){const cv=$('terrain'),g=cv.getContext('2d');g.clearRect(0,0,cv.width,cv.height);if(!terrain.length)return;const [x0,x1,y0,y1]=(commonBounds()??terrainBounds),a=Number($('angle').value)*Math.PI/180,c=Math.cos(a),s=Math.sin(a),k=500/Math.max(1,Math.hypot(x1-x0,y1-y0));const p=terrain.map(([x,y,z])=>{x-=(x0+x1)/2;y=(y0+y1)/2-y;return [x*c-y*s,x*s+y*c,z]}).sort((a,b)=>a[1]-b[1]);let lo=Infinity;for(const p of terrain)lo=Math.min(lo,p[2]);for(const [x,y,z] of p){g.fillStyle='hsl(35 35% '+Math.min(85,35+(z-lo)*.3)+'%)';g.fillRect(500+x*k,340+y*k*.55-(z-lo)*k,Math.max(1,30*k),Math.max(1,30*k))}}
$('terrain-load').onclick=async()=>{const b=$('terrain-load');b.disabled=true;try{const site=$('site').value;const a=await nativeTerrain(site);terrainSite=site;terrain=a.points.map(p=>[...local(p.lon,p.lat),p.z]);if(!terrain.length)throw Error('Sin celdas válidas');let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity;for(const [x,y] of terrain){x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y)}terrainBounds=[x0,x1,y0,y1];$('terrain-status').textContent=site+' · '+terrain.length+' celdas GLO-30 válidas · DSM, no suelo desnudo';drawTerrain();draw()}catch(e){terrain=[];drawTerrain();$('terrain-status').textContent=e.message}finally{b.disabled=false}};
async function bytes(url){const r=await fetch(url);if(!r.ok)throw Error('HTTP '+r.status);return new Uint8Array(await r.arrayBuffer())}
async function sha(b){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),x=>x.toString(16).padStart(2,'0')).join('')}
async function open(){
 const m=JSON.parse(new TextDecoder().decode(await bytes(base+'manifest.json')));
 if(m.product!=='Meta/WRI CHMv2'||m.schema!==1)throw Error('Manifiesto incompatible');
 const parts=await Promise.all(m.parts.map(async p=>{if(!/^native\.sqlite\.gz\.part-\d+$/.test(p.path))throw Error('Ruta inválida');const b=await bytes(base+p.path);if(b.length!==p.size||await sha(b)!==p.sha256)throw Error('Integridad de segmento');return b}));
 const all=new Uint8Array(parts.reduce((s,b)=>s+b.length,0));let offset=0;for(const b of parts){all.set(b,offset);offset+=b.length}
 if(await sha(all)!==m.archive_sha256)throw Error('Integridad del archivo');
 const raw=await new Response(new Blob([all]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
 const SQL=await window.initSqlJs({locateFile:f=>'https://cdn.jsdelivr.net/npm/sql.js@1.13.0/dist/'+f});
 const d=new SQL.Database(new Uint8Array(raw));if(d.exec('PRAGMA integrity_check')[0].values[0][0]!=='ok'){d.close();throw Error('Integridad SQLite')}return d;
}
function draw(){
 ctx.clearRect(0,0,canvas.width,canvas.height);if(!bounds)return;
 const [x0,x1,y0,y1]=(commonBounds()??bounds),a=Number($('angle').value)*Math.PI/180,c=Math.cos(a),s=Math.sin(a),scale=500/Math.max(1,Math.hypot(x1-x0,y1-y0));
 const project=([x,y,z])=>{x-=(x0+x1)/2;y=(y0+y1)/2-y;return [x*c-y*s,x*s+y*c,z]};
 const p=points.map(project).sort((a,b)=>a[1]-b[1]);
 for(const [x,y,z] of p){ctx.fillStyle='hsl('+ (115-Math.min(z,50)*1.4)+' 65% '+(30+Math.min(z,50)*.7)+'%)';ctx.fillRect(500+x*scale,340+y*scale*.55-z*scale,Math.max(1,scale*2),Math.max(1,scale*2))}
}
$('angle').oninput=()=>{draw();drawTerrain()};
$('site').onchange=()=>{points=[];terrain=[];bounds=null;terrainBounds=null;status.textContent='';$('terrain-status').textContent='';draw();drawTerrain()};
$('load').onclick=async()=>{const button=$('load');button.disabled=true;try{status.textContent='Verificando archivo central…';db??=await open();const stmt=db.prepare('SELECT h.row,h.col_start,h.heights,t.crs,t.affine FROM height_runs h JOIN tile t ON h.tile=t.key WHERE h.site=?');canopySite=$('site').value;stmt.bind([canopySite]);points=[];let n=0,lo=Infinity,hi=-Infinity,x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity;try{while(stmt.step()){const [row,start,values,crs,affine]=stmt.get();const A=JSON.parse(affine);if(!Array.isArray(A)||A.length<6||!A.slice(0,6).every(Number.isFinite))throw Error('Transformación geográfica inválida');const geographic=/4326|CRS84/i.test(crs);const mercator=/3857/i.test(crs);if(!geographic&&!mercator&&!/EPSG:(326|327)\d{2}/i.test(crs))throw Error('CRS sin conversión métrica: '+crs);for(let i=0;i<values.length;i++){const z=values[i],col=start+i;if(z===255)continue;let x=A[0]*(col+.5)+A[1]*(row+.5)+A[2],y=A[3]*(col+.5)+A[4]*(row+.5)+A[5];if(geographic){x*=111319.49079327358*Math.cos(8.98*Math.PI/180);y*=110574;}else if(mercator){const lon=x/6378137*180/Math.PI,lat=Math.atan(Math.sinh(y/6378137))*180/Math.PI;[x,y]=local(lon,lat);}n++;lo=Math.min(lo,z);hi=Math.max(hi,z);x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);points.push([x,y,z])}}}finally{stmt.free()}if(!n)throw Error('Sin alturas válidas');bounds=[x0,x1,y0,y1];status.textContent=n.toLocaleString('es')+' píxeles válidos · '+lo+'–'+hi+' m · visualización de todos los píxeles válidos · escala horizontal métrica local.';draw();drawTerrain()}catch(e){status.textContent=e.message;bounds=null;draw()}finally{button.disabled=false}};
