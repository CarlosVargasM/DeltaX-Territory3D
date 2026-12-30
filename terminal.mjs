import {loadMaster} from './cooperative-context.mjs';
import {loadAirborne,loadAdditionalLidar,loadAdditionalPoints,loadCentralATL08} from './lidar-archive.mjs';
import {sampleGrid,elevation,stats,nativeTerrain} from './dem.mjs';import {terrainCells,distribution,centralProfile} from './topography.mjs';const $=id=>document.getElementById(id),sites={SLV:['El Salvador',13.7,-89.1],PER:['Perú',-9.2,-75],DOM:['República Dominicana',18.8,-70.4],PAN:['Panamá',8.6,-80]},p=new URLSearchParams(location.search);let nativeMode=false;let profileAxis='east',mapMode='elevation',cells=[];let country=Object.hasOwn(sites,p.get('country'))?p.get('country'):'SLV',map,layer,lidarLayer,lidarRevision=0,points=[],rev=0,angle=.7,top=false;const form=$('form'),F=Number.isFinite;function el(t,s){let a=document.createElement(t);if(s!==undefined)a.textContent=s;return a}function clear(){if(typeof resetReliefSelection==='function')resetReliefSelection();nativeMode=false;rev++;points=[];cells=[];$('topoSummary').textContent='';$('topoLegend').textContent='';if(layer){map.removeLayer(layer);layer=null}$('stats').textContent='';$('source').textContent='Seleccione punto y consulte.';draw()}for(const [k,s] of Object.entries(sites)){let b=el('button',s[0]);b.classList.toggle('active',country===k);b.onclick=()=>{country=k;[...$('countries').children].forEach(x=>x.classList.toggle('active',x===b));form.reset();map?.setView(s.slice(1),6);clear();refreshLidar()};$('countries').append(b)}$('territories').onclick=function(){let u=new URL(this.href);u.searchParams.set('country',country);this.href=u.href};
function canvas(id){let c=$(id),w=Math.max(1,c.clientWidth),h=Math.max(1,c.clientHeight);c.width=w*devicePixelRatio;c.height=h*devicePixelRatio;let x=c.getContext('2d');x.scale(devicePixelRatio,devicePixelRatio);x.fillStyle='#0b121a';x.fillRect(0,0,w,h);return {x,w,h}}
function nativeProfile(points,axis){const groups=new Map(),k=axis==='east'?'row':'col',v=axis==='east'?'x':'y';for(const p of points){const key=JSON.stringify([p.grid,p[k]]);if(!groups.has(key))groups.set(key,[]);groups.get(key).push(p)}const lines=[...groups.values()].sort((a,b)=>b.length-a.length||Math.abs(a[0][axis==='east'?'y':'x'])-Math.abs(b[0][axis==='east'?'y':'x']));return (lines[0]??[]).sort((a,b)=>a[v]-b[v]).map(p=>({distance:p[v],z:p.z,index:p[axis==='east'?'col':'row']})).flatMap((p,i,a)=>i&&Math.abs(p.index-a[i-1].index)>1?[{distance:(p.distance+a[i-1].distance)/2,z:null},p]:[p])}
let orbitActive=false,orbitFrame=0,orbitLast=0,orbitDraw=0;const orbitPreference=matchMedia('(prefers-reduced-motion: reduce)');
function updateOrbitButton(valid){const b=$('auto-orbit');if(!b)return;b.disabled=!valid||orbitPreference.matches;b.setAttribute('aria-pressed',String(orbitActive));b.textContent=orbitActive?'PAUSAR GIRO':'GIRO AUTOMÁTICO';if(b.disabled&&orbitActive)stopOrbit()}
function stopOrbit(){orbitActive=false;cancelAnimationFrame(orbitFrame);orbitFrame=0;orbitLast=0;orbitDraw=0;const b=$('auto-orbit');if(b){b.setAttribute('aria-pressed','false');b.textContent='GIRO AUTOMÁTICO'}}
function orbitTick(now){if(!orbitActive||document.hidden||orbitPreference.matches){stopOrbit();return}if(!orbitLast)orbitLast=now;const dt=Math.min(.25,(now-orbitLast)/1000);orbitLast=now;angle=(angle+dt*.26)%(Math.PI*2);const interval=points.length>30000?165:70;if(now-orbitDraw>=interval){orbitDraw=now;draw()}if(orbitActive)orbitFrame=requestAnimationFrame(orbitTick)}
function toggleOrbit(){if(orbitActive){stopOrbit();return}if(!points.some(p=>F(p.z))||orbitPreference.matches)return;orbitActive=true;top=false;updateOrbitButton(true);orbitFrame=requestAnimationFrame(orbitTick)}
let reliefHits=[];function draw(){reliefHits=[];let a=canvas('relief'),b=canvas('profile'),s=stats(points);updateOrbitButton(s.valid);if(!s.valid){for(let {x,w,h} of [a,b]){x.fillStyle='#a8b8c5';x.fillText('Sin muestras de elevación',12,h/2)}return}let extent=points.reduce((m,p)=>Math.max(m,Math.hypot(p.x,p.y)),1),scale=Math.min(a.w,a.h)*.37/extent;const proj=p=>{let rx=p.x*Math.cos(angle)+p.y*Math.sin(angle),ry=p.x*Math.sin(angle)-p.y*Math.cos(angle);return [a.w/2+rx*scale,a.h/2+ry*scale*(top?1:.5)-(top?0:(p.z-s.min)*scale)]};reliefHits=points.filter(p=>F(p.z)&&F(p.lat)&&F(p.lon)).map(p=>({p,xy:proj(p)}));if(nativeMode){const lookup=new Map(points.map(p=>[JSON.stringify([p.grid,p.col,p.row]),p]));const faces=[];for(const p of points){const q=lookup.get(JSON.stringify([p.grid,p.col+1,p.row])),r=lookup.get(JSON.stringify([p.grid,p.col+1,p.row+1])),t=lookup.get(JSON.stringify([p.grid,p.col,p.row+1]));if(q&&r&&t)faces.push([p,q,r,t])}faces.sort((u,v)=>u.reduce((n,p)=>n+p.x*Math.sin(angle)-p.y*Math.cos(angle),0)-v.reduce((n,p)=>n+p.x*Math.sin(angle)-p.y*Math.cos(angle),0));for(const face of faces){a.x.beginPath();face.forEach((p,i)=>i?a.x.lineTo(...proj(p)):a.x.moveTo(...proj(p)));a.x.closePath();a.x.fillStyle='hsl('+(125-90*(face.reduce((n,p)=>n+p.z,0)/4-s.min)/(s.range||1))+' 55% 48%)';a.x.fill();a.x.strokeStyle='#344b40';a.x.stroke()}}else for(let p of points){if(!F(p.z))continue;for(let q of points.filter(q=>F(q.z)&&((q.x===p.x&&q.y>p.y&&q.y-p.y<=Number(form.elements.step.value)+.01)||(q.y===p.y&&q.x>p.x&&q.x-p.x<=Number(form.elements.step.value)+.01)))){a.x.strokeStyle='#4b7786';a.x.beginPath();a.x.moveTo(...proj(p));a.x.lineTo(...proj(q));a.x.stroke()}}if(!nativeMode)for(let p of points.filter(p=>F(p.z))){let [x,y]=proj(p);a.x.fillStyle='hsl('+(195-160*(p.z-s.min)/(s.range||1))+' 70% 56%)';a.x.beginPath();a.x.arc(x,y,3,0,Math.PI*2);a.x.fill()}a.x.fillStyle='#b5c6d2';a.x.fillText('Z '+s.min+'–'+s.max+' m · escala vertical igual a horizontal',8,14);
const center=nativeMode?nativeProfile(points,profileAxis):centralProfile(points,profileAxis),lo=center.reduce((m,p)=>Math.min(m,p.distance),Infinity),hi=center.reduce((m,p)=>Math.max(m,p.distance),-Infinity);b.x.strokeStyle='#ffb649';let prev=null;for(let p of center){if(!F(p.z)){prev=null;continue}let q=[28+(p.distance-lo)/(hi-lo||1)*(b.w-44),b.h-24-(p.z-s.min)/(s.range||1)*(b.h-40)];if(prev){b.x.beginPath();b.x.moveTo(...prev);b.x.lineTo(...q);b.x.stroke()}prev=q;b.x.fillStyle='#ffb649';b.x.fillRect(q[0]-2,q[1]-2,4,4)}b.x.fillStyle='#bacbd8';b.x.fillText(s.max+' m',4,12);b.x.fillText(s.min+' m',4,b.h-6);b.x.fillText(profileAxis==='east'?'Oeste → Este':'Sur → Norte',Math.max(40,b.w-98),b.h-6)}
$('left').onclick=()=>{stopOrbit();angle-=.25;top=false;draw()};$('right').onclick=()=>{stopOrbit();angle+=.25;top=false;draw()};$('top').onclick=()=>{stopOrbit();top=!top;draw()};$('auto-orbit').onclick=toggleOrbit;$('relief').addEventListener('pointerdown',stopOrbit);document.addEventListener('visibilitychange',()=>{if(document.hidden)stopOrbit()});orbitPreference.addEventListener?.('change',()=>{if(orbitPreference.matches)stopOrbit();updateOrbitButton(points.some(p=>F(p.z)))});form.oninput=clear;form.onsubmit=async e=>{e.preventDefault();clear();let t=rev;try{let r=await elevation(sampleGrid(Number(form.elements.lat.value),Number(form.elements.lon.value),Number(form.elements.step.value)));if(t!==rev)return;points=r.points;cells=terrainCells(points);draw();renderDistribution();let s=stats(points);$('stats').textContent='Muestras válidas '+s.valid+'/'+s.total+' · Mínima '+(s.min??'—')+' m · Máxima '+(s.max??'—')+' m · Rango '+(s.range??'—')+' m';let a=el('a','Archivo de relieve DeltaX-EarthEngine · GLO30');a.href=r.url;$('source').replaceChildren(el('p',(form.elements.territory.value||sites[country][0])+' · '+r.at),a);if(map){renderMap();if(points.length)map.fitBounds(points.map(p=>[p.lat,p.lon]),{padding:[15,15]})}}catch(e){if(t===rev)$('source').textContent=e.message}};
if(window.L){map=L.map('map').setView(sites[country].slice(1),6);map.on('click',e=>{form.elements.lat.value=e.latlng.lat.toFixed(6);form.elements.lon.value=e.latlng.lng.toFixed(6);clear()});new ResizeObserver(()=>map.invalidateSize()).observe($('map'))}new ResizeObserver(draw).observe($('relief'));new ResizeObserver(draw).observe($('profile'));draw();
function nativeSlopeCells(points){const lookup=new Map(points.map(p=>[JSON.stringify([p.grid,p.col,p.row]),p])),out=[];for(const p of points){const q=lookup.get(JSON.stringify([p.grid,p.col+1,p.row])),r=lookup.get(JSON.stringify([p.grid,p.col+1,p.row+1])),t=lookup.get(JSON.stringify([p.grid,p.col,p.row+1]));if(!q||!r||!t)continue;out.push(...terrainCells([p,q,r,t]))}return out}
function renderDistribution(){try{if(!cells.length){$('topoSummary').textContent='Sin celdas';return}const raw=$('slopeBins').value.trim();const breaks=raw?raw.split(',').map(x=>{if(!x.trim())throw Error('Límite vacío');return Number(x)}):[];const r=distribution(cells,breaks);const valid=cells.filter(c=>Number.isFinite(c.slopeDeg));$('topoSummary').textContent='Área nominal '+r.totalHa.toFixed(2)+' ha · sin dato '+r.missingHa.toFixed(2)+' ha · '+(valid.length?'Pendiente '+valid.reduce((m,c)=>Math.min(m,c.slopeDeg),Infinity).toFixed(2)+'–'+valid.reduce((m,c)=>Math.max(m,c.slopeDeg),-Infinity).toFixed(2)+'°':'Sin pendientes válidas')+' · '+r.bins.map(b=>b.min+'–'+b.max+'°: '+b.ha.toFixed(2)+' ha').join(' | ')}catch(e){$('topoSummary').textContent=e.message}}
function renderMap(){if(!map)return;if(layer){map.removeLayer(layer);layer=null}if(mapMode==='elevation'){layer=L.layerGroup(points.map(p=>L.circleMarker([p.lat,p.lon],{radius:4,color:F(p.z)?'#ffb649':'#7e8c99'}).bindTooltip(F(p.z)?p.z+' m':'Sin dato'))).addTo(map);$('topoLegend').textContent='Elevación de muestras (m)';return}
 const isSlope=mapMode==='slope';$('topoLegend').textContent=isSlope?'Pendiente continua: verde 0° → rojo 90°; gris sin dato.':'Orientación: rueda cromática desde norte (0°); gris plano o sin dato.';
 layer=L.layerGroup(cells.filter(c=>c.corners.every(Boolean)).map(c=>{const value=isSlope?c.slopeDeg:c.aspectDeg;const color=F(value)?'hsl('+(isSlope?120*(1-value/90):value)+' 75% 50%)':'#7e8c99';return L.polygon(c.corners.map(p=>[p.lat,p.lon]),{color,fillColor:color,fillOpacity:.55,weight:1}).bindTooltip(F(value)?value.toFixed(2)+'°':'Sin valor / plano')})).addTo(map)}
$('profile-east').onclick=()=>{profileAxis='east';draw()};$('profile-north').onclick=()=>{profileAxis='north';draw()};
for(const mode of ['slope','aspect','elevation'])$(mode+'-map').onclick=()=>{mapMode=mode;renderMap()};
$('applyBins').onclick=renderDistribution;

const lidarStatus=document.getElementById('lidar-status');
let lidarRenderer=null;
async function refreshLidar(){
 const ticket=++lidarRevision;
 if(lidarLayer&&map){map.removeLayer(lidarLayer);lidarLayer=null}
 if(!lidarStatus)return;
 if(!['PAN','SLV'].includes(country)){lidarStatus.textContent='Archivo LiDAR: sin archivo central para este país.';return}
 lidarStatus.textContent='Consultando archivo central de Earth Engine…';
 try{
  const [additional,atl08]=await Promise.all([loadAdditionalLidar(country).catch(()=>null),loadCentralATL08(country).catch(()=>null)]);
  if(ticket!==lidarRevision)return;
  const extra=additional?' · ATL03/GEDI: '+additional.samples.toLocaleString('es')+' registros SQL; '+additional.windows.map(w=>w[0]+' '+w[1]+'–'+w[2]+': '+(w[4]==='no_acquisitions'?'sin adquisiciones':w[3]+' archivos candidatos')).join(' | '):' · ATL03/GEDI: manifiesto no disponible';
  const atlText=atl08?'ATL08: '+atl08.samples.toLocaleString('es')+' registros SQL; '+atl08.windows.map(w=>w[1]+'–'+w[2]+': '+(w[4]==='no_acquisitions'?'sin adquisiciones':w[3]+' archivos candidatos')).join(' | '):'ATL08: manifiesto no disponible';
  let additionalPoints=[];
  if(additional?.samples||atl08?.samples){
   if(!globalThis.initSqlJs)await new Promise((resolve,reject)=>{const s=document.createElement('script');s.src='https://cdn.jsdelivr.net/npm/sql.js@1.13.0/dist/sql-wasm.js';s.onload=resolve;s.onerror=()=>reject(Error('SQL.js no disponible'));document.head.append(s)});
   additionalPoints=(await Promise.all([additional,atl08].filter(Boolean).map(m=>loadAdditionalPoints(m)))).flat();
  }
  if(ticket!==lidarRevision)return;
  const colorsAdditional={ATL08_V7:'#c084fc',ATL03:'#60a5fa',GEDI02_A:'#22c55e',GEDI02_B:'#f59e0b',GEDI04_A:'#ec4899'};
  const markers=additionalPoints.map(p=>{const t=document.createElement('span');t.textContent=[p.product,p.territory,p.granule,p.beam,p.native_index].join(' · ');return L.circleMarker([p.lat,p.lon],{radius:3,color:colorsAdditional[p.product]??'#888',weight:1,fillOpacity:.7}).bindTooltip(t)});
  if(map&&markers.length)lidarLayer=L.layerGroup(markers).addTo(map);
  if(country==='SLV'){lidarStatus.textContent=atlText+extra;return}
  const chmUrl='https://raw.githubusercontent.com/CarlosVargasM/DeltaX-EarthEngine/main/data/chmv2/panama/manifest.json';
  const chm=await fetch(chmUrl).then(r=>{if(!r.ok)throw Error('CHMv2 HTTP '+r.status);return r.json()}).catch(()=>null);
  const chmText=chm?.product==='Meta/WRI CHMv2'&&Array.isArray(chm.coverage)?' · CHMv2 (cobertura declarada, no lectura de alturas): '+chm.coverage.map(x=>x.site+' '+x.valid.toLocaleString('es')+' píxeles válidos').join(' | '):' · CHMv2: manifiesto no disponible';
  let airborne=[],air='';
  try{airborne=await loadAirborne(country)}catch(e){air=' · '+e.message}
  if(ticket!==lidarRevision)return;
  const n=(v,d=1)=>v.toLocaleString('es',{maximumFractionDigits:d});
  air+=airborne.map(d=>' · LiDAR aéreo '+d.source.acquisition+' ('+d.source.provider+', doi:'+d.source.doi+'), '+d.territory.name+': '+n(d.measured_ha)+' de '+n(d.area_ha)+' ha medidas ('+n(d.measured_pct)+' %); suelo '+n(d.ground_m.min)+'–'+n(d.ground_m.max)+' m; dosel mediano '+n(d.canopy_m.median)+' m, percentil 95 '+n(d.canopy_m.p95)+' m').join('');
  if(map&&airborne.length){
   lidarLayer??=L.layerGroup().addTo(map);if(!lidarRenderer){map.createPane('lidar').style.zIndex=450;lidarRenderer=L.canvas({pane:'lidar'})}
   for(const d of airborne){const dy=d.cell_m/2/110574;for(const [lon,lat,ground,mean,p95] of d.cells){const dx=d.cell_m/2/(111320*Math.cos(lat*Math.PI/180));
    L.rectangle([[lat-dy,lon-dx],[lat+dy,lon+dx]],{renderer:lidarRenderer,smoothFactor:0,stroke:false,fillOpacity:.7,fillColor:'hsl('+(60+Math.min(mean,40)*2)+' 60% '+(70-Math.min(mean,40))+'%)'}).bindTooltip('Dosel medio '+n(mean)+' m · percentil 95 '+n(p95)+' m · suelo '+n(ground)+' m').addTo(lidarLayer)}}
  }
  lidarStatus.textContent=atlText+air+chmText+extra;
 }catch(e){if(ticket===lidarRevision)lidarStatus.textContent=e.message;}
}
refreshLidar();

const reliefCanvas=$('relief');let drag=null;reliefCanvas.style.touchAction='none';reliefCanvas.addEventListener('pointerdown',e=>{drag=e.clientX;reliefCanvas.setPointerCapture(e.pointerId)});reliefCanvas.addEventListener('pointermove',e=>{if(drag===null)return;angle+=(e.clientX-drag)*.008;drag=e.clientX;top=false;draw()});for(const event of ['pointerup','pointercancel','lostpointercapture'])reliefCanvas.addEventListener(event,()=>{drag=null});
let parks=[];
const parkNav=el('nav');$('relief').before(parkNav);
async function showPark(id,name,code){country=code;[...$('countries').children].forEach(b=>b.classList.toggle('active',b.textContent===sites[country]?.[0]));clear();const ticket=rev;try{const r=await nativeTerrain(id);if(ticket!==rev)return;if(!r.points.length)throw Error('Sin celdas nativas válidas');const lat=r.points.reduce((n,p)=>n+p.lat,0)/r.points.length,lon=r.points.reduce((n,p)=>n+p.lon,0)/r.points.length;points=r.points.map(p=>({...p,x:(p.lon-lon)*111320*Math.cos(lat*Math.PI/180),y:(p.lat-lat)*111320}));nativeMode=true;cells=nativeSlopeCells(points);draw();renderDistribution();const s=stats(points);$('stats').textContent=name+' · '+s.valid+' celdas nativas · '+s.min+'–'+s.max+' m';$('source').textContent=r.source+' / '+r.product+' / '+r.archiveArtifact;if(map){renderMap();map.fitBounds(points.map(p=>[p.lat,p.lon]))}refreshLidar()}catch(e){if(ticket===rev)$('source').textContent=e.message}}
async function refreshParks(){
 try{
 const rows=await loadMaster();
 const response=await fetch('https://raw.githubusercontent.com/CarlosVargasM/DeltaX-EarthEngine/shared-satellite-archive/data/dem.json');
 if(!response.ok)throw Error('Archivo DEM HTTP '+response.status);
 const archive=await response.json();
 if(archive.source!=='DeltaX-EarthEngine'||archive.product!=='COPERNICUS/DEM/GLO30')throw Error('Fuente DEM no autorizada');
 const aliases={SV:'SLV',PE:'PER',DO:'DOM',PA:'PAN'};
 parks=rows.filter(r=>archive.territories?.[r.id]).map(r=>[r.id,r.name,aliases[r.country]||r.country]);
 parkNav.replaceChildren();
 for(const [id,name,code] of parks){const b=el('button',name);b.onclick=()=>showPark(id,name,code);parkNav.append(b)}
 }catch(e){parkNav.textContent=e.message}
}


const selectionStatus=el('p','Seleccione una muestra en el relieve para consultar su elevación y ubicación.');
selectionStatus.setAttribute('role','status');reliefCanvas.after(selectionStatus);
let selectionMarker=null,pressOrigin=null;
reliefCanvas.addEventListener('pointerdown',e=>{pressOrigin=[e.clientX,e.clientY]});
reliefCanvas.addEventListener('pointercancel',()=>{pressOrigin=null});
reliefCanvas.addEventListener('pointerup',e=>{
 if(!pressOrigin||Math.hypot(e.clientX-pressOrigin[0],e.clientY-pressOrigin[1])>5){pressOrigin=null;return}
 pressOrigin=null;const rect=reliefCanvas.getBoundingClientRect(),x=e.clientX-rect.left,y=e.clientY-rect.top;
 let best=null,d=14;for(const hit of reliefHits){const n=Math.hypot(hit.xy[0]-x,hit.xy[1]-y);if(n<d){best=hit.p;d=n}}
 if(!best)return;
 selectionStatus.textContent='Elevación '+best.z+' m · '+best.lat.toFixed(6)+', '+best.lon.toFixed(6);
 if(map){if(selectionMarker)map.removeLayer(selectionMarker);selectionMarker=L.circleMarker([best.lat,best.lon],{radius:8,color:'#ffb649',weight:3,fillOpacity:.4}).addTo(map);map.panTo([best.lat,best.lon]);}
});
function resetReliefSelection(){if(selectionMarker&&map){map.removeLayer(selectionMarker);selectionMarker=null}selectionStatus.textContent='Seleccione una muestra en el relieve para consultar su elevación y ubicación.';}

refreshParks();
document.getElementById('dx-master-refresh')?.addEventListener('click',refreshParks);
