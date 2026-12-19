// ZIP and ZIP64 reader for browser-selected GitHub Actions artifacts.
// Only the requested member is read. No uploads, extraction or simulation.
const EOCD=0x06054b50,LOC=0x07064b50,ZIP64=0x06064b50,CENTRAL=0x02014b50,LOCAL=0x04034b50;
const asNumber=(v)=>{const n=Number(v);if(!Number.isSafeInteger(n)||n<0)throw Error('ZIP offset beyond browser safe integer range');return n};
const u16=(d,i)=>d.getUint16(i,true),u32=(d,i)=>d.getUint32(i,true),u64=(d,i)=>asNumber(d.getBigUint64(i,true));
const view=async(blob,a,b)=>{if(a<0||b>blob.size||a>b)throw Error('Invalid ZIP range');return new DataView(await blob.slice(a,b).arrayBuffer())};
const decoder=new TextDecoder('utf-8',{fatal:true});
const crcTable=Uint32Array.from({length:256},(_,i)=>{let c=i;for(let j=0;j<8;j++)c=c&1?0xedb88320^(c>>>1):c>>>1;return c>>>0});
export class CFDZip {
 constructor(file,entries){this.file=file;this.entries=entries}
 static async open(file){
  const start=Math.max(0,file.size-65557),tail=await view(file,start,file.size);
  let end=-1;for(let i=tail.byteLength-22;i>=0;i--)if(u32(tail,i)===EOCD&&i+22+u16(tail,i+20)===tail.byteLength){end=i;break}
  if(end<0)throw Error('ZIP end record missing');
  if(u16(tail,end+4)||u16(tail,end+6))throw Error('Multi-disk ZIP unsupported');
  let count=u16(tail,end+10),size=u32(tail,end+12),offset=u32(tail,end+16);
  const locatorAt=start+end-20;
  if(locatorAt>=0){
   const loc=await view(file,locatorAt,locatorAt+20);
   if(u32(loc,0)===LOC){if(u32(loc,4)||u32(loc,16)!==1)throw Error('Multi-disk ZIP64 unsupported');const at=u64(loc,8),z=await view(file,at,at+56);if(u32(z,0)!==ZIP64||u32(z,16)||u32(z,20))throw Error('Invalid ZIP64 end record');count=u64(z,32);size=u64(z,40);offset=u64(z,48)}
   else if(count===65535||size===0xffffffff||offset===0xffffffff)throw Error('ZIP64 locator missing');
  }
  const directory=await view(file,offset,offset+size),entries=new Map();
  let pos=0;
  for(let i=0;i<count;i++){
   if(pos+46>size||u32(directory,pos)!==CENTRAL)throw Error('Malformed ZIP central directory');
   const flags=u16(directory,pos+8),method=u16(directory,pos+10),crc=u32(directory,pos+16),nameLength=u16(directory,pos+28),extraLength=u16(directory,pos+30),commentLength=u16(directory,pos+32);
   let packed=u32(directory,pos+20),plain=u32(directory,pos+24),local=u32(directory,pos+42),disk=u16(directory,pos+34);
   const nameAt=pos+46,extraAt=nameAt+nameLength,endExtra=extraAt+extraLength,next=endExtra+commentLength;
   if(next>size)throw Error('Truncated ZIP central directory');
   const name=decoder.decode(new Uint8Array(directory.buffer,nameAt,nameLength));
   if(plain===0xffffffff||packed===0xffffffff||local===0xffffffff||disk===65535){
    let found=false;
    for(let q=extraAt;q+4<=endExtra;){const type=u16(directory,q),length=u16(directory,q+2),begin=q+4,stop=begin+length;if(stop>endExtra)throw Error('Truncated ZIP extra');
     if(type===1){let at=begin;const take64=()=>{if(at+8>stop)throw Error('ZIP64 field missing');const value=u64(directory,at);at+=8;return value};if(plain===0xffffffff)plain=take64();if(packed===0xffffffff)packed=take64();if(local===0xffffffff)local=take64();if(disk===65535){if(at+4>stop)throw Error('ZIP64 disk missing');disk=u32(directory,at)}found=true;break}
     q=stop
    }
    if(!found)throw Error('ZIP64 extra missing');
   }
   if(disk!==0||flags&1)throw Error('Split or encrypted ZIP unsupported');
   if(!name||name.startsWith('/')||name.includes('\\')||name.split('/').includes('..'))throw Error('Unsafe ZIP path');
   if(entries.has(name))throw Error('Duplicate ZIP member '+name);
   entries.set(name,{name,method,packed,plain,local,crc});pos=next
  }
  return new CFDZip(file,entries)
 }
 async response(name){
  const entry=this.entries.get(name);if(!entry)throw Error('Missing archive member: '+name);
  const d=await view(this.file,entry.local,entry.local+30);
  if(u32(d,0)!==LOCAL||u16(d,8)!==entry.method)throw Error('Invalid ZIP local header: '+name);
  const start=entry.local+30+u16(d,26)+u16(d,28);
  if(start+entry.packed>this.file.size)throw Error('Truncated ZIP member: '+name);
  let stream=this.file.slice(start,start+entry.packed).stream();
  if(entry.method===8)stream=stream.pipeThrough(new DecompressionStream('deflate-raw'));
  else if(entry.method!==0)throw Error('Unsupported ZIP compression '+entry.method);
  let crc=0xffffffff,bytes=0;
  stream=stream.pipeThrough(new TransformStream({transform(chunk,controller){bytes+=chunk.length;for(let i=0;i<chunk.length;i++)crc=crcTable[(crc^chunk[i])&255]^(crc>>>8);controller.enqueue(chunk)},flush(){if(bytes!==entry.plain||((crc^0xffffffff)>>>0)!==entry.crc)throw Error('ZIP integrity check failed: '+name)}}));
  return new Response(stream)
 }
 async text(name){return (await this.response(name)).text()}
 locate(name){const matches=[...this.entries.keys()].filter(p=>p===name||p.endsWith('/'+name));if(matches.length!==1)throw Error('Expected exactly one archive member '+name);return matches[0]}
}
