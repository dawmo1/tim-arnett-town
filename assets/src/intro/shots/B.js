await need('Supercar'); await need('Police car'); await need('Police SUV'); await hr(20.7); await ev(`window.__a=__mk('Supercar',0xc01818,167,330,Math.PI); window.__b=__mk('Police car',0xffffff,167,345,Math.PI); window.__c=__mk('Police SUV',0xffffff,166,355,Math.PI); __b.sirenOn=__c.sirenOn=true; 1`); await p.waitForTimeout(3000);
await film('B',40,`(()=>{${lookHead} const pos=(i)=>{const s=Math.max(-.7,i/30), P=Math.PI, z=326-26*s; return {s,z,a:[166.9+1.3*Math.sin(s*3.4),z,P+.2*Math.cos(s*3.4)],b:[169.0+.4*Math.sin(s*3+1),z+9-s*2,P+.03],c:[164.6+.5*Math.sin(s*2),z+11.5-s*1.2,P-.04]};};
 const next=(v,q)=>{v.x=q[0];v.z=q[1];v.h=q[2];v.y=W.groundHeight(q[0],q[1]);v.speed=v.vx=v.vz=0;}, now=(v,q)=>{v.mesh.position.set(q[0],W.groundHeight(q[0],q[1]),q[1]);v.mesh.rotation.y=q[2];v.mesh.updateMatrixWorld(true);};
 return (i)=>{ for(const v of [...vehicles]) if(v.mode==='traffic'&&Math.abs(v.x-166.9)<8&&v.z>225&&v.z<370){v.mesh.visible=false;}
 const q=pos(i), n=pos(i+1); now(__a,q.a);now(__b,q.b);now(__c,q.c); next(__a,n.a);next(__b,n.b);next(__c,n.c);
 const s=q.s, z=q.z, cz=z+19.5-s*3; L([167.0-.3*s,G(167,cz)+1.7-.5*s,cz],[166.7,G(167,z)+2.4,z-6],54);}})()`,14);
