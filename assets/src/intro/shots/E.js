await need('Sedan'); await hr(20.6); await ev(`window.__a=__mk('Sedan',0x22262a,166.9,304,0.9); window.__b=__mk('SUV',0x5a1414,163.6,298,2.4); window.__d=0; 1`); await p.waitForTimeout(3000);
await ev(`me.x=166.9; me.z=318; me.h=0; camYaw=0; keys.add('KeyW'); 1`);
await film('E',46,`(()=>{${lookHead} return (i)=>{ camYaw=0; me.hp=100; keys.add('KeyW'); if(i<-1){me.x=166.9;me.z=318+(i+20)*.045;} for(const v of [...vehicles]) if(v.mode==='traffic'&&Math.abs(v.x-166.9)<9&&v.z>285&&v.z<345){v.mesh.visible=false;}
 if(i>=7&&!__d){__d=1; explodeVehicle(__a,1.6);} if(i>=13&&__d<2){__d=2; explodeVehicle(__b,1.1);} const c=[167.9,G(167,me.z+3)+1.05,me.z+3.3+i*.012]; L(c,[me.x-.1,me.y+1.45,me.z],50);}})()`,20);
