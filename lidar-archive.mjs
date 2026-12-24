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
