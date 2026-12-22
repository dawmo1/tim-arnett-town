// node assets/src/people/slim.mjs assets/models/people.glb: leaves the skeleton (the 'body' mesh carries it) and the held props
// (acc_*) of a people.glb fresh out of people.py; hair, hats, clothes and body shapes come from folk.bin. Then pack-glb.mjs.
import fs from 'fs'; import { readGlb, writeGlb } from '../../../tools/glb-lib.mjs';
const f=process.argv[2], {json:j,bin}=readGlb(fs.readFileSync(f));
for(const n of j.nodes) if(n.mesh!=null && !n.name.startsWith('acc_') && n.name!=='body'){ delete n.mesh; delete n.skin; n.gone=1; }
for(const n of j.nodes) if(n.children) n.children=n.children.filter(c=>!j.nodes[c].gone);
for(const s of j.scenes) s.nodes=s.nodes.filter(c=>!j.nodes[c].gone);
const keepN=j.nodes.map((n,i)=>n.gone?-1:i).filter(i=>i>=0), nm=new Map(keepN.map((o,i)=>[o,i])); j.nodes=keepN.map(i=>j.nodes[i]);
for(const n of j.nodes) if(n.children){n.children=n.children.map(c=>nm.get(c)); if(!n.children.length) delete n.children;} for(const s of j.scenes) s.nodes=s.nodes.map(c=>nm.get(c)); for(const s of j.skins){s.joints=s.joints.map(c=>nm.get(c)); if(s.skeleton!=null)s.skeleton=nm.get(s.skeleton);}
if(j.animations?.length) console.log('animations',j.animations.length); delete j.animations;
const ms=[...new Set(j.nodes.filter(n=>n.mesh!=null).map(n=>n.mesh))], mm=new Map(ms.map((o,i)=>[o,i])); j.meshes=ms.map(i=>j.meshes[i]); for(const n of j.nodes) if(n.mesh!=null)n.mesh=mm.get(n.mesh);
for(const m of j.meshes){delete m.weights; for(const p of m.primitives) delete p.targets; if(m.extras) delete m.extras.targetNames;}
const used=new Set(); for(const m of j.meshes)for(const p of m.primitives){used.add(p.indices);for(const k in p.attributes)used.add(p.attributes[k]);} for(const s of j.skins) used.add(s.inverseBindMatrices); used.delete(undefined);
const al=[...used], am=new Map(al.map((o,i)=>[o,i])), acc=al.map(i=>j.accessors[i]); for(const m of j.meshes)for(const p of m.primitives){if(p.indices!=null)p.indices=am.get(p.indices);for(const k in p.attributes)p.attributes[k]=am.get(p.attributes[k]);} for(const s of j.skins)s.inverseBindMatrices=am.get(s.inverseBindMatrices);
const vl=[...new Set(acc.map(a=>a.bufferView))], vm=new Map(vl.map((o,i)=>[o,i])), parts=[]; let off=0; const V=vl.map(i=>{const v={...j.bufferViews[i]},d=Buffer.from(bin.subarray(v.byteOffset||0,(v.byteOffset||0)+v.byteLength)); v.byteOffset=off; parts.push(d); off+=d.length; const p=(4-off%4)%4; if(p){parts.push(Buffer.alloc(p));off+=p;} return v;});
acc.forEach(a=>a.bufferView=vm.get(a.bufferView)); if(j.images) console.log('images',j.images.length); j.accessors=acc;j.bufferViews=V; const out=Buffer.concat(parts); j.buffers=[{byteLength:out.length}]; fs.writeFileSync(f,writeGlb(j,out)); console.log(j.nodes.length,j.meshes.length,out.length);
