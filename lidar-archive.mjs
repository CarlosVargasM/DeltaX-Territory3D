// Read the central EarthEngine public-parks projection; never acquire from NASA.
export const LIDAR_ARCHIVE="https://raw.githubusercontent.com/CarlosVargasM/DeltaX-EarthEngine/shared-satellite-archive/data/lidar-panama.json";
const MASTER="https://raw.githubusercontent.com/CarlosVargasM/DeltaX-MRV/main/engine/DeltaX-Master-Cooperatives.json";
const PRODUCTS=["ATL08_V7"];
export async function loadNativeLidar(fetcher=fetch){
 const r=await fetcher(LIDAR_ARCHIVE,{redirect:"error"});
 if(r.status===404)return null;
 if(!r.ok)throw Error("Archivo LiDAR EarthEngine HTTP "+r.status);
 const d=await r.json();
 if(d.source!=="DeltaX-EarthEngine"||d.original_source!=="NASA Earthdata"||d.kind!=="native_lidar_map_projection"||d.type!=="FeatureCollection"||!Array.isArray(d.features))throw Error("Origen LiDAR no autorizado");
 const master=await fetcher(MASTER);
 if(!master.ok)throw Error("Maestro central HTTP "+master.status);
 const rows=await master.json(),ids=rows.map(r=>r?.id).filter(Boolean);
 const authorized=new Set(ids.filter(id=>ids.indexOf(id)===ids.lastIndexOf(id)));
 const features=[],excluded=[];
 for(const f of d.features){
  const xy=f.geometry?.coordinates,a=f.properties;
  if(f.geometry?.type!=="Point"||!Array.isArray(xy)||xy.length!==2||!xy.every(Number.isFinite)||Math.abs(xy[0])>180||Math.abs(xy[1])>90||!authorized.has(a?.territory)||!d.territories?.[a?.territory]||!d.counts?.[a?.territory]?.[a?.product]||!PRODUCTS.includes(a?.product)){excluded.push(a?.territory??null);continue;}
  features.push(f);
 }
 return {...d,features,counts:Object.fromEntries(Object.entries(d.counts??{}).filter(([id])=>authorized.has(id))),excludedRecords:excluded.length};
}
export function lidarLabel(f){
 const a=f.properties;
 return [a.product,a.territory,a.subindex>=0?"Geosegmento 20 m":"Centro nativo",a.granule_start??"Fecha no informada",a.granule,a.beam].join(" · ");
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
