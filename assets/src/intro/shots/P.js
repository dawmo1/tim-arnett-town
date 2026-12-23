await hr(20.9); await p.evaluate(()=>{ window.__cam=window.__ev(`()=>{camera.position.set(5640,8,640);camera.lookAt(5497,30,430);camera.updateMatrixWorld();}`); }); await p.waitForTimeout(6000);
await film('P',1,`(()=>{${lookHead} return (i)=>{ L([5668,7,640],[5492,27,430],50);}})()`,8);
