/* La presentación conserva los puntos originales y distingue intervalos sin captura. */
(function(){
 const number=v=>v==null||String(v).trim()===''?NaN:Number(v);
 const distance=(a,b)=>{const r=x=>x*Math.PI/180,v=Math.sin(r(b[0]-a[0])/2)**2+Math.cos(r(a[0]))*Math.cos(r(b[0]))*Math.sin(r(b[1]-a[1])/2)**2;return 12742000*Math.atan2(Math.sqrt(Math.min(1,v)),Math.sqrt(Math.max(0,1-v)));};
 const timestamp=p=>{const raw=p.t??p.capturado_en??p.fecha;let t=number(raw);if(!Number.isFinite(t))t=Date.parse(raw)/1000;return t>1e11?t/1000:t;};
 function split(points,sessions=[]){
  const windows=sessions.map(s=>({id:String(s.id),start:Date.parse(s.inicio)/1000,end:s.fin?Date.parse(s.fin)/1000:Infinity})).filter(s=>Number.isFinite(s.start)).sort((a,b)=>b.start-a.start);
  const rows=points.map(p=>{const t=timestamp(p),explicit=p.sesion_id??p.session_id;return {xy:[number(p.la??p.latitud??p.lat),number(p.lo??p.longitud??p.lng)],t,accuracy:Number(p.accuracy??p.precision_m??p.precision??0),source:p.source||'GPS',sid:explicit!=null?String(explicit):windows.find(s=>t>=s.start&&t<=s.end)?.id??null};}).sort((a,b)=>(Number.isFinite(a.t)?a.t:Infinity)-(Number.isFinite(b.t)?b.t:Infinity));
  const spike=new Set();for(let i=1;i<rows.length-1;i++){const a=rows[i-1],b=rows[i],c=rows[i+1],ab=distance(a.xy,b.xy),bc=distance(b.xy,c.xy),ac=distance(a.xy,c.xy),dt1=b.t-a.t,dt2=c.t-b.t;if(a.sid===b.sid&&b.sid===c.sid&&dt1>0&&dt2>0&&dt1+dt2<=180&&ab>100&&bc>100&&ab/dt1>55&&bc/dt2>55&&ac<100)spike.add(i);}
  const segments=[],samples=[],links=[];let current=[],previous=null,omitted=0,gaps=0,barrier=false,duplicates=0;
  const close=()=>{if(current.length)segments.push(current);current=[];};
  rows.forEach((p,i)=>{
   if(spike.has(i)){omitted++;close();barrier=true;return;}
   if(!p.xy.every(Number.isFinite)||Math.abs(p.xy[0])>90||Math.abs(p.xy[1])>180||!Number.isFinite(p.accuracy)||p.accuracy<0||p.accuracy>60){omitted++;close();barrier=true;return;}
   if(!Number.isFinite(p.t)){samples.push(p);close();previous=null;barrier=true;return;}
   if(previous){const dt=p.t-previous.t,d=distance(previous.xy,p.xy);if(dt===0&&d<1&&p.sid===previous.sid){duplicates++;return;}
    const sameSession=p.sid===previous.sid&&(!windows.length||p.sid!==null);
    if(!sameSession||dt<=0||(d>100&&d/dt>55)){close();gaps++;}
    else {const kind=barrier||dt>180||p.source==='MARCACION'||previous.source==='MARCACION'?'gap':'recorded';links.push({a:previous,b:p,kind,seconds:dt});if(kind==='gap'){close();gaps++;}}
   }
   current.push(p.xy);samples.push(p);previous=p;barrier=false;
  });close();return {segments,samples,links,omitted,gaps,duplicates};
 }
 window.DoctorRouteQuality={split,distance,timestamp};
})();
