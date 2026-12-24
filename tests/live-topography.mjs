import {sampleGrid,elevation,DEM_ARCHIVE,readNativeElevation} from '../dem.mjs';
import {terrainCells,distribution} from '../topography.mjs';
import {writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
let response;
for(let attempt=0;attempt<5;attempt++){
 try{response=await fetch(DEM_ARCHIVE);if(response.ok)break;if(![429,500,502,503,504].includes(response.status))throw Error('DEM HTTP '+response.status);}
 catch(e){if(attempt===4||String(e).includes('DEM HTTP'))throw e;}
 if(attempt<4)await new Promise(resolve=>setTimeout(resolve,1000*2**attempt));
}
assert.ok(response?.ok,'DEM HTTP '+response?.status);
const archive=await response.json();
const fetcher=async()=>({ok:true,json:async()=>archive});
const result=[];
for(const [id,lat,lon] of [['PA-PNM-01',8.98477571,-79.54280758454546],['PA-ANCON-01',8.956652420376175,-79.55005529184949],['PA-BIOMUSEO-01',8.931909903448274,-79.54458132413794]]){
 try{const candidates=archive.records.filter(r=>r[0]===id&&r[6]&&Number.isFinite(r[5]));const keys=new Set(candidates.map(r=>JSON.stringify(r.slice(1,5))));let points=null;for(const r of candidates){const [,asset,grid,col,row]=r;const g=archive.grids[grid];const [a,b,c,d,e,f]=g.transform;if(b!==0||d!==0)continue;const corners=[[col,row],[col+1,row],[col,row+1],[col+1,row+1]];if(!corners.every(([i,j])=>keys.has(JSON.stringify([asset,grid,i,j]))))continue;const trial=readNativeElevation(corners.map(([i,j])=>({lon:a*(i+.5)+c,lat:e*(j+.5)+f,x:(i-col)*Math.abs(a)*111320*Math.cos(lat*Math.PI/180),y:(j-row)*e*111320})),archive);if(trial.every(p=>p.nativeCell?.territory===id)){points=trial;break}}assert.ok(points,'No contiguous native cells inside territory');const r={url:DEM_ARCHIVE};const cells=terrainCells(points);const d=distribution(cells);assert.ok(d.validHa>0,'No valid topographic cell');result.push({id,source:r.url,area:d})}catch(e){result.push({id,error:String(e)})}}
for(const [country,lat,lon] of [['SLV',13.77,-88.2],['PER',-6.77,-79.84],['DOM',18.81,-71.23],['PAN-outside',8.6,-80]]){
 const r=await elevation(sampleGrid(lat,lon,100),fetcher);assert.ok(r.points.every(p=>p.z===null),'Unexpected elevation outside archive coverage');result.push({country,status:'outside_archive_coverage_verified'})}
await writeFile('topography-live.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result,null,2));if(result.some(r=>r.error))process.exitCode=1;
