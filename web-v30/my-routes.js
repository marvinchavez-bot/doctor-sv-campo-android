/* Consulta propia de planificación; no modifica las marcaciones ni el GPS. */
(function(){
 const D=window.DoctorDirect,E=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const views=new Set(['home','personalDashboard','miDashboard','sitios']);
 const eligible=()=>state?.user&&['visitador','supervisor'].includes(state.user.accessRole||state.user.role)&&views.has(view);
 let result=null,session='',loaded=0,pending=null,selected='hoy';
 const services={Farmacia:'Farmacia',Laboratorio:'Laboratorio',Imagenes:'Imágenes',PROC:'Procedimientos',ISBM:'ISBM'};
 function dateNow(){return new Intl.DateTimeFormat('en-CA',{timeZone:'America/El_Salvador',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());}
 function renderCard(){
  if(!eligible())return;let host=document.getElementById('my-routes-plan');if(!host){host=document.createElement('section');host.id='my-routes-plan';host.className='card v30-panel';document.getElementById('content')?.append(host);}if(!result){host.innerHTML='<h2>Mis rutas · Hoy y mañana</h2><p role="status">Cargando los sitios asignados…</p>';return;}
  const date=result[selected],rows=(result.filas||[]).filter(s=>s.fecha===date),count=day=>(result.filas||[]).filter(s=>s.fecha===result[day]).length;
  host.innerHTML='<h2>Mis rutas · Hoy y mañana</h2><div class="row"><button type="button" data-my-route-day="hoy" aria-pressed="'+(selected==='hoy')+'">Hoy · '+count('hoy')+' sitios</button><button type="button" data-my-route-day="manana" aria-pressed="'+(selected==='manana')+'">Mañana · '+count('manana')+' sitios</button><button type="button" class="outline" data-my-route-refresh>Actualizar rutas</button></div><p><strong>'+E(date)+'</strong> · '+rows.length+' sitios asignados'+(selected==='manana'?' · Consulta para planificar el recorrido de mañana. Las visitas se registran en la fecha asignada.':'')+'</p>'+(result.limite_alcanzado?'<p role="status">Se muestran los primeros 2,000 sitios de hoy y mañana.</p>':'')+'<div class="v30-scroll">'+(rows.length?'<ol>'+rows.map(s=>{const la=Number(s.latitud),lo=Number(s.longitud),gps=s.latitud!=null&&s.longitud!=null&&Number.isFinite(la)&&Number.isFinite(lo)&&Math.abs(la)<=90&&Math.abs(lo)<=180;return '<li class="list-item"><strong>'+E(s.sitio_nombre)+'</strong><p>'+E(s.sitio_codigo||s.sitio_id)+' · '+E(services[s.servicio]||s.servicio)+' · '+E(s.departamento||s.departamento_id)+'</p>'+(s.direccion?'<p>'+E(s.direccion)+'</p>':'')+'<small>'+E(s.tipo_visita||'VISITA ORDINARIA')+'</small>'+(gps?'<p><a href="https://www.google.com/maps/dir/?api=1&amp;destination='+encodeURIComponent(la+','+lo)+'" target="_blank" rel="noopener noreferrer">Cómo llegar</a></p>':'')+'</li>';}).join('')+'</ol>':'<p>No tienes sitios asignados para '+(selected==='manana'?'mañana':'hoy')+'.</p>')+'</div>';
  for(const b of host.querySelectorAll('[data-my-route-day]'))b.onclick=e=>{e.preventDefault();e.stopPropagation();selected=b.dataset.myRouteDay;renderCard();};
  host.querySelector('[data-my-route-refresh]').onclick=e=>{e.preventDefault();e.stopPropagation();void load(true);};
 }
 async function load(force=false){
  if(!eligible())return;if(session!==token){session=token;result=null;loaded=0;selected='hoy';pending=null;}
  if(!force&&result&&Date.now()-loaded<90000&&result.hoy===dateNow()){renderCard();return;}renderCard();if(pending)return pending;
  const current=token;pending=D.rpc('doctor_rutas_personales_planificacion',{p_token:current}).then(r=>{if(token!==current||session!==current)return;result=r;loaded=Date.now();renderCard();}).catch(error=>{if(token!==current||!eligible())return;let host=document.getElementById('my-routes-plan');if(host){host.innerHTML='<h2>Mis rutas · Hoy y mañana</h2><p role="alert">'+E(error.message)+'</p><button type="button" data-my-route-retry>Reintentar</button>';host.querySelector('button').onclick=e=>{e.stopPropagation();void load(true);};}}).finally(()=>{if(session===current)pending=null;});return pending;
 }
 const before=render;render=function(...args){const value=before(...args);queueMicrotask(()=>{if(eligible())void load();});return value;};
 window.DoctorMyRoutes={refresh:()=>load(true)};
})();
