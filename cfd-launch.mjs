import {CFDZip} from './cfd-archive.mjs';
export const parks=[
 {id:'PA-BIOMUSEO-01',name:'BioMuseo',run:50494309206,artifact:17312452469,model:'dd1078bf-9088-42ac-b428-cc8d1f486e7a',states:177,bytes:656674533},
 {id:'PA-ANCON-01',name:'Cerro Ancón',run:50494309206,artifact:17313140233,model:'2c36edb3-628e-4d8a-abe0-74447aee121a',states:219,bytes:5193975882},
 {id:'PA-PNM-01',name:'Parque Natural Metropolitano',run:50494412465,artifact:17313790264,model:'0a25b998-1dd9-4f68-865d-db69ad5ab910',states:222,bytes:12130273539}
];
const base='https://github.com/CarlosVargasM/DeltaX-EarthEngine/actions/runs/';
export async function loadArchive(file){
 const zip=await CFDZip.open(file);
 const selection=JSON.parse(await zip.text(zip.locate('archive-selection.json')));
 const response=await fetch('https://raw.githubusercontent.com/CarlosVargasM/DeltaX-MRV/main/engine/DeltaX-Master-Cooperatives.json');
 if(!response.ok)throw Error('Maestro central no disponible');
 const rows=(await response.json()).filter(r=>r.id===selection.territory);
 if(rows.length!==1||!selection.model_run_id||!Number.isSafeInteger(selection.expected_frames)||selection.expected_frames<1||!Number.isFinite(selection.dx_m)||selection.dx_m<=0||!Number.isFinite(selection.dz_m)||selection.dz_m<=0)throw Error('Territorio o metadatos CFD inválidos');
 const park={id:selection.territory,name:rows[0].name||selection.territory,model:selection.model_run_id,states:selection.expected_frames};
 const htmlPath=zip.locate('replay.html'),html=await zip.text(htmlPath);
 const marker='<script id="data" type="application/json">',start=html.indexOf(marker);
 if(start<0)throw Error('Faltan los datos CFD');
 const end=html.indexOf('</script>',start+marker.length);
 if(end<0)throw Error('Datos CFD incompletos');
 // Never execute HTML from an archive: extract its JSON, then render it
 // with the version-controlled, trusted Territory3D viewer.
 const data=JSON.parse(html.slice(start+marker.length,end)),N=data.nx*data.ny,M=N*data.nz;
 if(!Number.isSafeInteger(N)||N<=0||!Number.isSafeInteger(M)||M<=0||data.meta?.territory!==park.id||data.dx!==selection.dx_m||data.dz!==selection.dz_m||data.streamed!==true||data.frames?.length!==park.states||data.bed?.length!==N||data.inside?.length!==N||data.mask?.length!==M||data.geo?.lat?.length!==N||data.geo?.lon?.length!==N||!data.native?.vertices?.length||!data.native?.faces?.length)throw Error('Geometría, campos o número de estados incompatibles');
 if(data.frames[0].t!==0||(Number.isFinite(selection.duration_s)&&Math.abs(data.frames.at(-1).t-selection.duration_s)>1e-8))throw Error('Secuencia temporal incompleta');
 const prefix=htmlPath.slice(0,-'replay.html'.length),members=new Map();
 data.frames.forEach((entry,i)=>{
  const expected='replay_frames/frame_'+String(i).padStart(6,'0')+'.f64.gz';
  if(entry.url!==expected||entry.format!=='f64le-v1'||!Number.isFinite(entry.t)||(i&&entry.t<=data.frames[i-1].t)||!zip.entries.has(prefix+expected))throw Error('Estado CFD faltante o inválido: '+i);
  members.set(expected,prefix+expected)
 });
 return {park,data,selection,async read(url){if(!members.has(url))throw Error('Estado no registrado');return zip.response(members.get(url))}}
}
if(typeof document!=='undefined'){
 const $=id=>document.getElementById(id);let lang='es',active=null,generation=0;
 const tr=(es,en)=>lang==='es'?es:en;
 function renderParks(){
  $('parks').replaceChildren(...parks.map(p=>{
   const card=document.createElement('article');card.className='park';
   const title=document.createElement('strong');title.textContent=p.name;
   const detail=document.createElement('small');detail.textContent=p.states+' '+tr('estados','states')+' · 10 × 10 × 3,75 m';
   const size=document.createElement('small');size.textContent=(p.bytes/1e9).toFixed(2)+' GB';
   const a=document.createElement('a');a.textContent=tr('Descargar ZIP original','Download original ZIP');a.href=base+p.run+'/artifacts/'+p.artifact;a.target='_blank';a.rel='noopener';
   card.append(title,detail,size,a);return card
  }))
 }
 $('lang').onclick=()=>{lang=lang==='es'?'en':'es';document.documentElement.lang=lang;$('lang').textContent=lang==='es'?'EN':'ES';for(const el of document.querySelectorAll('[data-es]'))el.textContent=el.dataset[lang];renderParks()};
 renderParks();
 window.deltaXReadArchiveFrame=async url=>{if(!active)throw Error('No archive open');return active.read(url)};
 $('archive').addEventListener('change',async e=>{
  const file=e.target.files?.[0];if(!file)return;
  const attempt=++generation;$('status').className='status';$('status').textContent=tr('Leyendo índice ZIP…','Reading ZIP index…');
  try{
   const archive=await loadArchive(file);
   const templateResponse=await fetch('./cfd-view.template.html');if(!templateResponse.ok)throw Error('Viewer template unavailable');
   const template=await templateResponse.text();if(template.split('__CFD_DATA__').length!==2)throw Error('Invalid viewer template');
   if(attempt!==generation)return;
   active=archive;
   const json=JSON.stringify(archive.data).replace(/</g,'\\u003c');
   $('frame').srcdoc=template.replace('__CFD_DATA__',json);
   $('selected').textContent=archive.park.name+' · '+archive.park.states+' '+tr('estados','states');
   $('viewer').classList.add('active');$('status').textContent=tr('Archivo cargado; los estados se leen bajo demanda.','Archive loaded; states are read on demand.');
  }catch(err){if(attempt===generation){$('status').className='status error';$('status').textContent=String(err.message||err)}}
  finally{e.target.value=''}
 });
 $('close').onclick=()=>{generation++;$('frame').srcdoc='';$('viewer').classList.remove('active');active=null}
}
