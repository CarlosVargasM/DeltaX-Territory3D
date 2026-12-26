import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {loadAirborne,AIRBORNE_ARCHIVE} from '../lidar-archive.mjs';
const geometry={type:'Polygon',coordinates:[[[1,2],[3.5,2],[3,4],[1,2]]]};
const sha=createHash('sha256').update('{"coordinates":[[[1,2],[3.5,2],[3,4],[1,2]]],"type":"Polygon"}').digest('hex');
const territory=id=>({id,country:'PA',geometry_sha256:sha});
const record=id=>({schema:'deltax.airborne-lidar/1',territory:territory(id),columns:['lon','lat','ground_m','canopy_mean_m','canopy_p95_m','measured_fraction'],cells:[[1,2,50,18,30,1]]});
const reader=(sites,files)=>async url=>({ok:true,json:async()=>url.startsWith(AIRBORNE_ARCHIVE)?files[url.slice(AIRBORNE_ARCHIVE.length)]:{additional_sites:sites}});
test('only territories with the current master geometry are shown, without code changes',async()=>{
 const files={'index.json':[territory('A'),territory('B')],'A.json':record('A'),'B.json':record('B')};
 const ids=async sites=>(await loadAirborne('PAN',reader(sites,files))).map(d=>d.territory.id);
 assert.deepEqual(await ids({A:{geometry}}),['A']);
 assert.deepEqual(await ids({A:{geometry},B:{geometry}}),['A','B']);
 assert.deepEqual(await ids({B:{geometry:{...geometry,coordinates:[[[1,2],[9,2],[3,4],[1,2]]]}}}),[]);
 assert.deepEqual(await loadAirborne('SLV',reader({A:{geometry}},files)),[]);
});
test('a file that is not the declared one is rejected',async()=>{
 const files={'index.json':[territory('A')],'A.json':{...record('A'),cells:[[1,2,null,18,30,1]]}};
 await assert.rejects(loadAirborne('PAN',reader({A:{geometry}},files)));
});
