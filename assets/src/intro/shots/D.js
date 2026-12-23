// (the clock runs, so the river moves; a slow camera: a fast one makes the ripples strobe)
await hr(20.8); await ev(`adm.clockFrozen=null; 1`); await ev(`import('/src/city/water.js').then(m=>{m.setWaterQuality('ultra');return 1})`);
await film('D',34,`(()=>{${lookHead} return (i)=>{const k=i/34; L(mix([598,8.2,561],[591,8.9,556],k),mix([510.5,13.4,500],[510,13.8,500],k),46);}})()`,30);
