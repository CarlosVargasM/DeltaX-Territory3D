// Every relief view must keep east clockwise from north; otherwise the territory is a mirror image.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {renderRelief} from '../relief.mjs';
const read=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8');
const cut=(text,start,end)=>{const i=text.indexOf(start),j=text.indexOf(end,i);assert.ok(i>=0&&j>i,start);return text.slice(i,j)};
// Screen y grows downwards, so a clockwise turn from north to east is positive.
const turn=([ox,oy],[ex,ey],[nx,ny])=>(nx-ox)*(ey-oy)-(ny-oy)*(ex-ox);
const angles=[-3,-1.05,-.58,0,.7,2.4];
const clockwise=(name,project)=>assert.ok(turn(project(0,0),project(1,0),project(0,1))>0,name+' is mirrored');

test('CFD viewer',()=>{
 const body=cut(read('cfd-view.template.html'),'function project(','\n');
 for(const yaw of angles)for(const pitch of [.06,.43,1.5])clockwise('cfd-view',new Function('Lx','Ly','W','H','panX','panY','nativeCenterX','nativeCenterY','scale','yaw','pitch',body+';return (x,y)=>project(x,y,0)')(2,2,0,0,0,0,0,0,1,yaw,pitch));
});
test('CFD viewer fits the terrain with the projection it draws',()=>{
 const html=read('cfd-view.template.html');
 assert.ok(cut(html,'function fitNative(){','\n}').includes('y=Ly/2-p[1]'));
});
test('terminal relief',()=>{
 const body=cut(read('terminal.mjs'),'const proj=p=>',';reliefHits=');
 for(const angle of angles)for(const top of [false,true]){const proj=new Function('a','s','scale','angle','top',body+';return proj')({w:0,h:0},{min:0},1,angle,top);clockwise('terminal',(x,y)=>proj({x,y,z:0}))}
});
test('CHMv2 canopy and terrain',()=>{
 const text=read('chmv2-view.mjs');
 const canopy=cut(text,'const project=',';\n'),terrain=cut(text,'terrain.map(',').sort(').slice('terrain.map('.length);
 for(const angle of angles)for(const code of [canopy.slice('const project='.length),terrain])clockwise('chmv2',(x,y)=>new Function('x0','x1','y0','y1','c','s','return '+code)(0,0,0,0,Math.cos(angle),Math.sin(angle))([x,y,0]));
});
test('field survey relief',()=>{
 const drawn=new Map(),context={fillStyle:'',fillRect(x,y,w){if(w===4)drawn.set(this.fillStyle,[x,y])},fillText(){}};
 // Cells far apart, so height only gives each one its own colour and does not bend the check.
 renderRelief({width:3000,height:3000,getContext:()=>context},[[0,0,1,0,0,0,0],[4000,0,1,0,0,0,.5],[0,4000,1,0,0,0,1]]);
 const [origin,east,north]=[...drawn].sort((a,b)=>parseFloat(b[0].slice(4))-parseFloat(a[0].slice(4))).map(v=>v[1]);
 assert.ok(turn(origin,east,north)>0,'relief is mirrored');
});
