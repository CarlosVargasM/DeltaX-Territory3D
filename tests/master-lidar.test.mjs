import test from 'node:test';
import assert from 'node:assert/strict';
import {loadNativeLidar,LIDAR_ARCHIVE} from '../lidar-archive.mjs';
const feature=(id,xy=[1,2])=>({geometry:{type:'Point',coordinates:xy},properties:{territory:id,product:'ATL08_V7'}});
test('master additions and removals do not require code changes; invalid observations isolated',async()=>{
 let rows=[{id:'A'}];
 const archive={source:'DeltaX-EarthEngine',original_source:'NASA Earthdata',kind:'native_lidar_map_projection',type:'FeatureCollection',territories:{A:{},B:{}},counts:{A:{ATL08_V7:{centers:2}},B:{ATL08_V7:{centers:1}}},features:[feature('A'),feature('B'),feature('A',[999,2])]};
 const fetcher=async url=>({ok:true,json:async()=>url===LIDAR_ARCHIVE?archive:rows});
 let d=await loadNativeLidar(fetcher);assert.deepEqual(d.features.map(f=>f.properties.territory),['A']);assert.equal(d.excludedRecords,2);
 rows.push({id:'B'});d=await loadNativeLidar(fetcher);assert.equal(d.features.length,2);
 rows=[{id:'B'}];d=await loadNativeLidar(fetcher);assert.deepEqual(d.features.map(f=>f.properties.territory),['B']);
});
