// Airborne LiDAR summarised by DeltaX-EarthEngine (engine/airborne_lidar.py); the originals stay with their provider.
export const AIRBORNE_ARCHIVE="https://raw.githubusercontent.com/CarlosVargasM/DeltaX-EarthEngine/main/data/lidar/airborne/";
const GEOMETRIES="https://raw.githubusercontent.com/CarlosVargasM/DeltaX-MRV/main/engine/DeltaX-Master-Geometries.json";
const AIRBORNE_COLUMNS=["lon","lat","ground_m","canopy_mean_m","canopy_p95_m","measured_fraction"];
const read=async(fetcher,url)=>{const r=await fetcher(url,{cache:"no-cache"});if(!r.ok)throw Error("LiDAR aéreo HTTP "+r.status);return r.json()};
const canonical=v=>Array.isArray(v)?"["+v.map(canonical).join(",")+"]":v&&typeof v==="object"?"{"+Object.keys(v).sort().map(k=>JSON.stringify(k)+":"+canonical(v[k])).join(",")+"}":JSON.stringify(v);
const sha256=async t=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(t))),x=>x.toString(16).padStart(2,"0")).join("");
// Territories of the country whose cells were calculated with the geometry that the master has now.
export async function loadAirborne(country,fetcher=fetch){
 const code={PAN:"PA",SLV:"SV"}[country],index=(await read(fetcher,AIRBORNE_ARCHIVE+"index.json")).filter(t=>t.country===code);
 if(!index.length)return [];
 const master=await read(fetcher,GEOMETRIES),current=[];
 for(const t of index){
  const site=master.additional_sites?.[t.id],sha=site?await sha256(canonical(site.geometry)):master.cooperatives?.[t.id]?.sha256;
  if(sha!==t.geometry_sha256)continue;
  const d=await read(fetcher,AIRBORNE_ARCHIVE+encodeURIComponent(t.id)+".json");
  if(d.schema!=="deltax.airborne-lidar/1"||d.territory?.id!==t.id||d.territory.geometry_sha256!==sha||String(d.columns)!==String(AIRBORNE_COLUMNS)||!d.cells.every(c=>c.length===6&&c.every(Number.isFinite)))throw Error("LiDAR aéreo no reconocido");
  current.push(d);
 }
 return current;
}

export const ADDITIONAL_ARCHIVE="https://raw.githubusercontent.com/CarlosVargasM/DeltaX-EarthEngine/main/data/lidar/additional/";
export async function loadAdditionalLidar(country,fetcher=fetch){
 const code={PAN:"PA",SLV:"SV"}[country];
 if(!code)return null;
 const r=await fetcher(ADDITIONAL_ARCHIVE+"manifest.json",{cache:"no-cache"});
 if(!r.ok)throw Error("Manifiesto LiDAR HTTP "+r.status);
 const m=await r.json(),d=m.countries?.[code];
 if(!d||!Number.isSafeInteger(d.samples)||d.samples<0||!Array.isArray(d.windows)||!/^[a-f0-9]{64}$/.test(d.sha256))throw Error("Manifiesto LiDAR inválido");
 return {...d,sql:ADDITIONAL_ARCHIVE+code+"-additional-lidar.sqlite"};
}

export async function loadAdditionalPoints(manifest,fetcher=fetch,init=globalThis.initSqlJs){
 if(!manifest.samples)return [];
 const r=await fetcher(manifest.sql);
 if(!r.ok)throw Error("SQL LiDAR HTTP "+r.status);
 const b=await r.arrayBuffer();
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",b)),x=>x.toString(16).padStart(2,"0")).join("");
 if(b.byteLength!==manifest.bytes||hash!==manifest.sha256)throw Error("Integridad SQL LiDAR");
 const SQL=await init({locateFile:f=>"https://cdn.jsdelivr.net/npm/sql.js@1.13.0/dist/"+f});
 const db=new SQL.Database(new Uint8Array(b));
 try{
  const rows=db.exec("SELECT product,granule,beam,native_index,territory,lat,lon,delta_time FROM sample");
  const values=rows[0]?.values??[];
  if(values.length!==manifest.samples)throw Error("Conteo SQL LiDAR inconsistente");
  return values.map(([product,granule,beam,native_index,territory,lat,lon,delta_time])=>({product,granule,beam,native_index,territory,lat,lon,delta_time})).filter(p=>Number.isFinite(p.lat)&&Number.isFinite(p.lon)&&Math.abs(p.lat)<=90&&Math.abs(p.lon)<=180);
 }finally{db.close()}
}

export async function loadCentralATL08(country,fetcher=fetch){
 const code={PAN:"PA",SLV:"SV"}[country];
 if(!code)return null;
 const base="https://raw.githubusercontent.com/CarlosVargasM/DeltaX-EarthEngine/main/data/lidar/atl08/";
 const r=await fetcher(base+"manifest.json",{cache:"no-cache"});
 if(!r.ok)throw Error("Manifiesto ATL08 HTTP "+r.status);
 const m=await r.json(),d=m.countries?.[code];
 if(m.product!=="ATL08_V7"||!d||!Number.isSafeInteger(d.samples)||d.samples<0||!Array.isArray(d.windows)||!/^[a-f0-9]{64}$/.test(d.sha256))throw Error("Manifiesto ATL08 inválido");
 return {...d,sql:base+code+"-ATL08_V7.sqlite"};
}
