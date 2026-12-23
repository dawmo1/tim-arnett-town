await hr(18.1); await p.evaluate(()=>{ window.__cam=window.__ev(`()=>{camera.position.set(5700,9,650);camera.lookAt(5490,28,425);camera.updateMatrixWorld();}`); }); await p.waitForTimeout(6000);
await film('A',50,`(()=>{${lookHead} return (i)=>{const k=i/50; L(mix([5690,7,640],[5622,13,556],k),mix([5490,30,425],[5492,24,430],k),48);}})()`,12);
