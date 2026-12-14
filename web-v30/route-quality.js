/* Solo modifica el dibujo. Los puntos originales se conservan en el respaldo. */
(function(){
 const distance=(a,b)=>{const r=x=>x*Math.PI/180,v=Math.sin(r(b[0]-a[0])/2)**2+Math.cos(r(a[0]))*Math.cos(r(b[0]))*Math.sin(r(b[1]-a[1])/2)**2;return 12742000*Math.atan2(Math.sqrt(Math.min(1,v)),Math.sqrt(Math.max(0,1-v)));};
 const timestamp=p=>{const raw=p.t??p.capturado_en??p.fecha;let t=Number(raw);if(!Number.isFinite(t))t=Date.parse(raw)/1000;return t>1e11?t/1000:t;};
 function split(points){
  const rows=points.map(p=>({xy:[Number(p.la??p.latitud??p.lat),Number(p.lo??p.longitud??p.lng)],t:timestamp(p),accuracy:Number(p.accuracy??p.precision_m??p.precision??0)})).sort((a,b)=>Number.isFinite(a.t)&&Number.isFinite(b.t)?a.t-b.t:0);
  const spike=new Set();for(let i=1;i<rows.length-1;i++){const a=rows[i-1],b=rows[i],c=rows[i+1],ab=distance(a.xy,b.xy),bc=distance(b.xy,c.xy),ac=distance(a.xy,c.xy),dt1=b.t-a.t,dt2=c.t-b.t;if(dt1>0&&dt2>0&&dt1+dt2<=180&&ab>100&&bc>100&&ab/dt1>55&&bc/dt2>55&&ac<100)spike.add(i);}
  const segments=[],samples=[];let current=[],previous=null,omitted=0,gaps=0;
  const close=()=>{if(current.length)segments.push(current);current=[];previous=null;};
  rows.forEach((p,i)=>{if(spike.has(i)){omitted++;return;}if(!p.xy.every(Number.isFinite)||Math.abs(p.xy[0])>90||Math.abs(p.xy[1])>180||p.accuracy>60){omitted++;close();gaps++;return;}
   if(previous){const dt=p.t-previous.t,d=distance(previous.xy,p.xy);if(Number.isFinite(dt)&&(dt>180||(d>100&&(dt<=0||d/dt>55)))){close();gaps++;}}
   current.push(p.xy);samples.push(p);previous=p;
  });close();return {segments,samples,omitted,gaps};
 }
 window.DoctorRouteQuality={split,distance};
})();
