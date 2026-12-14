/* Rutas propias del marcador: una consulta por fecha, con caché de 90 segundos. */
(function(){
 const D=window.DoctorDirect,E=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/El_Salvador'}).format(new Date());
 const allowed=()=>state?.user&&['visitador','supervisor'].includes(state.user.accessRole||state.user.role);
 let date=today(),identity='',lastToday=today(),appliedState=null,appliedDate='',request=0;
 const cache=new Map(),pending=new Map();
 function controls(){
  if(!allowed()||view!=='sitios')return;const select=document.getElementById('site-select');if(!select)return;
  const card=select.closest('section.card')||select.parentElement;if(!card)return;
  let box=document.getElementById('marker-route-date');if(!box){box=document.createElement('div');box.id='marker-route-date';box.className='v30-panel';card.prepend(box);}
  if(!box.querySelector('input'))box.innerHTML='<div class="row"><label>Fecha de la ruta<input id="marker-date-input" type="date" required></label><button type="button" class="outline" data-marker-today>Hoy</button><button type="button" class="outline" data-marker-tomorrow>Mañana</button><button type="button" class="outline" data-marker-refresh>Actualizar sitios</button></div><p id="marker-date-status" role="status"></p>';
  box.querySelector('input').value=date;
  const status=box.querySelector('[role="status"]');if(!status.dataset.error)status.textContent=date===today()?'Selecciona uno de los sitios de tu ruta de hoy para marcar con GPS.':'Consulta y selecciona los destinos de esta fecha. La visita se marca el día asignado.';
 }
 function apply(result){
  const groups=new Map();for(const row of result.filas||[]){const id=String(row.ruta_id);if(!groups.has(id))groups.set(id,{ID:id,Fecha:result.fecha,Empleado_ID:result.personal_id,Supervisor:row.supervisor_nombre||row.supervisor_id||'',sites:[]});groups.get(id).sites.push({id:String(row.ruta_sitio_id),key:row.servicio+':'+row.sitio_id,branchId:row.sitio_id,code:row.sitio_codigo||row.sitio_id,type:row.servicio,name:row.sitio_nombre,address:row.direccion,department:row.departamento||row.departamento_id,phone:row.telefono,visited:!!row.visitado_en});}
  state.routes=[...(state.routes||[]).filter(r=>r.Fecha!==result.fecha),...groups.values()];state.today=result.hoy;appliedState=state;appliedDate=result.fecha;
 }
 async function load(force=false){
  if(!allowed()||view!=='sitios'||!token)return;
  if(identity!==token){identity=token;cache.clear();pending.clear();date=today();appliedState=null;request++;}
  const currentToday=today();if(date===lastToday&&lastToday!==currentToday)date=currentToday;lastToday=currentToday;
  controls();const session=token,selected=date,key=session+'|'+selected,hit=cache.get(key);
  if(!force&&hit&&Date.now()-hit.at<90000){if(appliedState!==state||appliedDate!==selected){apply(hit.data);render();}return;}
  if(pending.has(key))return pending.get(key);
  const serial=++request,status=document.getElementById('marker-date-status');const select=document.getElementById('site-select');if(select)select.disabled=true;if(status){status.dataset.error='';status.textContent='Actualizando sitios asignados…';}
  const job=D.rpc('doctor_rutas_personales_fecha',{p_token:session,p_fecha:selected}).then(result=>{
   if(token!==session)return;cache.set(key,{at:Date.now(),data:result});
   if(view!=='sitios'||date!==selected)return;apply(result);render();
  }).catch(error=>{if(token!==session||date!==selected||view!=='sitios')return;const control=document.getElementById('site-select');if(control){control.innerHTML='<option value="">No se pudieron cargar los sitios</option>';control.disabled=true;}const target=document.getElementById('marker-date-status');if(target){target.dataset.error='true';target.textContent='No se pudieron cargar los sitios: '+error.message;}}).finally(()=>pending.delete(key));pending.set(key,job);return job;
 }
 const beforePending=pendingSites;
 pendingSites=function(){if(!allowed())return beforePending();const selected=view==='sitios'?date:today(),done=new Set((state.visits||[]).map(v=>v.Ruta_ID+':'+v.Sitio_ID));return(state.routes||[]).filter(r=>r.Fecha===selected&&!['ELIMINADA','CANCELADA'].includes(r.Estado)).flatMap(r=>(r.sites||[]).filter(s=>!s.visited&&!done.has(r.ID+':'+s.id)).map(s=>({route:r,site:s})));};
 const beforeSites=sitesView;
 sitesView=function(...args){let html=beforeSites(...args);if(allowed())for(const x of pendingSites()){const old=E(x.site.name),label=E((x.site.code?x.site.code+' · ':'')+x.site.name);html=html.replace(' · '+old+' · ',' · '+label+' · ');}return html;};
 const beforeModal=siteModal;
 siteModal=function(value){if(allowed()&&value){const[rid,sid]=String(value).split('|'),r=(state.routes||[]).find(r=>r.ID===rid),s=r?.sites.find(s=>s.id===sid);if(r&&s&&r.Fecha!==today()){showModal((s.code?s.code+' · ':'')+s.name,'<dl class="key-values"><dt>Fecha de ruta</dt><dd>'+E(r.Fecha)+'</dd><dt>Servicio</dt><dd>'+E(s.type)+'</dd><dt>Departamento</dt><dd>'+E(s.department)+'</dd><dt>Dirección</dt><dd>'+E(s.address)+'</dd><dt>Supervisor</dt><dd>'+E(r.Supervisor)+'</dd></dl><p>Podrás registrar esta visita con GPS en la fecha asignada.</p><button type="button" class="outline" data-cmd="close">Cerrar</button>');return;}}return beforeModal(value);};
 const beforeRender=render;render=function(...args){const r=beforeRender(...args);queueMicrotask(()=>void load());return r;};
 document.addEventListener('change',e=>{if(e.target.id!=='marker-date-input'||!allowed())return;if(!/^\d{4}-\d{2}-\d{2}$/.test(e.target.value))return;date=e.target.value;appliedDate='';void load();});
 document.addEventListener('click',e=>{const b=e.target.closest('[data-marker-today],[data-marker-tomorrow],[data-marker-refresh]');if(!b||!allowed())return;e.preventDefault();if(b.hasAttribute('data-marker-today'))date=today();else if(b.hasAttribute('data-marker-tomorrow')){const d=new Date(today()+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+1);date=d.toISOString().slice(0,10);}appliedDate='';void load(true);});
 const beforeApi=api;api=async function(action,data={}){const result=await beforeApi(action,data);if(action==='visit'){cache.clear();appliedState=null;if(view==='sitios')void load(true);}return result;};
 window.addEventListener('focus',()=>void load());
})();
