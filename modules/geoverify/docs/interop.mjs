import {analyze} from './engine.mjs';
const NS='http://www.opengis.net/kml/2.2';
const encoder=new TextEncoder(), decoder=new TextDecoder('utf-8',{fatal:true});
const fail=(m)=>{throw Error(m)};
const kids=(node,name)=>Array.from(node.children).filter(n=>n.localName===name&&n.namespaceURI===NS);
function one(node,name){const a=kids(node,name);if(a.length!==1)fail('Invalid KML '+name);return a[0]}
function ring(node){const s=one(one(node,'LinearRing'),'coordinates').textContent.trim();if(!s)fail('Empty ring');return s.split(/\s+/).map(tuple=>{const a=tuple.split(',');if(a.length<2||a.length>3||a.some(x=>!x.trim()||!Number.isFinite(Number(x))))fail('Invalid coordinates');return a.map(Number)})}
function polygon(node){return [ring(one(node,'outerBoundaryIs')),...kids(node,'innerBoundaryIs').map(ring)]}
export function readKml(text,Parser=globalThis.DOMParser){
 if(typeof text!=='string'||/<!DOCTYPE|<!ENTITY/i.test(text)||!Parser)fail('Invalid or unsupported XML');
 const doc=new Parser().parseFromString(text,'application/xml'),root=doc.documentElement;
 if(root.localName!=='kml'||root.namespaceURI!==NS||doc.getElementsByTagName('parsererror').length)fail('Invalid KML');
 if(root.getElementsByTagNameNS(NS,'NetworkLink').length)fail('NetworkLink unsupported');
 const features=[];const marks=Array.from(root.getElementsByTagNameNS(NS,'Placemark'));
 if(!marks.length)fail('No supported placemarks');
 for(const mark of marks){
  const geom=Array.from(mark.children).filter(n=>n.namespaceURI===NS&&['Point','LineString','Polygon','MultiGeometry','Model','LinearRing'].includes(n.localName));
  if(geom.length!==1||!['Polygon','MultiGeometry'].includes(geom[0].localName))fail('Only polygon placemarks supported');
  const g=geom[0];let geometry;
  if(g.localName==='Polygon')geometry={type:'Polygon',coordinates:polygon(g)};
  else{const parts=Array.from(g.children);if(!parts.length||parts.some(p=>p.localName!=='Polygon'||p.namespaceURI!==NS))fail('Only polygon MultiGeometry supported');geometry={type:'MultiPolygon',coordinates:parts.map(polygon)}}
  features.push({type:'Feature',properties:{},geometry});
 }
 return {type:'FeatureCollection',features};
}
const boundary=(tag,r)=>'<'+tag+'><LinearRing><coordinates>'+r.map(p=>p.join(',')).join(' ')+'</coordinates></LinearRing></'+tag+'>';
const poly=r=>'<Polygon>'+boundary('outerBoundaryIs',r[0])+r.slice(1).map(x=>boundary('innerBoundaryIs',x)).join('')+'</Polygon>';
export function validPolygons(input){return analyze(input).features.filter(f=>f.valid&&['Polygon','MultiPolygon'].includes(f.type)).map(f=>({type:'Feature',properties:{},geometry:{type:f.type,coordinates:f.coordinates}}))}
export function writeKml(input){const f=validPolygons(input);if(!f.length)fail('No valid polygons');return '<?xml version="1.0" encoding="UTF-8"?><kml xmlns="'+NS+'"><Document>'+f.map((x,i)=>'<Placemark><name>Polygon '+(i+1)+'</name>'+(x.geometry.type==='Polygon'?poly(x.geometry.coordinates):'<MultiGeometry>'+x.geometry.coordinates.map(poly).join('')+'</MultiGeometry>')+'</Placemark>').join('')+'</Document></kml>'}
export function crc32(bytes){let c=0xffffffff;for(const b of bytes){c^=b;for(let i=0;i<8;i++)c=(c>>>1)^((c&1)?0xedb88320:0)}return (c^0xffffffff)>>>0}
export function writeKmz(text){
 const data=encoder.encode(text),name=encoder.encode('doc.kml');if(data.length>0xffffffff-128)fail('ZIP32 size exceeded');
 const local=30+name.length+data.length,central=46+name.length,out=new Uint8Array(local+central+22),v=new DataView(out.buffer);
 const u16=(p,x)=>v.setUint16(p,x,true),u32=(p,x)=>v.setUint32(p,x,true),crc=crc32(data);
 u32(0,0x04034b50);u16(4,20);u32(14,crc);u32(18,data.length);u32(22,data.length);u16(26,name.length);out.set(name,30);out.set(data,30+name.length);
 u32(local,0x02014b50);u16(local+4,20);u16(local+6,20);u32(local+16,crc);u32(local+20,data.length);u32(local+24,data.length);u16(local+28,name.length);out.set(name,local+46);
 const end=local+central;u32(end,0x06054b50);u16(end+8,1);u16(end+10,1);u32(end+12,central);u32(end+16,local);return out;
}
export async function readKmz(input){
 const b=input instanceof Uint8Array?input:new Uint8Array(input);if(b.length<22)fail('Invalid KMZ size');const v=new DataView(b.buffer,b.byteOffset,b.byteLength);
 const u16=p=>v.getUint16(p,true),u32=p=>v.getUint32(p,true);let end=-1;
 for(let i=b.length-22;i>=Math.max(0,b.length-65557);i--)if(u32(i)===0x06054b50&&i+22+u16(i+20)===b.length){end=i;break}
 if(end<0||u16(end+4)||u16(end+6)||u16(end+8)!==u16(end+10))fail('Invalid ZIP directory');
 const count=u16(end+10),size=u32(end+12),start=u32(end+16);if(!count||count>200||start+size!==end)fail('ZIP directory limits');
 let p=start,entries=[];
 for(let i=0;i<count;i++){
  if(p+46>end||u32(p)!==0x02014b50)fail('Invalid ZIP entry');const flag=u16(p+8),method=u16(p+10),crc=u32(p+16),compressed=u32(p+20),length=u32(p+24),n=u16(p+28),extra=u16(p+30),comment=u16(p+32),offset=u32(p+42);
  const next=p+46+n+extra+comment;if(next>end||u16(p+34))fail('Invalid ZIP entry');
  const name=decoder.decode(b.subarray(p+46,p+46+n));if(/\.kml$/i.test(name))entries.push({name,flag,method,crc,compressed,length,offset});p=next;
 }
 if(p!==end||entries.length!==1)fail('KMZ must contain exactly one KML');
 const e=entries[0],o=e.offset;if(e.flag&~0x080e||![0,8].includes(e.method)||o+30>start||u32(o)!==0x04034b50||u16(o+6)!==e.flag||u16(o+8)!==e.method)fail('Unsupported ZIP entry');
 const n=u16(o+26),x=u16(o+28),dataStart=o+30+n+x;if(dataStart+e.compressed>start||decoder.decode(b.subarray(o+30,o+30+n))!==e.name)fail('Invalid ZIP data');
 let data=b.subarray(dataStart,dataStart+e.compressed);
 if(e.method===8){
  if(!globalThis.DecompressionStream)fail('DEFLATE not supported');
  const reader=new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader(),parts=[];let total=0;
  try{for(;;){const {done,value}=await reader.read();if(done)break;total+=value.length;if(total>e.length)fail('Expanded KML too large');parts.push(value)}}finally{await reader.cancel().catch(()=>{})}
  data=new Uint8Array(total);let off=0;for(const part of parts){data.set(part,off);off+=part.length}
 }
 if(data.length!==e.length||crc32(data)!==e.crc)fail('Invalid KML checksum');return decoder.decode(data);
}
