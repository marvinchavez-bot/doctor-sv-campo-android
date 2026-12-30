/* Extensión del panel existente: transporte directo y vistas de Parte 4. */
(function(){
 const D=window.DoctorDirect;
 const E=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const role=()=>state?.user?.accessRole||state?.user?.role;
 const mapViews=new Set(['hubMap','hubTrack','adminTracking']);
 const canMonitorMaps=()=>['admin','monitoreo','gerencia'].includes(role()); const canTrackTeam=()=>canMonitorMaps()||role()==='supervisor';
 const adminAttendanceViews=new Set(['p4Marks','hubMarks','adminAttendance','horasJornada']);
 const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/El_Salvador'}).format(new Date());
 const cutoff=()=>window.DoctorWeb30?.dailyEnabled?today():new Intl.DateTimeFormat('sv-SE',{timeZone:'America/El_Salvador'}).format(new Date(Date.now()-7*86400000));
 const dateInput=v=>v?new Intl.DateTimeFormat('sv-SE',{timeZone:'America/El_Salvador',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false}).format(new Date(v)).replace(' ','T'):'';
 const formDate=v=>v?new Date(v+'-06:00').toISOString():null;
 const time=v=>v?new Date(v).toLocaleString('es-SV',{timeZone:'America/El_Salvador'}):'—';
 const steps=['INICIO_JORNADA','INICIO_ALMUERZO','FIN_ALMUERZO','FIN_JORNADA'];
 const stepLabels=['Inicio de jornada','Inicio de almuerzo','Fin de almuerzo','Fin de jornada'];
 const serviceNames={Farmacia:'Farmacia',Laboratorio:'Laboratorio',Imagenes:'Imágenes',PROC:'Procedimientos',Procedimientos:'Procedimientos',ISBM:'ISBM'};
 const colors={Farmacia:'#0f9d83',Laboratorio:'#8b5cf6',Imagenes:'#f59e0b',PROC:'#ec4899',Procedimientos:'#ec4899',ISBM:'#2563eb'};
 const statuses={PENDIENTE:'Pendiente',EN_SEGUIMIENTO:'En seguimiento',REQUIERE_INFO_VISITADOR:'Requiere información del reportante',INFO_ACTUALIZADA_VISITADOR:'Información actualizada por el reportante',ESCALADA_GERENCIA:'Escalada a Gerencia',RESUELTA_GERENCIA:'Resuelta por Gerencia',FINALIZADA:'Finalizada',FINALIZADO:'Finalizada'};
 const getState=()=>state;
 let routeDrawDispose=null,trackingRequest=0;
 let pageGeneration=0,map=null,mapLayers=null,siteLayer=null,lastLogs=[],logCursor=null,logFilters={},jornadas=[],incView=null,personMapTimer=null;
 document.addEventListener('visibilitychange',()=>{if(!document.hidden&&view==='hubMap')void loadActivePeople();});
 window.DoctorP4={getState,getJourneys:()=>jornadas,role,ready:true,steps,serviceNames,colors,editJourney,openAudit,loadSites,openIncidentP4,drawJourney};

 const oldNav=renderNav;
 renderNav=function(...args){const r=oldNav(...args);if(!state?.user)return r;for(const id of ['nav','doctor-rail-nav']){
  const nav=document.getElementById(id);if(!nav)continue;
  if(!canMonitorMaps())for(const b of nav.querySelectorAll('[data-view="hubMap"]'))b.remove();
  if(role()!=='admin')for(const b of nav.querySelectorAll('[data-view="p4Marks"],[data-view="hubMarks"],[data-view="adminAttendance"],[data-view="horasJornada"]'))b.remove();
  for(const b of nav.querySelectorAll('[data-view=hubMarks],[data-view=adminAttendance],[data-view=adminLogs]'))b.remove();
  const items=[...(role()==='admin'?[['p4Marks','Marcaciones y jornadas'],['p4Logs','Auditoría / Logs']]:[]),...(canMonitorMaps()?[['hubMap','Mapa del personal']]:[]),...(canTrackTeam()?[['hubTrack','Tracking y recorridos']]:[])];
  for(const [key,label]of items){if(nav.querySelector('[data-view="'+key+'"]'))continue;const b=document.createElement('button');b.type='button';b.dataset.cmd='nav';b.dataset.view=key;b.textContent=label;nav.append(b);}
 }return r;};
 const originalRender=render;
 render=function(...args){
  clearInterval(personMapTimer);personMapTimer=null;
  if(!state?.user)return originalRender(...args);if(role()==='monitoreo'&&['ejecutivo','operaciones','asistente','planificador'].includes(view))view='home';if(['hubMarks','adminAttendance'].includes(view))view='p4Marks';if(view==='adminLogs')view='p4Logs';
  if(adminAttendanceViews.has(view)&&role()!=='admin'){view='home';const r=originalRender(...args);renderNav();return r;}
  if(mapViews.has(view)&&!(view==='hubMap'?canMonitorMaps():canTrackTeam())){if(map){map.remove();map=null;}view='home';const r=originalRender(...args);renderNav();return r;}
  if(['p4Logs','p4Marks','hubTrack','adminTracking','hubMap'].includes(view)){
   ++pageGeneration;stopLive();clearInterval(hubTimer);clearInterval(ownMapTimer);hubRequest++;hubEpoch++;viewEpoch++;
   if(map){map.remove();map=null;}
   renderNav();
   if(view==='p4Logs'){if(role()!=='admin'){view='home';return originalRender(...args);}logsPage();}
   else if(view==='p4Marks')marksPage();else if(view==='hubMap')activePeoplePage();else trackingPage();
   return;
  }
  if(map){map.remove();map=null;pageGeneration++;}
  const r=originalRender(...args);renderNav();return r;
 };
 const people=()=>{const rows=[...(state?.employees||[]),...(state?.routeEmployees||[]),...(window.DoctorWeb30?.getPeople?.()||[])];return [...new Map(rows.map(p=>[p.Empleado_ID||p.id,p])).values()];};
 const options=()=>'<option value="">Seleccionar personal…</option>'+people().filter(p=>role()!=='supervisor'||p.id===state.user.employeeId||p.supervisor_id===state.user.employeeId).map(p=>{const id=p.Empleado_ID||p.id;return '<option value="'+E(id)+'">'+E(id+' · '+(p.Nombre||p.name||p.nombre||''))+'</option>';}).join('');
 function box(html){document.getElementById('content').innerHTML='<div class="p4-panel">'+html+'</div>';}
 function notice(id,error){const el=document.getElementById(id);if(el){el.textContent=error?.message||String(error||'');el.setAttribute('role','status');}}
 function siteLegend(){return '<div class="p4-legend">'+Object.entries(colors).filter(([k])=>k!=='Procedimientos').map(([k,c])=>'<span><i style="background:'+c+'"></i>'+serviceNames[k]+'</span>').join('')+'</div>';}
 function validMapPosition(lat,lng){
  if(lat==null||lng==null||String(lat).trim()===''||String(lng).trim()==='')return null;
  const xy=[Number(lat),Number(lng)];
  return xy.every(Number.isFinite)&&Math.abs(xy[0])<=90&&Math.abs(xy[1])<=180?xy:null;
 }
 function drawSiteLayer(gen){
  const target=map;
  void loadSites().then(sites=>{
   if(gen!==pageGeneration||target!==map)return;
   window.DoctorRoutePainter.whenIdle(target,'sites',()=>{
    if(gen!==pageGeneration||target!==map)return;
    const layers=[];
    for(const site of sites){
     const xy=validMapPosition(site.lat??site.latitud,site.lng??site.longitud);
     if(xy)layers.push(L.circleMarker(xy,{radius:8,weight:2,color:colors[site.servicio]||'#64748b',fillOpacity:.85}).bindTooltip(E(site.nombre)+' · '+E(serviceNames[site.servicio]||site.servicio)));
    }
    siteLayer.clearLayers();
    for(const layer of layers)siteLayer.addLayer(layer);
   });
  }).catch(e=>{if(gen===pageGeneration)notice(view==='hubMap'?'p4-active-status':'p4-track-status',e);});
 }
 function activePeoplePage(){
  box(header('Mapa del personal','Sitios verificados y tracking activo de hoy · actualización cada 90 segundos.')+siteLegend()+'<button type="button" data-p4-refresh-map>Actualizar mapa</button><p id="p4-active-status" role="status">Cargando personal activo…</p><div id="p4-track-map"></div>');
  map=L.map('p4-track-map',{preferCanvas:true}).setView([13.78,-88.9],8);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{attribution:'© OpenStreetMap',maxZoom:19}).addTo(map);
  siteLayer=L.layerGroup().addTo(map);mapLayers=L.layerGroup().addTo(map);window.DoctorRoutePainter.viewportVersion(map);
  personMarkers.clear();
  drawSiteLayer(pageGeneration);void loadActivePeople();
  document.querySelector('[data-p4-refresh-map]').onclick=()=>void loadActivePeople();
  personMapTimer=setInterval(()=>{if(!document.hidden)void loadActivePeople();},90000);
 }
 const personMarkers=new Map();
 let activeRequest;
 async function loadActivePeople(){
  if(view!=='hubMap'||!map||activeRequest===map)return;
  const target=map,gen=pageGeneration,session=token;
  activeRequest=target;
  const current=()=>target===map&&gen===pageGeneration&&session===token&&view==='hubMap';
  try{
   D.setToken(session);
   const result=await D.rpc('doctor_apk_ubicaciones',{p_token:session});
   if(!current())return;
   window.DoctorRoutePainter.whenIdle(target,'people',()=>{
    if(!current())return;
    const seen=new Set();
    for(const person of result.rows||[]){
     const xy=validMapPosition(person.latitud,person.longitud),id=person.usuario_id;
     if(!xy||!id)continue;
     seen.add(id);
     const popup='<strong>'+E(id+' · '+person.nombre)+'</strong><br>Tracking activo<br>Última ubicación: '+E(time(person.fecha));
     let marker=personMarkers.get(id);
     if(!marker){
      marker=L.circleMarker(xy,{radius:11,weight:3,color:'#0f9d83',fillOpacity:.9}).bindTooltip(E(id),{permanent:true,direction:'top',offset:[0,-10],className:'p4-person-id'}).bindPopup(popup).addTo(mapLayers);
      personMarkers.set(id,marker);
     }else{
      const old=marker.getLatLng();
      if(old.lat!==xy[0]||old.lng!==xy[1])marker.setLatLng(xy);
      if(marker.getPopup()?.getContent()!==popup)marker.setPopupContent(popup);
     }
    }
    for(const [id,marker] of personMarkers)if(!seen.has(id)){mapLayers.removeLayer(marker);personMarkers.delete(id);}
    notice('p4-active-status',seen.size+' personas con tracking activo · '+(result.fecha||today()));
   });
  }catch(error){if(current())notice('p4-active-status',error);}
  finally{if(activeRequest===target)activeRequest=null;}
 }
 function filters(id,extra=''){return '<form id="'+id+'" class="p4-filters"><label>Personal<select name="personal">'+options()+'</select></label><label>Desde<input type="date" name="desde" value="'+today()+'" required></label><label>Hasta<input type="date" name="hasta" value="'+today()+'" required></label>'+extra+'<button type="submit">Consultar</button></form>';}
 function marksPage(){box(header('Asistencia y jornadas','Horas, ubicaciones y trazabilidad de cambios.')+filters('p4-marks-filter')+'<p id="p4-marks-status"></p><div id="p4-marks-result"></div>');const f=document.getElementById('p4-marks-filter');f.elements.desde.value=new Date(Date.now()-7*86400000).toISOString().slice(0,10);f.onsubmit=e=>{e.preventDefault();void loadMarks(f);};void loadMarks(f);}
 async function journeyRows(personal,desde,hasta){
  const r=await D.rpc(view==='p4Marks'?'doctor_web_asistencia_admin':'doctor_web_jornadas',{p_token:token,p_personal:personal||null,p_desde:desde,p_hasta:hasta});
  if(desde>=cutoff())return r;
  if(!D.archiveReady())return {...r,archivoPendiente:true};
  let h;try{h=await D.hybridAll('JORNADAS_MARCACIONES',personal||null,desde,hasta);}catch(error){return {...r,archivoPendiente:true,archivoError:error.message};}
  const rows=new Map(r.rows.map(j=>[String(j.id),j]));
  for(const item of h.rows){const j=item.datos;if(!j?.id)continue;const live=rows.get(String(j.id));rows.set(String(j.id),{...live,...j,ultima_edicion:live?.ultima_edicion||j.ultima_edicion,nombre:live?.nombre||people().find(p=>(p.Empleado_ID||p.id)===j.personal_id)?.Nombre||j.personal_id});}
  return {...r,rows:[...rows.values()].sort((a,b)=>b.fecha.localeCompare(a.fecha)||a.personal_id.localeCompare(b.personal_id)),archivoPendiente:h.archivoPendiente};
 }
 async function loadMarks(f){const gen=pageGeneration;try{D.setToken(token);const d=new FormData(f),r=await journeyRows(d.get('personal'),d.get('desde'),d.get('hasta'));if(gen!==pageGeneration)return;jornadas=r.rows;document.getElementById('p4-marks-result').innerHTML='<div class="p4-table-wrap"><table><thead><tr><th>Fecha / personal</th>'+stepLabels.map(x=>'<th>'+x+'</th>').join('')+'<th>Total trabajado</th><th>Auditoría</th><th>Acción</th></tr></thead><tbody>'+r.rows.map(j=>'<tr><td>'+E(j.fecha)+'<br><strong>'+E(j.personal_id+' · '+j.nombre)+'</strong></td>'+[j.inicio,j.inicio_almuerzo,j.fin_almuerzo,j.fin].map(v=>'<td>'+E(time(v))+'</td>').join('')+'<td>'+E(Number(j.total_horas_trabajadas||0).toFixed(2))+' h</td><td>'+editBadge(j)+'</td><td>'+(role()==='admin'?'<button type="button" data-p4-edit="'+j.id+'">Editar horas de marcaje</button>':'—')+'</td></tr>').join('')+'</tbody></table></div>';notice('p4-marks-status',r.rows.length+' jornadas'+(r.archivoPendiente?' · Archivo de Drive pendiente de publicación.':'')+(r.archivoError?' · Historial Drive pendiente: '+r.archivoError:'')+(r.puede_haber_mas?' · Ajusta el rango para ver más resultados.':''));}catch(e){notice('p4-marks-status',e);}}
 function editBadge(j){if(!j.editado_por_admin)return '—';const e=j.ultima_edicion;const text=e?'Log '+e.numero_log+' · '+e.admin_nombre+' · '+e.fecha+' '+e.hora+' · '+e.motivo+' · Antes: '+JSON.stringify(e.horas_anteriores)+' · Después: '+JSON.stringify(e.horas_nuevas):'Modificado por '+j.admin_editor_nombre+' · '+j.motivo_edicion;return '<button class="p4-edited" type="button" title="'+E(text)+'" data-p4-edition="'+j.id+'">Editado por Admin'+(e?' · N.º '+E(e.numero_log):'')+'</button>';}
 function editionDetail(j){const e=j.ultima_edicion;showModal('Edición administrativa',e?'<p><strong>N.º Log '+E(e.numero_log)+'</strong> · '+E(e.fecha+' '+e.hora)+' · America/El_Salvador</p><p>'+E(e.admin_nombre)+' · '+E(e.admin_id)+'</p><div class="p4-diff"><section><h3>Horas anteriores</h3>'+hoursHtml(e.horas_anteriores)+'</section><section><h3>Horas nuevas</h3>'+hoursHtml(e.horas_nuevas)+'</section></div><p><strong>Motivo:</strong> '+E(e.motivo)+'</p>':'<p>'+E(j.admin_editor_nombre)+' · '+E(j.motivo_edicion)+'</p>');}
 function hoursHtml(h){return steps.map((k,i)=>'<p><strong>'+stepLabels[i]+':</strong> '+E(time(h?.[k]))+'</p>').join('');}
 async function editJourney(id){if(role()!=='admin')return;D.setToken(token);let j=jornadas.find(j=>String(j.id)===String(id));if(!j){const d=today(),r=await D.rpc('doctor_web_jornadas',{p_token:token,p_jornada:Number(id)});j=r.rows[0];}if(!j)throw Error('Jornada no disponible');
 showModal('Editar horas de marcaje','<p>'+E(j.personal_id+' · '+j.nombre)+' · '+E(j.fecha)+'</p><form id="p4-edit-form" class="p4-form">'+[j.inicio,j.inicio_almuerzo,j.fin_almuerzo,j.fin].map((v,i)=>'<label>'+stepLabels[i]+'<input type="datetime-local" step="1" name="'+steps[i]+'" value="'+E(dateInput(v))+'"></label>').join('')+'<label>Motivo obligatorio<textarea name="motivo" required maxlength="2000"></textarea></label><p id="p4-edit-status" role="status"></p><div class="modal-foot"><button type="button" data-cmd="close" class="outline">Cancelar</button><button type="submit">Guardar cambios</button></div></form>');
 document.getElementById('p4-edit-form').onsubmit=async e=>{e.preventDefault();const f=e.currentTarget,d=new FormData(f),changed={};for(let i=0;i<steps.length;i++){const value=d.get(steps[i]);if(value&&value!==dateInput([j.inicio,j.inicio_almuerzo,j.fin_almuerzo,j.fin][i]))changed[steps[i]]=formDate(value);}if(!Object.keys(changed).length){notice('p4-edit-status','Cambia al menos una hora.');return;}const b=f.querySelector('[type=submit]');b.disabled=true;try{await D.rpc('doctor_v2_editar_marcacion_admin',{p_token:token,p_jornada_id:j.id,p_horas:changed,p_motivo:String(d.get('motivo')).trim()});D.clearCache();closeModal();toast('Horas actualizadas y auditadas.');if(view==='p4Marks')await loadMarks(document.getElementById('p4-marks-filter'));else if(view==='hubTrack'||view==='adminTracking')await loadTracking();}catch(err){notice('p4-edit-status',err);}finally{b.disabled=false;}};
 }
 function logsPage(){box(header('Auditoría / Logs','Registro forense · fecha y hora de El Salvador.')+'<form id="p4-log-filter" class="p4-filters"><label>Buscar<input name="query" type="search" placeholder="Nombre, ID, administrador o motivo"></label><label>ID visitador<input name="visitador" placeholder="V006"></label><label>N.º Log<input name="numero" type="number" min="1" step="1"></label><label>Apartado<select name="apartado"><option value="">Todos</option>'+['MARCACION_JORNADA','PERMISO_RRHH','INCIDENCIA_TICKET','LOGIN','TRACKING'].map(k=>'<option>'+k+'</option>').join('')+'</select></label><label>Desde<input type="date" name="desde" value="'+cutoff()+'" required></label><label>Hasta<input type="date" name="hasta" value="'+today()+'" required></label><button>Consultar</button></form><p id="p4-log-status" role="status"></p><div id="p4-log-results"></div><button id="p4-log-next" hidden>Ver anteriores</button>');
 document.getElementById('p4-log-filter').onsubmit=e=>{e.preventDefault();logCursor=null;lastLogs=[];void loadLogs();};document.getElementById('p4-log-next').onclick=()=>void loadLogs(true);void loadLogs();}
 async function loadLogs(append=false){const gen=pageGeneration;try{D.setToken(token);const d=new FormData(document.getElementById('p4-log-filter'));logFilters={p_visitador:d.get('visitador')?.trim().toUpperCase()||null,p_numero_log:d.get('numero')?Number(d.get('numero')):null,p_apartado:d.get('apartado')||null,p_desde:d.get('desde'),p_hasta:d.get('hasta'),p_query:d.get('query')?.trim()||null,p_antes:append?logCursor:null};let r=await D.rpc('doctor_web_auditoria',{p_token:token,...logFilters});
 if(window.DoctorWeb30?.dailyEnabled&&D.archiveReady()&&logFilters.p_desde<today()){
  const h=await D.hybridAll('LOGS',logFilters.p_visitador,logFilters.p_desde,logFilters.p_hasta);const merged=new Map(r.rows.map(l=>[String(l.numero_log),l]));for(const item of h.rows){const l=item.datos;if(l?.numero_log&&!merged.has(String(l.numero_log)))merged.set(String(l.numero_log),l);}
  const query=(logFilters.p_query||'').toLowerCase();const all=[...merged.values()].filter(l=>(!logFilters.p_numero_log||Number(l.numero_log)===logFilters.p_numero_log)&&(!logFilters.p_apartado||l.apartado===logFilters.p_apartado)&&(!logFilters.p_antes||Number(l.numero_log)<logFilters.p_antes)&&(!query||[l.visitador_id,l.visitador_nombre,l.admin_nombre,l.motivo].join(' ').toLowerCase().includes(query))).sort((a,b)=>Number(b.numero_log)-Number(a.numero_log));r={...r,rows:all.slice(0,50),puede_haber_mas:all.length>50||r.puede_haber_mas,siguiente:all.slice(0,50).at(-1)?.numero_log};
 }else if(r.rows.some(l=>l.archivado_en)){if(D.archiveReady()){const h=await D.bridgeArchive({op:'auditoria',filters:logFilters});r={...r,rows:h.rows};}else notice('p4-log-status','El detalle archivado requiere publicar el endpoint institucional. Se muestra la metadata conservada.');}
 if(gen!==pageGeneration)return;lastLogs=append?lastLogs.concat(r.rows):r.rows;logCursor=r.siguiente;
 document.getElementById('p4-log-results').innerHTML='<div class="p4-table-wrap"><table><thead><tr><th>N.º Log</th><th>Fecha y hora</th><th>ID / nombre visitador</th><th>Modificado por (Admin)</th><th>Apartado</th><th>Datos anteriores → nuevos</th><th>Motivo</th></tr></thead><tbody>'+lastLogs.map(l=>'<tr><td>'+E(l.numero_log)+'</td><td>'+E(l.fecha)+'<br>'+E(l.hora)+'</td><td>'+E(l.visitador_codigo||l.visitador_id||'Sistema')+'<br>'+E(l.visitador_nombre)+'</td><td>'+E(l.admin_nombre||'—')+'<br>'+E(l.admin_id)+'</td><td>'+E(l.apartado)+'</td><td><button data-p4-log="'+E(l.numero_log)+'">Ver antes y después</button></td><td>'+E(l.motivo)+'</td></tr>').join('')+'</tbody></table></div>';
 document.getElementById('p4-log-next').hidden=!r.puede_haber_mas;if(!r.rows.some(l=>l.archivado_en&&!l.datos_nuevos))notice('p4-log-status',lastLogs.length+' registros cargados.');}catch(e){notice('p4-log-status',e);}}
 function openAudit(n){const l=lastLogs.find(l=>String(l.numero_log)===String(n));if(!l)return;showModal('Log N.º '+l.numero_log,'<p>'+E(l.fecha+' '+l.hora)+' · America/El_Salvador</p><p>'+E(l.visitador_codigo+' · '+l.visitador_nombre)+'</p><p><strong>Modificado por:</strong> '+E(l.admin_nombre||'Titular / sistema')+'</p><p><strong>Motivo:</strong> '+E(l.motivo)+'</p><div class="p4-diff"><section><h3>Datos anteriores</h3><pre>'+E(l.datos_anteriores?JSON.stringify(l.datos_anteriores,null,2):l.archivado_en?'Detalle archivado en Drive':'Sin datos anteriores')+'</pre></section><section><h3>Datos nuevos</h3><pre>'+E(l.datos_nuevos?JSON.stringify(l.datos_nuevos,null,2):l.archivado_en?'Detalle archivado en Drive':'Sin datos nuevos')+'</pre></section></div>');}
 async function loadSites(){const key='doctorsv.sitios.p68';let cached;try{cached=JSON.parse(localStorage.getItem(key)||'null');}catch{localStorage.removeItem(key);}if(cached?.until>Date.now())return cached.rows;D.setToken(token);const r=await D.rpc('doctor_web_catalogo_sitios',{p_token:token});try{localStorage.setItem(key,JSON.stringify({until:Date.now()+r.cache_seconds*1000,rows:r.rows,version:r.version}));}catch{}return r.rows;}
 function canQueryBranchVisits(){return !window.DoctorAPK&&!window.DoctorAndroid&&['admin','monitoreo'].includes(role());}
 function branchVisitPanel(){
  return '<section class="p4-branch-visits"><h2>Visitas por sucursal</h2><form id="p4-branch-visits" class="p4-filters"><label>Sucursal<input name="sucursal" placeholder="Busca por nombre o código" autocomplete="off" required></label><label>Fecha<input name="fecha" type="date" value="'+today()+'" required></label><button type="submit" disabled>Consultar visitas</button><div id="p4-branch-options" class="p4-branch-options" aria-label="Sucursales encontradas" hidden></div></form><div id="p4-branch-results" aria-live="polite">Cargando sucursales…</div></section>';
 }
 async function bindBranchVisits(){
  const form=document.getElementById('p4-branch-visits');if(!form)return;
  const input=form.elements.sucursal,date=form.elements.fecha,button=form.querySelector('button'),results=document.getElementById('p4-branch-results'),session=token;
  const active=()=>form.isConnected&&session===token;
  const sites=new Map();
  for(const branch of state.branches||[]){
   const id=String(branch.key||'').split(':').pop();
   if(id)sites.set(id,{id,nombre:branch.Nombre,codigo_excel:branch.Codigo});
  }
  try{for(const site of await loadSites())sites.set(site.id,site);}catch(error){
   if(!sites.size){if(active())results.textContent=error.message||'No se pudo cargar el catálogo de sucursales.';return;}
  }
  if(!active())return;
  const options=form.querySelector('#p4-branch-options');
  const normalize=value=>String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  const catalog=[...sites.values()].map(site=>({
   id:site.id, name:site.nombre, code:site.codigo_excel||site.id,
   search:normalize([site.nombre,site.codigo_excel,site.id].join(' '))
  })).sort((a,b)=>a.name.localeCompare(b.name,'es'));
  let selected=null,busy=false;
  function closeOptions(){options.hidden=true;options.replaceChildren();}
  function search(){
   closeOptions();
   if(selected)return;
   const query=normalize(input.value).trim();
   if(query.length<2)return;
   const terms=query.split(/\s+/),matches=catalog.filter(site=>terms.every(term=>site.search.includes(term))).slice(0,6);
   for(const site of matches){
    const item=document.createElement('button');
    item.type='button';item.className='outline';item.textContent=site.name+' · '+site.code;
    item.onclick=()=>{selected=site;input.value=item.textContent;button.disabled=busy;input.focus();closeOptions();};
    options.append(item);
   }
   if(!matches.length)options.textContent='No se encontraron sucursales.';
   options.hidden=false;
  }
  results.textContent=sites.size?'Escribe al menos dos caracteres para buscar una sucursal.':'No hay sucursales disponibles.';
  input.addEventListener('input',()=>{selected=null;button.disabled=true;search();});
  input.addEventListener('focus',search);
  form.addEventListener('focusout',event=>{if(event.relatedTarget!==input&&!options.contains(event.relatedTarget))closeOptions();});
  form.addEventListener('keydown',event=>{
   if(event.key==='Escape'&&!options.hidden){event.preventDefault();closeOptions();input.focus();closeOptions();}
   if(event.target===input&&event.key==='ArrowDown'&&!options.hidden){event.preventDefault();options.querySelector('button')?.focus();}
  });
  form.oninput=()=>{results.textContent='';};
  form.onsubmit=async event=>{
   event.preventDefault();
   const name=input.value,day=date.value,site=selected;
   if(!site){results.textContent='Selecciona una sucursal de la lista.';input.focus();return;}
   const current=()=>active()&&input.value===name&&date.value===day;
   if(busy)return;
   busy=true;button.disabled=true;results.textContent='Consultando visitas…';
   try{
    D.setToken(session);
    const rows=await D.rpc('doctor_web_visitas_sucursal',{p_token:session,p_sucursal:site.id,p_fecha:day});
    if(!current())return;
    results.innerHTML=rows.length?hubTable(['Código','Nombre','Rol','Hora de marcación'],rows.map(row=>'<tr><td>'+E(row.codigo)+'</td><td>'+E(row.nombre)+'</td><td>'+(row.rol==='supervisor'?'Supervisor':'Visitador')+'</td><td>'+E(row.hora)+'</td></tr>')):'<p>No hay visitas marcadas para esta sucursal en la fecha seleccionada.</p>';
   }catch(error){if(current())results.textContent=error.message||'No se pudieron consultar las visitas.';}
   finally{busy=false;button.disabled=!selected;}
  };
 }
 function trackingPage(){box(header('Tracking','Sitios verificados de los cinco servicios y recorrido completo.')+'<form id="p4-track-filter" class="p4-filters"><label>Personal<select name="personal" required>'+options()+'</select></label><label>Fecha<input name="fecha" type="date" value="'+today()+'" required></label><button type="submit">Buscar recorrido</button></form>'+(canQueryBranchVisits()?branchVisitPanel():'')+'<div class="p4-legend">'+Object.entries(colors).filter(([k])=>k!=='Procedimientos').map(([k,c])=>'<span><i style="background:'+c+'"></i>'+serviceNames[k]+'</span>').join('')+'</div><p id="p4-track-status" role="status">Cargando catálogo de sitios…</p><div id="p4-track-map"></div><div id="p4-track-jornada"></div>');
 void bindBranchVisits();
 map=L.map('p4-track-map',{preferCanvas:true}).setView([13.78,-88.9],8);L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{attribution:'© OpenStreetMap',maxZoom:19}).addTo(map);siteLayer=L.layerGroup().addTo(map);mapLayers=L.layerGroup().addTo(map);window.DoctorRoutePainter.viewportVersion(map);
 drawSiteLayer(pageGeneration);notice('p4-track-status','Selecciona personal y fecha y pulsa Buscar recorrido.');
 void window.DoctorWeb30?.context().then(()=>{const select=document.querySelector('#p4-track-filter [name=personal]');if(select){const selected=select.value;select.innerHTML=options();select.value=selected;}}).catch(()=>{});
 document.getElementById('p4-track-filter').onsubmit=e=>{e.preventDefault();void loadTracking();};
 }
 async function loadTracking(){
  const form=document.getElementById('p4-track-filter');if(!form)return;const data=new FormData(form),id=data.get('personal'),day=data.get('fecha'),gen=pageGeneration,request=++trackingRequest,target=map;
  const viewport=target?window.DoctorRoutePainter.viewportVersion(target):0;
  if(!id){notice('p4-track-status','Selecciona una persona para buscar su recorrido.');return;}notice('p4-track-status','Buscando recorrido…');
  const current=()=>gen===pageGeneration&&request===trackingRequest&&document.getElementById('p4-track-filter')===form&&form.elements.personal.value===id&&form.elements.fecha.value===day;
  try{D.setToken(token);const [routeResult,journeyResult]=await Promise.allSettled([D.rpc('doctor_directo_ruta_dia',{p_token:token,p_usuario:id,p_fecha:day}),journeyRows(id,day,day)]);if(!current())return;
   if(routeResult.status==='rejected'&&journeyResult.status==='rejected')throw routeResult.reason;
   const warnings=[],r=routeResult.status==='fulfilled'?routeResult.value:{ruta:{puntos:[]},sesiones:[]};let points=r.ruta?.puntos||[];
   if(routeResult.status==='rejected')warnings.push('No se pudo leer la captura continua; se muestran las marcaciones disponibles.');
   if(journeyResult.status==='rejected')warnings.push('No se pudo leer el detalle de jornada; el recorrido GPS se mantiene visible.');
   if(day<cutoff()&&D.archiveReady()){try{const h=await D.hybridAll('RUTAS_GPS',id,day,day);const all=new Map(points.map(p=>[[p.t,p.la,p.lo].join('|'),p]));for(const row of h.rows)for(const p of row.datos?.puntos||[]){const key=[p.t,p.la,p.lo].join('|');if(!all.has(key))all.set(key,p);}points=[...all.values()].sort((a,b)=>a.t-b.t);}catch(e){warnings.push('No se pudo leer el archivo de Drive; se muestra el GPS disponible en Supabase.');}}
   if(!current()||!target)return;
   window.DoctorRoutePainter.whenIdle(target,'route',()=>{
   if(!current())return;jornadas=journeyResult.status==='fulfilled'?journeyResult.value.rows:[];const visible=drawJourney(points,jornadas[0],r.sesiones||[],viewport===window.DoctorRoutePainter.viewportVersion(target));
   notice('p4-track-status',visible.visible+' registros GPS visibles · '+visible.links+' tramos con sentido · '+id+' · '+day+(warnings.length?' · '+warnings.join(' '):''));
   });
  }catch(e){if(current())notice('p4-track-status',e);}
 }
 function drawJourney(points,j,sessions=[],focus=true){
  if(routeDrawDispose){routeDrawDispose();routeDrawDispose=null;}mapLayers.clearLayers();
  const all=new Map(points.map(p=>[[p.t,p.la,p.lo].join('|'),p])),ks=['inicio','inicio_almuerzo','fin_almuerzo','fin'],latKeys=['lat_inicio','lat_almuerzo','lat_fin_almuerzo','lat_fin'],lngKeys=['lng_inicio','lng_almuerzo','lng_fin_almuerzo','lng_fin'];
  const location=(key,i)=>{const p=j?.ubicaciones?.[key]||{},la=p.lat??p.latitud??j?.[latKeys[i]],lo=p.lng??p.longitud??j?.[lngKeys[i]];return la==null||lo==null?null:{...p,lat:Number(la),lng:Number(lo)};};
  for(let i=0;i<ks.length;i++){const p=location(ks[i],i);if(!j?.[ks[i]]||!p||p.sin_nueva_captura_gps||p.tipo==='CIERRE_ADMINISTRATIVO')continue;const t=Date.parse(p.at||p.capturado_en||j[ks[i]])/1000;if(!Number.isFinite(t)||!Number.isFinite(p.lat)||!Number.isFinite(p.lng))continue;const row={t,la:p.lat,lo:p.lng,accuracy:p.accuracy??p.precision_m??0,source:'MARCACION'},key=[t,row.la,row.lo].join('|');if(!all.has(key))all.set(key,row);}
  const quality=window.DoctorRouteQuality.split([...all.values()],sessions),coords=quality.samples.map(p=>p.xy);
  routeDrawDispose=window.DoctorRoutePainter.draw(L,map,mapLayers,quality);
  for(const s of sessions)for(const [k,label,c]of [['inicio','Inicio de tracking','#059669'],['fin','Fin de tracking','#ef4444']]){const p=s['ubicacion_'+k];if(!s[k]||!p)continue;const rawLa=p.lat??p.latitud,rawLo=p.lng??p.longitud;if(rawLa==null||rawLo==null)continue;const xy=[Number(rawLa),Number(rawLo)];if(!xy.every(Number.isFinite))continue;const administrative=p.sin_nueva_captura_gps||p.tipo==='CIERRE_ADMINISTRATIVO';L.circleMarker(xy,{radius:9,color:c,fillOpacity:.8,weight:3}).bindPopup('<strong>'+E(administrative?'Cierre administrativo · última ubicación conocida':label)+'</strong><br>'+E(time(s[k]))+(administrative?'<br>No hubo una nueva captura GPS al cerrar.':'')).addTo(mapLayers);coords.push(xy);}
  const pinColors=['#059669','#f59e0b','#8b5cf6','#ef4444'];
  for(let i=0;i<ks.length;i++){const p=location(ks[i],i);if(!j?.[ks[i]]||!p||!Number.isFinite(p.lat)||!Number.isFinite(p.lng))continue;const xy=[p.lat,p.lng],administrative=p.sin_nueva_captura_gps||p.tipo==='CIERRE_ADMINISTRATIVO';L.marker(xy,{icon:L.divIcon({className:'p4-pin',html:'<span style="background:'+pinColors[i]+'">'+(i+1)+'</span>',iconSize:[28,34],iconAnchor:[14,34]})}).bindPopup('<strong>'+stepLabels[i]+'</strong><br>'+E(time(j[ks[i]]))+(administrative?'<br>Cierre administrativo: ubicación anterior, sin una nueva captura GPS.':'')).addTo(mapLayers);coords.push(xy);}
  if(coords.length&&focus)map.fitBounds(L.latLngBounds(coords).pad(.15),{maxZoom:16});
  const gapLinks=quality.links.filter(x=>x.kind==='gap').length,markCount=quality.samples.filter(p=>p.source==='MARCACION').length;
  const legend='<section class="card"><h3>Recorrido registrado y sentido</h3><p><span style="color:#1565e8;font-weight:700">━━ Azul con flechas</span>: secuencia de GPS registrados. <span style="color:#d97706;font-weight:700">┄┄ Naranja punteado</span>: conexión orientativa entre puntos separados por una pausa de captura; no indica la calle exacta.</p><p>'+quality.samples.length+' registros visibles · '+gapLinks+' conexiones orientativas'+(quality.omitted?' · '+quality.omitted+' puntos imprecisos o saltos descartados solo del dibujo':'')+'. Las flechas siguen el orden de hora de los puntos. No se unen sesiones distintas.</p>'+(points.length?'':'<p>No hay captura continua disponible para esta fecha. Se muestran las marcaciones GPS que sí quedaron guardadas.</p>')+'</section>';
  document.getElementById('p4-track-jornada').innerHTML=legend+(j?'<section class="card"><h3>Jornada</h3>'+hoursHtml(Object.fromEntries(steps.map((k,i)=>[k,[j.inicio,j.inicio_almuerzo,j.fin_almuerzo,j.fin][i]])))+editBadge(j)+(role()==='admin'?'<button data-p4-edit="'+j.id+'">Editar horas de marcaje</button>':'')+'</section>':'<p>No hay jornada registrada para esta fecha.</p>')+(sessions.length?'<section class="card"><h3>Registro de tracking</h3>'+sessions.map(s=>'<p><strong>Inicio:</strong> '+E(time(s.inicio))+'<br><strong>Fin:</strong> '+E(s.fin?time(s.fin):'Sin finalizar')+'</p>').join('')+'</section>':'');
  return {visible:quality.samples.length,marks:markCount,links:quality.links.filter(l=>window.DoctorRouteQuality.distance(l.a.xy,l.b.xy)>=.5).length,gaps:gapLinks};
 }
 const originalDetail=detail;
 detail=async function(table,id,...args){if(table==='Marcaciones'){await editJourneyDetails(id);return;}return originalDetail(table,id,...args);};
 async function editJourneyDetails(id){D.setToken(token);const r=await D.rpc('doctor_web_jornadas',{p_token:token,p_jornada:Number(String(id).replace(/^v2:/,''))});const j=r.rows[0];if(!j)return originalDetail('Marcaciones',id);jornadas=r.rows;showModal('Detalle de jornada','<p>'+E(j.personal_id+' · '+j.nombre)+'</p>'+hoursHtml(Object.fromEntries(steps.map((k,i)=>[k,[j.inicio,j.inicio_almuerzo,j.fin_almuerzo,j.fin][i]])))+editBadge(j)+(role()==='admin'?'<button data-p4-edit="'+j.id+'">Editar horas de marcaje</button>':''));}
 const originalOpen=openIncident;openIncident=async id=>openIncidentP4(id);
 async function openIncidentP4(id){const session=token;showModal('Detalle de incidencia','<p role="status">Cargando preguntas y seguimiento…</p>');try{const x=await api('incidentDetail',{id});if(token!==session||!document.getElementById('modal').open)return;
 const raw=x.raw||{},t=x.incident||{},stateValue=raw.estado||t.Estado,reporter=raw.reportado_por||t.Empleado_ID;incView={id,x,stateValue};
 const labels={reason:'Motivo de incidencia',reporter:'Reportado por',Motivo_Alerta:'Motivo de incidencia',Comentario_Breve:'Comentario breve',Cadena_Sucursal:'Sucursal',...x.questionLabels,...raw.formulario?._etiquetas};
 const normalizeQuestion=k=>String(k).toLowerCase().replace(/[^a-z0-9]/g,'');const normalizedLabels=Object.fromEntries(Object.entries(labels).map(([k,v])=>[normalizeQuestion(k),v]));
 const form={...(x.form||{}),...(raw.formulario?.Respuestas||{})};const seen=new Set();const fields=Object.entries(form).filter(([k,v])=>v!=null&&v!==''&&!k.startsWith('_')&&!['Request_ID','Request_Hash','Archivo_ID','Archivo_Nombre','Respuestas','Marca temporal','marca_temporal','Empleado_ID','Email_Contacto','Evidencia'].includes(k)).map(([k,v])=>{const label=labels[k]||normalizedLabels[normalizeQuestion(k)]||(/^q\d+(?:[ _-]|$)/.test(k)?'Pregunta adicional (etiqueta no disponible)':pretty(k));const text=typeof v==='object'?JSON.stringify(v):String(v),key=label+'|'+text;if(seen.has(key))return '';seen.add(key);return '<div class="detail-field"><small>'+E(label)+'</small><strong>'+E(text)+'</strong></div>';}).join('');
 const closed=['FINALIZADO','FINALIZADA','Finalizado'].includes(stateValue),escalated=['ESCALADA_GERENCIA','RESUELTA_GERENCIA'].includes(stateValue);
 let actions='';if(!closed){if(['admin','monitoreo'].includes(role())){if(!escalated)actions+='<button data-p4-incident="SEGUIMIENTO">Seguimiento</button><button data-p4-incident="SOLICITAR_INFO">Solicitar más información al visitador</button><button data-p4-incident="ESCALAR_GERENCIA">Escalar a Gerencia</button>';if(!escalated||stateValue==='RESUELTA_GERENCIA')actions+='<button data-p4-incident="FINALIZAR">Finalizar</button>';}
 else if(['gerencia','gerente_incidencias'].includes(role())&&stateValue==='ESCALADA_GERENCIA')actions+='<button data-p4-incident="RESOLVER_GERENCIA">Marcar como resuelta</button>';
 else if(['visitador','supervisor'].includes(role())&&reporter===state.user.employeeId&&!escalated)actions+='<button data-p4-incident="ACTUALIZAR_VISITADOR">Actualizar información</button>';}
 showModal(id,'<p>'+E(statuses[stateValue]||stateValue)+'</p><h2>'+E(t.Sucursal||raw.sucursal_id||'Incidencia')+'</h2><p>Reportado por: '+E(t.Empleado||reporter)+' · '+E(time(raw.reportado_en||t.Creado_En))+'</p><section class="card"><h3>Datos de la incidencia</h3><div class="detail-fields">'+fields+'</div>'+incidentFileButton(t,x.form?.Archivo_ID,x.form?.Archivo_Nombre)+'<div id="incident-preview" class="attachment-preview"></div></section><section class="card"><h3>Conversación y seguimiento</h3>'+(x.messages||[]).map(m=>'<article class="incident-message"><strong>'+E(m.Autor)+'</strong> · '+E(time(m.Fecha))+'<p>'+E(m.Texto)+'</p>'+incidentFileButton(t,m.Archivo_ID,m.Archivo_Nombre)+'</article>').join('')+'</section><div class="modal-foot p4-actions">'+actions+'</div>');
 incidentDetail=x;
 }catch(e){if(token===session)showModal('No se pudo abrir la incidencia','<p role="alert">'+E(e.message)+'</p>');}}
 function incidentAction(op){if(!incView)return;const current=incView;showModal(statuses[op]||({'SOLICITAR_INFO':'Solicitar más información','SEGUIMIENTO':'Seguimiento','FINALIZAR':'Finalizar incidencia','ESCALAR_GERENCIA':'Escalar a Gerencia','RESOLVER_GERENCIA':'Resolver desde Gerencia','ACTUALIZAR_VISITADOR':'Actualizar información'}[op]),'<form id="p4-incident-form" class="p4-form"><label>Comentario obligatorio<textarea name="comentario" required maxlength="6000"></textarea></label>'+(op==='ACTUALIZAR_VISITADOR'?'<label>Evidencia opcional<input type="file" name="evidencia" accept="image/jpeg,image/png,image/webp"></label>':'')+'<p id="p4-incident-status" role="status"></p><div class="modal-foot"><button type="button" class="outline" data-cmd="close">Cancelar</button><button>Guardar</button></div></form>');
 const req=crypto.randomUUID();document.getElementById('p4-incident-form').onsubmit=async e=>{e.preventDefault();const f=e.currentTarget,d=new FormData(f),b=f.querySelector('button:not([type=button])');b.disabled=true;try{D.setToken(token);const file=d.get('evidencia');let ad=null;if(file?.size){ad=await D.uploadEvidence(current.id,req,file);}await D.rpc('doctor_v2_transicion_incidencia',{p_token:token,p_folio:current.id,p_accion:op,p_texto:d.get('comentario').trim(),p_solicitud:req,p_adjunto:ad});void wakeNotice31();D.clearCache();try{readCache.clear();fastManagementPending.clear();}catch{}if(state)state.initialOverview=null;
 if(op==='FINALIZAR'){closeModal();if(view==='incidencias')await loadIncidentList();else if(String(view).startsWith('hub'))await hubLoad(true);toast(current.stateValue==='RESUELTA_GERENCIA'?'Incidencia finalizada. Se notificó la resolución al reportante.':'Incidencia finalizada. El cierre quedó interno.');}
 else{await openIncidentP4(current.id);toast('Actualización guardada.');}}catch(err){notice('p4-incident-status',err);}finally{b.disabled=false;}};
 }
 document.addEventListener('click',e=>{const b=e.target.closest('[data-p4-edit],[data-p4-edition],[data-p4-log],[data-p4-incident]');if(!b)return;e.preventDefault();e.stopImmediatePropagation();if(b.dataset.p4Edit)void editJourney(b.dataset.p4Edit).catch(err=>toast(err.message,true));else if(b.dataset.p4Edition){const j=jornadas.find(j=>String(j.id)===b.dataset.p4Edition);if(j)editionDetail(j);}else if(b.dataset.p4Log)openAudit(b.dataset.p4Log);else incidentAction(b.dataset.p4Incident);},true);
 // Las entradas de estado siguen autorizadas en SQL; la ocultación de botones es complementaria.
 const originalShow=showModal;showModal=function(...args){const r=originalShow(...args);document.getElementById('modal')?.classList.add('p4-modal');return r;};
 if(typeof uiLiveConnect==='function')uiLiveConnect=function(){};
 window.addEventListener('submit',event=>{const id=event.target.id;if(!['p4-track-filter','p4-marks-filter','p4-log-filter'].includes(id))return;event.preventDefault();event.stopImmediatePropagation();if(!event.target.reportValidity())return;if(id==='p4-track-filter')void loadTracking();else if(id==='p4-marks-filter')void loadMarks(event.target);else{logCursor=null;lastLogs=[];void loadLogs();}},true);
 document.documentElement.dataset.panelTransport='postgrest';
 const style=document.createElement('link');style.rel='stylesheet';style.href='p4.css';document.head.append(style);
})();


/* Captura web en primer plano: misma ruta y ubicación actual que Android. */
(function(){
 if(window.DoctorAPK)return;
 const D=window.DoctorDirect,field=()=>['visitador','supervisor'].includes(state?.user?.role);
 let ownMap=null,ownLine=null,ownTimer=null,ownBusy=false,ownPainterStop=null,screenLock=null,fieldState=null,fieldStateAt=0;
 const gpsBefore=getGPS;
 getGPS=async function(...args){const p=await gpsBefore(...args);if(field()&&(!p||!Number.isFinite(p.accuracy)||p.accuracy<=0||p.accuracy>60||Date.now()-Date.parse(p.at)>=15000))throw Error('Activa Ubicación precisa y vuelve a intentar: se requiere GPS reciente con precisión de 60 m o mejor.');return p;};
 const apiBefore=api;
 api=async function(action,data={}){const finish=field()&&action==='mark'&&Number(data.step)===3,wasCapturing=watch!==null;try{if(finish){haltWatch();await flushQueue();data={...data,gps:await getGPS({fresh:true})};}const r=await apiBefore(action,data);if(['mark','startTrack','stopTrack'].includes(action)){fieldState=null;fieldStateAt=0;}if(finish){state.track=null;await flushQueue();}return r;}catch(e){if(finish&&wasCapturing&&state?.track)void startWatch().catch(()=>{});throw e;}};
 const startBefore=startWatch,haltBefore=haltWatch;
 startWatch=async function(...args){await startBefore(...args);try{screenLock=await navigator.wakeLock?.request('screen');}catch{}return;};
 haltWatch=function(...args){if(screenLock){void screenLock.release().catch(()=>{});screenLock=null;}return haltBefore(...args);};
 const trackingBefore=trackingView;
 trackingView=function(...args){const html=trackingBefore(...args);return field()?html+'<section class="card"><h2>Mi recorrido de hoy</h2><p>Safari debe permanecer abierto y con la pantalla encendida. Si se suspende la página, la captura puede pausarse.</p><div id="web-field-map" style="height:320px"></div><p id="web-field-map-status" role="status">Cargando recorrido guardado…</p></section>':html;};
 const paintBefore=jornadaPaintButtons;
 jornadaPaintButtons=function(status=qaGeoStatus){paintBefore(status);if(!field())return;const j=fieldState?.jornada,started=state?.jornada?.Inicio_Jornada,ended=state?.jornada?.Salida;for(const b of document.querySelectorAll('[data-cmd="mark"]')){const n=Number(b.dataset.step);if(n===3){const time=fieldState?fieldState.puede_finalizar_tiempo:started&&Date.now()+(state.clockOffset||0)-Date.parse(started)>=8*3600000;b.disabled=!started||!!ended||!time||(state.user.role!=='supervisor'&&!/^S00/i.test(state.user.employeeId||'')&&!status?.dentro);}if(n===0)b.disabled=!!started||!state.track||watch===null||!status?.dentro;}};
 const renderBefore=render;
 render=function(...args){if(ownPainterStop){ownPainterStop();ownPainterStop=null;}clearInterval(ownTimer);ownTimer=null;if(ownMap){ownMap.remove();ownMap=null;ownLine=null;}const r=renderBefore(...args);if(field()&&['tracking','jornada'].includes(view)){void refreshField();if(view==='tracking'&&document.getElementById('web-field-map')&&window.L){ownMap=L.map('web-field-map',{preferCanvas:true}).setView([13.78,-88.9],8);L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{attribution:'© OpenStreetMap',maxZoom:19}).addTo(ownMap);ownLine=L.layerGroup().addTo(ownMap);void ownRoute();ownTimer=setInterval(()=>{if(!document.hidden)void ownRoute();},180000);}}return r;};
 async function refreshField(){try{D.setToken(token);if(!fieldState||Date.now()-fieldStateAt>180000){fieldState=await D.rpc('doctor_apk_estado',{p_token:token});fieldStateAt=Date.now();if(!fieldState.tracking&&state.track){haltWatch();state.track=null;}}jornadaPaintButtons();}catch(e){updateTrackingStatus(e.message);}}
 async function ownRoute(){if(ownBusy||!ownMap||!field())return;ownBusy=true;const target=ownMap;window.DoctorRoutePainter.viewportVersion(target);try{D.setToken(token);const day=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/El_Salvador'}).format(new Date()),p=fieldState?.personal_id||state.user.employeeId||state.user.code||state.user.id;const r=await D.rpc('doctor_directo_ruta_dia',{p_token:token,p_usuario:p,p_fecha:day});if(ownMap!==target)return;window.DoctorRoutePainter.whenIdle(target,'own-route',()=>{if(ownMap!==target)return;if(ownPainterStop){ownPainterStop();ownPainterStop=null;}ownLine.clearLayers();const quality=window.DoctorRouteQuality.split(r.ruta?.puntos||[],r.sesiones||[]),xy=quality.samples.map(p=>p.xy);ownPainterStop=window.DoctorRoutePainter.draw(L,ownMap,ownLine,quality);if(xy.length&&!target.doctorHasRoute&&!window.DoctorRoutePainter.viewportVersion(target)){target.fitBounds(L.latLngBounds(xy).pad(.15),{maxZoom:16});}if(xy.length)target.doctorHasRoute=true;document.getElementById('web-field-map-status').textContent=xy.length+' puntos confirmados de hoy. Flechas: sentido entre puntos. Naranja punteado: intervalo sin puntos suficientes.';});}catch(e){const n=document.getElementById('web-field-map-status');if(n)n.textContent=e.message;}finally{ownBusy=false;}}
 window.addEventListener('doctorWebTrackingClosed',e=>{if(state?.track?.ID===e.detail?.sessionId){haltWatch();state.track=null;fieldState=null;updateTrackingStatus('El administrador o el cierre de jornada finalizó este tracking. Los puntos pendientes se conservan hasta confirmarse.');}});
 document.addEventListener('visibilitychange',()=>{if(!field())return;if(document.hidden){if(queue.length)void flushQueue().catch(()=>{});updateTrackingStatus('La captura web puede pausarse con Safari en segundo plano. Mantén la pantalla encendida.');}else if(state.track){if(watch!==null)navigator.geolocation.clearWatch(watch);watch=null;void startWatch().then(()=>flushQueue()).then(()=>refreshField()).catch(e=>updateTrackingStatus(e.message));}});
})();

/* Panel Web v30. Se ejecuta en el ámbito de la aplicación autenticada existente. */
(function(){
 const D=window.DoctorDirect,V=window.DoctorV30;
 const esc30=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const role=()=>state?.user?.accessRole||state?.user?.role;
 const canRoutes=()=>['admin','monitoreo','supervisor'].includes(role());
 const canClose=()=>['admin','monitoreo'].includes(role());
 function branchCode(s){return (s.codigos_externos||[])[0]||s.id;}
 function editableBranches(){return [...(ctx?.sitios||[]),...(ctx?.sitios_inactivos_admin||[])];}
 if(typeof hubBranchModal==='function'){
  const beforeBranchCodeModal=hubBranchModal;
  hubBranchModal=function(...args){const result=beforeBranchCodeModal(...args);if(role()!=='admin')return result;const form=document.getElementById('hub-branch-form');if(!form||form.elements.excelCode)return result;
   const label=document.createElement('label'),input=document.createElement('input');label.textContent='Identificador para Excel';input.name='excelCode';input.required=!form.dataset.id;input.maxLength=80;input.autocomplete='off';input.placeholder='Ej. 2950, 968AP, E10F10323';label.append(input);(form.querySelector('.grid')||form).prepend(label);
   const id=String(form.dataset.id||'').replace(/^v2:/,'');if(id){const site=editableBranches().find(s=>s.id===id);if(site)input.value=branchCode(site);else void context().then(()=>{const s=editableBranches().find(s=>s.id===id);if(s&&input.isConnected&&!input.value)input.value=branchCode(s);}).catch(error=>toast(error.message,true));}
   return result;};
 }
 const apiBeforeBranchCode=api;
 api=async function(action,data={}){if(action==='hubBranch'&&data.excelCode!=null){const result=await D.rpc('panel_v30_guardar_sucursal_codigo',{p_token:token,p_datos:data});D.clearCache();await context(true);return result;}return apiBeforeBranchCode(action,data);};
 function decorateBranchCatalog(){
  if(role()!=='admin')return;
  const host=document.getElementById('hub-branches-list');if(!host)return;
  for(const edit of host.querySelectorAll('[data-hub="branch-edit"]')){
   const id=String(edit.dataset.id||'').split(':').at(-1),cell=edit.closest('td');if(!cell)continue;
   let button=cell.querySelector('[data-v30-catalog-code]');
   if(!button){button=document.createElement('button');button.type='button';button.className='outline small';button.dataset.v30CatalogCode=id;button.textContent='Editar identificador';cell.append(button);button.onclick=async()=>{button.disabled=true;try{await context();if(!editableBranches().some(s=>s.id===id))throw Error('La sucursal no está disponible en el catálogo.');editBranchCode(id,'');}catch(error){toast(error.message,true);}finally{button.disabled=false;}};}
   const site=editableBranches().find(s=>s.id===id),name=edit.closest('tr')?.querySelector('td');
   if(site&&name){let code=name.querySelector('[data-v30-catalog-code-label]');if(!code){code=document.createElement('small');code.dataset.v30CatalogCodeLabel=id;name.append(code);}code.textContent='Identificador Excel: '+branchCode(site);}
  }
 }
 if(typeof hubBranchesList==='function'){
  const branchListBeforeCode=hubBranchesList;
  hubBranchesList=function(...args){const result=branchListBeforeCode(...args);decorateBranchCatalog();if(state?.user&&role()==='admin')void context().then(decorateBranchCatalog).catch(()=>{});return result;};
 }
 function openBranchCodes(query=''){
  if(role()!=='admin')return;
  showModal('Identificadores de sucursales para Excel','<div class="v30-panel"><p>Modifica el código que usarás al cargar rutas por Excel. El ID interno conserva las rutas, visitas e historial existentes.</p><label>Buscar código o nombre<input type="search" id="v30-branch-code-search" value="'+esc30(query)+'"></label><p id="v30-branch-code-count" role="status"></p><div class="v30-scroll" id="v30-branch-code-list"></div></div>');
  const input=document.getElementById('v30-branch-code-search');
  function draw(){
   const q=input.value.trim().toLocaleLowerCase(),all=editableBranches().filter(s=>!q||(s.id+' '+branchCode(s)+' '+s.nombre+' '+s.servicio).toLocaleLowerCase().includes(q)),rows=all.slice(0,100);
   document.getElementById('v30-branch-code-count').textContent=all.length+' sucursales'+(all.length>100?' · Se muestran las primeras 100; escribe para filtrar.':'');
   const host=document.getElementById('v30-branch-code-list');
   host.innerHTML='<table><thead><tr><th>ID interno</th><th>Identificador para Excel</th><th>Sitio</th><th>Servicio</th><th>Acción</th></tr></thead><tbody>'+rows.map(s=>'<tr><td>'+esc30(s.id)+'</td><td><strong>'+esc30(branchCode(s))+'</strong></td><td>'+esc30(s.nombre)+'</td><td>'+esc30(s.servicio)+'</td><td><button type="button" class="outline" data-v30-edit-branch-code="'+esc30(s.id)+'">Modificar identificador</button></td></tr>').join('')+'</tbody></table>';
   for(const b of host.querySelectorAll('[data-v30-edit-branch-code]'))b.onclick=()=>editBranchCode(b.dataset.v30EditBranchCode,input.value);
  }
  input.oninput=draw;draw();
 }
 function editBranchCode(id,query){
  if(role()!=='admin')return;const s=editableBranches().find(x=>x.id===id);if(!s)return;const old=branchCode(s),session=token;
  showModal('Modificar identificador de sucursal','<form id="v30-branch-code-form"><p><strong>'+esc30(s.nombre)+'</strong> · '+esc30(s.servicio)+'</p><label>ID interno<input readonly value="'+esc30(s.id)+'"></label><label>Identificador para cargar Excel<input name="codigo" required maxlength="80" pattern="[A-Za-z0-9][A-Za-z0-9._/\\-]{0,79}" value="'+esc30(old)+'" autocomplete="off"></label><label>Motivo del cambio<textarea name="motivo" required minlength="10" maxlength="1000"></textarea></label><p id="v30-branch-code-status" role="alert"></p><button type="submit">Guardar identificador</button> <button type="button" class="outline" id="v30-branch-code-back">Volver</button></form>');
  document.getElementById('v30-branch-code-back').onclick=()=>openBranchCodes(query);
  document.getElementById('v30-branch-code-form').onsubmit=async e=>{
   e.preventDefault();const form=e.currentTarget,b=form.querySelector('[type="submit"]');b.disabled=true;
   try{await D.rpc('panel_v30_editar_codigo_sucursal',{p_token:session,p_sucursal:s.id,p_codigo:form.elements.codigo.value.trim().toUpperCase(),p_codigo_anterior:old,p_motivo:form.elements.motivo.value.trim()});if(session!==token)return;D.clearCache();await context(true);toast('Identificador actualizado. Ya puedes usarlo en el Excel.');openBranchCodes(query);}
   catch(error){msg('v30-branch-code-status',error,true);}finally{if(b.isConnected)b.disabled=false;}
  };
 }
 let fieldSummary=null,fieldSession='',fieldAt=0,fieldPending=null;
 const browserField=()=>!window.DoctorAPK&&['visitador','supervisor','radiologo'].includes(role());
 function updateClock(){
  if(!browserField()||!fieldSummary||fieldSession!==token)return;
  const j=fieldSummary.jornada,now=Date.now()+(state.clockOffset||0),canEnd=!!j?.inicio&&!j.fin&&(j.salida_anticipada_aprobada===true||now-Date.parse(j.inicio)>=(fieldSummary.horas_requeridas===4?4:8)*3600000);
  if(['jornada','tracking','radioDay'].includes(view)){
   const fin=document.querySelector('[data-cmd="mark"][data-step="3"]');if(fin){fin.disabled=!canEnd;if(canEnd)state.step=3;}
   const stop=document.querySelector('[data-cmd="stopTrack"]');if(stop)stop.disabled=!state.track||!canEnd;
   let label=document.getElementById('v31-required-hours');if(!label){label=document.createElement('p');label.id='v31-required-hours';label.className='notice';document.getElementById('content')?.prepend(label);}const message='Jornada programada: '+(fieldSummary.horas_requeridas===4?4:8)+' horas'+(j?.fin?' · Finalizada':canEnd?' · Ya puedes finalizar jornada y tracking':'');if(label.textContent!==message)label.textContent=message;
  }
 }
 async function refreshBrowserField(force=false){
  if(!state||!token||!browserField())return;if(fieldSession!==token){fieldSummary=null;fieldAt=0;fieldSession=token;}if(fieldPending)return fieldPending;if(!force&&fieldSummary&&Date.now()-fieldAt<90000){updateClock();return;}
  const session=token;fieldPending=D.rpc('obtener_resumen_jornada',{p_token:session}).then(r=>{if(session!==token)return;fieldSummary=r;fieldAt=Date.now();if(r.jornada?.fin){const activeBefore=!!state.track;haltWatch();watch=null;state.track=null;if(activeBefore&&view==="tracking")queueMicrotask(()=>render());}state.horasRequeridas=r.horas_requeridas===4?4:8;state.clockOffset=Date.parse(r.server_time)-Date.now();if(r.jornada)state.jornada={...state.jornada,Inicio_Jornada:r.jornada.inicio,Inicio_Almuerzo:r.jornada.inicio_almuerzo,Fin_Almuerzo:r.jornada.fin_almuerzo,Salida:r.jornada.fin,salida_anticipada_aprobada:r.jornada.salida_anticipada_aprobada};updateClock();}).catch(()=>{}).finally(()=>{fieldPending=null;});return fieldPending;
 }
 setInterval(updateClock,1000);
 setInterval(()=>{if(!document.hidden)void refreshBrowserField();},90000);
 window.addEventListener('focus',()=>void refreshBrowserField());
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)void refreshBrowserField();});
 window.addEventListener('doctorWebTrackingClosed',event=>{if(window.DoctorAPK||!state?.track||event.detail?.sessionId!==state.track.ID)return;haltWatch();watch=null;state.track=null;void refreshBrowserField(true).then(()=>render());});
 const beforeClosureApi=api;
 api=async function(action,data={}){const result=await beforeClosureApi(action,data);if(!window.DoctorAPK&&action==='mark'&&Number(data.step)===3&&result?.jornada?.Salida){haltWatch();watch=null;state.track=null;state.jornada=result.jornada;state.step=4;fieldAt=0;}return result;};
 const beforeClosedGps=getGPS;
 getGPS=async function(...args){if(!window.DoctorAPK&&state?.jornada?.Salida&&state.today===day())throw Error('Jornada finalizada: el GPS está detenido.');return beforeClosedGps(...args);};
 const time=x=>x?new Date(x).toLocaleString('es-SV',{timeZone:'America/El_Salvador'}):'—';
 const day=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/El_Salvador'}).format(new Date());
 let ctx=null,ctxToken='',ctxAt=0,ctxPending=null,generation=0,incident=null,gallery=[],viewerPhotos=[],galleryIndex=0;
 let importRows=[],manual={supervisor:'',persona:'',departamento:'',servicio:'',fecha:day(),tipo:'VISITA ORDINARIA',query:'',selected:new Map()};
 const urls=new Map();let map30=null;
 let adminRoutes=[],adminRouteFilter={date:day(),employeeId:''};
 async function routeAdmin(action,data){if(role()!=='admin')throw Error('Solo Admin puede administrar rutas');const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(String(token).replace(/^v2:/,''))));return D.rpc('doctor_v2_admin_ruta',{p_clave:[...hash].map(n=>n.toString(16).padStart(2,'0')).join(''),p_accion:action,p_datos:data});}

 function teamRouteRemovalPanel(){
  if(role()!=='admin'||window.DoctorAndroid||window.DoctorAPK)return "";
  return '<section class="card"><h2>Rutas cargadas por supervisor</h2><form id="v30-team-routes" class="v30-grid v30-gap-4 md:v30-grid-cols-2"><label>Supervisor<select name="supervisor" required><option value="">Selecciona supervisor…</option>'+ctx.personal.filter(p=>p.rol==='supervisor').map(p=>personOption(p,'')).join('')+'</select></label><label>Fecha<input type="date" name="date" required value="'+esc30(adminRouteFilter.date)+'"></label><button type="submit">Ver rutas del supervisor y su equipo</button></form><p id="v30-team-route-status" role="status"></p></section>';
 }
 function bindTeamRouteRemoval(){
  const form=document.getElementById('v30-team-routes');
  if(!form||role()!=='admin')return;
  form.onsubmit=async event=>{
   event.preventDefault();
   const data=new FormData(form),supervisor=data.get('supervisor'),date=data.get('date'),session=token;
   const name=form.elements.supervisor.selectedOptions[0].textContent;
   const button=form.querySelector('button');
   const args={p_token:session,p_supervisor:supervisor,p_fecha:date};
   const current=()=>form.isConnected&&token===session&&role()==='admin';
   button.disabled=true;msg('v30-team-route-status','Consultando rutas del equipo…');
   try{
    const preview=await D.rpc('doctor_web_retirar_rutas_equipo',args);
    if(!current()||form.elements.supervisor.value!==supervisor||form.elements.date.value!==date)return;
    if(!preview.rutas.length){msg('v30-team-route-status','No hay rutas cargadas para ese supervisor o sus visitadores en la fecha seleccionada.');return;}
    const count=preview.rutas.length,people=new Set(preview.rutas.map(r=>r.personal)).size;
    msg('v30-team-route-status',count+' rutas de '+people+' personas.');
    showModal('Retirar rutas del equipo','<form id="v30-confirm-team-routes"><p><strong>'+esc30(name)+'</strong> · '+esc30(date)+'</p><p>Se retirarán '+count+' rutas de '+people+' personas. Se conservará el historial de visitas y GPS.</p><div class="v30-scroll"><ul>'+preview.rutas.map(r=>'<li>'+esc30(r.personal+' · '+r.nombre)+' · '+(r.rol==='supervisor'?'Supervisor':'Visitador')+' · '+r.sitios+' sitios</li>').join('')+'</ul></div><label>Motivo<textarea name="motivo" maxlength="1000" rows="2"></textarea></label><p id="v30-confirm-team-status" role="status"></p><button class="danger" type="submit">Confirmar y retirar '+count+' rutas</button></form>');
    document.getElementById('v30-confirm-team-routes').onsubmit=async e=>{
     e.preventDefault();
     if(!current())return;
     const confirm=e.currentTarget,submit=confirm.querySelector('button');
     submit.disabled=true;
     try{
      const result=await D.rpc('doctor_web_retirar_rutas_equipo',{...args,p_revision:preview.revision,p_motivo:confirm.elements.motivo.value});
      if(!current())return;
      if(confirm.isConnected)document.getElementById('modal').close();
      D.clearCache();
      await Promise.all([loadAdminRoutes(),loadAssignedRoutes()]);
      msg('v30-team-route-status',result.retiradas+' rutas retiradas.');
     }catch(error){msg('v30-confirm-team-status',error,true);}
     finally{submit.disabled=false;}
    };
   }catch(error){if(current())msg('v30-team-route-status',error,true);}
   finally{button.disabled=false;}
  };
 }
 function adminRoutesPage(){if(role()!=='admin')return;const box=document.getElementById('v30-tab-manage');if(!box)return;box.innerHTML='<section class="card"><h2>Rutas asignadas</h2><form id="v30-route-filter" class="v30-grid v30-gap-4 md:v30-grid-cols-2"><label>Fecha<input type="date" name="date" required value="'+adminRouteFilter.date+'"></label><label>Personal<select name="employeeId"><option value="">Todo el personal</option>'+ctx.personal.filter(p=>['visitador','supervisor'].includes(p.rol)).map(p=>personOption(p,adminRouteFilter.employeeId)).join('')+'</select></label><button>Consultar rutas</button></form><p id="v30-admin-route-status" role="status"></p><div id="v30-admin-route-list" class="v30-scroll"></div></section>';document.getElementById('v30-route-filter').onsubmit=e=>{e.preventDefault();adminRouteFilter={date:e.currentTarget.elements.date.value,employeeId:e.currentTarget.elements.employeeId.value};void loadAdminRoutes();};void loadAdminRoutes();}
 async function loadAdminRoutes(){if(role()!=='admin'||!document.getElementById('v30-admin-route-list'))return;const session=token;msg('v30-admin-route-status','Consultando rutas…');try{const r=await routeAdmin('panel',adminRouteFilter);if(token!==session||!document.getElementById('v30-admin-route-list'))return;adminRoutes=r.routes||[];document.getElementById('v30-admin-route-list').innerHTML='<table><thead><tr><th>Ruta</th><th>Personal</th><th>Fecha</th><th>Sitios</th><th>Estado</th><th>Acciones</th></tr></thead><tbody>'+adminRoutes.map(r=>'<tr><td>'+r.id+'</td><td>'+esc30(r.employeeId+' · '+r.employee)+'</td><td>'+esc30(r.date)+'</td><td>'+r.sites.length+'</td><td>'+esc30(r.status)+'</td><td>'+(!['ELIMINADA','CANCELADA'].includes(r.status)?'<button type="button" class="outline" data-v30-route-edit="'+r.id+'">Modificar</button> <button type="button" class="outline danger" data-v30-route-delete="'+r.id+'">Eliminar</button>':'Historial conservado')+'</td></tr>').join('')+'</tbody></table>';msg('v30-admin-route-status',adminRoutes.length+' rutas. Eliminar retira la asignación y conserva el historial de visitas y GPS.');}catch(error){msg('v30-admin-route-status',error,true);}}
 async function editAdminRoute(id,remove=false){if(role()!=='admin')return;let r=adminRoutes.find(r=>String(r.id)===String(id));if(!r){try{const result=await routeAdmin('panel',{date:assignedFilter.date,employeeId:assignedFilter.person||''});adminRoutes=result.routes||[];r=adminRoutes.find(r=>String(r.id)===String(id));}catch(error){toast(error.message,true);return;}}if(!r){toast('No se encontró la ruta. Actualiza las asignaciones.',true);return;}const selected=new Map(r.sites.map(s=>[s.id,s]));if(remove){showModal('Eliminar ruta '+r.id,'<form id="v30-route-delete-form"><p>Retirar la ruta de '+esc30(r.employeeId+' · '+r.employee)+' del '+esc30(r.date)+'. Se conservarán las visitas y los registros GPS existentes.</p><label>Motivo<textarea name="motivo" maxlength="1000" rows="2"></textarea></label><p id="v30-route-edit-status" role="status"></p><button class="danger">Eliminar ruta</button></form>');document.getElementById('v30-route-delete-form').onsubmit=async e=>{e.preventDefault();const b=e.currentTarget.querySelector('button');b.disabled=true;try{await routeAdmin('eliminar',{id:r.id,version:r.version,motivo:e.currentTarget.elements.motivo.value});document.getElementById('modal').close();D.clearCache();await loadAdminRoutes();await loadAssignedRoutes();toast('Ruta eliminada. El historial se conserva.');}catch(error){msg('v30-route-edit-status',error,true);}finally{b.disabled=false;}};return;}
 showModal('Modificar ruta '+r.id,'<form id="v30-route-editor" class="v30-panel"><p>'+esc30(r.employeeId+' · '+r.employee)+'</p><div class="v30-grid v30-gap-4 md:v30-grid-cols-2"><label>Fecha de la ruta<input type="date" name="fecha" required min="'+day()+'" value="'+esc30(r.date)+'"></label><label>Tipo de visita para los sitios<input name="tipo_visita" maxlength="120" placeholder="Conservar los tipos actuales"></label></div><label>Buscar sitio<input type="search" id="v30-edit-site-search"></label><div class="v30-scroll" id="v30-edit-route-sites">'+ctx.sitios.map(s=>{const old=selected.get(s.id);return '<label class="v30-site-row" data-route-site-name="'+esc30((s.id+' '+s.nombre+' '+s.servicio).toLowerCase())+'"><input type="checkbox" value="'+esc30(s.id)+'" '+(old?'checked':'')+' '+(old?.visited?'disabled':'')+'> '+esc30(s.id+' · '+s.nombre+' · '+s.servicio)+(old?.visited?' · Visitado (se conserva)':'')+'</label>';}).join('')+'</div><p id="v30-route-edit-status" role="status">Los sitios ya visitados se conservan.</p><button>Guardar cambios</button></form>');document.getElementById('v30-edit-site-search').oninput=e=>{const q=e.target.value.trim().toLowerCase();for(const label of document.querySelectorAll('[data-route-site-name]'))label.hidden=!label.dataset.routeSiteName.includes(q);};document.getElementById('v30-route-editor').onsubmit=async e=>{e.preventDefault();const form=e.currentTarget,b=form.querySelector('button'),sites=[...form.querySelectorAll('input[type=checkbox]:checked')].map(x=>x.value);b.disabled=true;try{await routeAdmin('guardar',{id:r.id,version:r.version,sites,fecha:form.elements.fecha.value,tipo_visita:form.elements.tipo_visita.value});document.getElementById('modal').close();D.clearCache();await loadAdminRoutes();await loadAssignedRoutes();toast('Ruta modificada.');}catch(error){msg('v30-route-edit-status',error,true);}finally{b.disabled=false;}};
 }
 document.addEventListener('click',e=>{const edit=e.target.closest('[data-v30-route-edit]'),remove=e.target.closest('[data-v30-route-delete]');if(!edit&&!remove)return;e.preventDefault();editAdminRoute((edit||remove).dataset[edit?'v30RouteEdit':'v30RouteDelete'],!!remove);});
 const iconNames=['file','link','calendar','person','pin','route','clock','phone','hospital','flask','pill','chart'];
 const extraPaths={link:'M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-2 2M14 11a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l2-2',hospital:'M5 22V4h14v18M2 22h20M9 8h6M12 5v6M10 22v-6h4v6',flask:'M9 3h6M10 3v7l-6 10a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1l-6-10V3M7 16h10',pill:'M4 20a6 6 0 0 1 0-8l8-8a6 6 0 0 1 8 8l-8 8a6 6 0 0 1-8 0M8 8l8 8',chart:'M4 3v18h17M8 17v-5M13 17V8M18 17V4'};
 function glyph(n){if(!extraPaths[n])return icon(n==='link'?'file':n);return '<svg class="ui-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="'+extraPaths[n]+'"/></svg>';}
 function msg(id,value,bad=false){const e=document.getElementById(id);if(e){e.textContent=value?.message||String(value||'');e.classList.toggle('v30-error',bad);}}
 async function context(force=false){
  if(ctxToken!==token){ctx=null;ctxAt=0;ctxToken=token;urls.clear();manual.selected.clear();}
  if(!force&&ctx&&Date.now()-ctxAt<900000)return ctx;if(ctxPending)return ctxPending;
  const session=token;D.setToken(session);
  ctxPending=D.rpc('panel_v30_contexto',{p_token:session}).then(r=>{if(token!==session)throw Error('La sesión cambió');ctx=r;ctxAt=Date.now();window.DoctorWeb30.dailyEnabled=!!(r.archivo_diario?.endpoint_lector&&r.archivo_diario.lector_hibrido_listo);if(ctx.archivo_diario?.endpoint_lector&&ctx.archivo_diario.lector_hibrido_listo)localStorage.setItem('doctorsv.archive.bridge',ctx.archivo_diario.endpoint_lector);renderNav();return ctx;}).finally(()=>{ctxPending=null;});return ctxPending;
 }
 function isFriday(){return ctx?.hoy===day()?ctx.viernes:new Intl.DateTimeFormat('en-US',{weekday:'long',timeZone:'America/El_Salvador'}).format(new Date())==='Friday';}
 function orderMenus(){
  const groups=[['Operaciones',['ejecutivo','operaciones','asistente','planificador']],['Monitoreo',['hubHome','incidencias','hubHistory','hubAnalytics','v76Reports','escalados','reportes','registros']],['Personal en campo',['hubPeople','equipo','hubMap','hubTrack','adminTracking','rutas','staffHistory','fieldReport','sitios','formularios']],['Recursos humanos',['p4Marks','hubMarks','adminAttendance','horasJornada','v30Weekend','v30Closures','jornada','v76PermitsDate','hubPermits','hubApprovals','adminPermissions','permisos','radioMarks']],['Administración',['usuarios','zonas','hubBranches','formulariosAdmin','v30Links','p4Logs','v30Archive']]];
  const paths={home:'M3 10l9-7 9 7v11h-6v-7H9v7H3Z',clock:'M12 8v5l3 2M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0',person:'M20 21v-2a7 7 0 0 0-14 0v2M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0',route:'M6 3a3 3 0 1 0 0 6h12a3 3 0 1 1 0 6H6a3 3 0 1 0 0 6',file:'M6 2h8l5 5v15H6ZM14 2v6h5M9 12h7M9 16h7',exit:'M10 17l5-5-5-5m5 5H3m9-8h8v16h-8',settings:'M12 3v3M12 18v3M3 12h3M18 12h3M6 6l2 2M16 16l2 2M6 18l2-2M16 8l2-2M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0'};
  const svg=type=>'<svg class="ui-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+(paths[type]||paths.file)+'"/></svg>';
  const field=['visitador','supervisor','radiologo'].includes(role()),fieldOrder=['home','personalDashboard','miDashboard','tracking','jornada','radioDay','sitios','formularios','incidencias','permisos','solicitarCierre'];
  for(const id of ['nav','doctor-rail-nav']){
   const nav=document.getElementById(id);if(!nav)continue;const compact=id==='doctor-rail-nav',seen=new Set(),items=[],actions=[];let logout=null;const sign=nav.querySelector('#dsv-side-signoff');
   for(const button of [...nav.querySelectorAll('button')]){
    const key=button.dataset.view||(button.hasAttribute('data-field-home33')?'home':'');
    if(role()==='monitoreo'&&['ejecutivo','operaciones','asistente','planificador'].includes(key))continue;
    const signature=key||JSON.stringify([button.dataset.cmd,button.dataset.hub,button.textContent.trim(),button.title]);if(seen.has(signature))continue;seen.add(signature);
    const text=button.textContent.trim()||button.getAttribute('aria-label')||button.title||key;button.title=button.title||text;button.setAttribute('aria-label',text);
    if(!button.querySelector('svg'))button.insertAdjacentHTML('afterbegin',svg(button.dataset.cmd==='logout'?'exit':/hora|jornada|permiso|cierre/i.test(text)?'clock':/ruta|tracking|mapa|sitio/i.test(text)?'route':/personal|usuario|equipo/i.test(text)?'person':/resumen|tablero/i.test(text)?'home':key?'file':'settings'));
    if(button.dataset.cmd==='logout'){logout=button;continue;}
    if(key)items.push({button,key,text});else actions.push(button);
   }
   const fragment=document.createDocumentFragment();
   if(field){items.sort((a,b)=>(fieldOrder.indexOf(a.key)<0?999:fieldOrder.indexOf(a.key))-(fieldOrder.indexOf(b.key)<0?999:fieldOrder.indexOf(b.key)));for(const item of items)fragment.append(item.button);}
   else {
    for(const item of items.filter(x=>['home','personalDashboard','miDashboard'].includes(x.key)))fragment.append(item.button);
    const used=new Set(['home','personalDashboard','miDashboard']);
    for(const [title,keys]of groups){const selected=items.filter(x=>keys.includes(x.key)).sort((a,b)=>keys.indexOf(a.key)-keys.indexOf(b.key));if(!selected.length)continue;const details=document.createElement('details');details.className='nav-fold ordered-module';details.open=true;const heading=document.createElement('summary');heading.innerHTML=svg(title==='Recursos humanos'?'clock':title==='Personal en campo'?'route':title==='Administración'?'settings':'file')+'<span>'+title+'</span>';details.append(heading);for(const item of selected){used.add(item.key);details.append(item.button);}fragment.append(details);}
    for(const item of items.filter(x=>!used.has(x.key)))fragment.append(item.button);
   }
   const footer=document.createElement('div');footer.className='doctor-side-footer ordered-footer';for(const button of actions)footer.append(button);if(logout)footer.append(logout);fragment.append(footer);if(sign)fragment.append(sign);nav.replaceChildren(fragment);
  }
 }
 const navBefore=renderNav;
 renderNav=function(...args){const r=navBefore(...args);if(!state?.user)return r;for(const id of ['nav','doctor-rail-nav']){
  const nav=document.getElementById(id);if(!nav)continue;
  for(const b of nav.querySelectorAll('[data-view="rutas"],[data-view="v30Weekend"],[data-view="v30Links"]'))if((b.dataset.view==='rutas'&&!canRoutes())||(b.dataset.view==='v30Weekend'&&!canRoutes())||(b.dataset.view==='v30Links'&&role()!=='admin'))b.remove();
  for(const b of nav.querySelectorAll('[data-view=v30Closures]'))if(!canClose())b.remove();for(const b of nav.querySelectorAll('[data-view=v76PermitsDate]'))if(window.DoctorAPK||!['admin','monitoreo'].includes(role()))b.remove();for(const b of nav.querySelectorAll('[data-view=v76Reports]'))if(window.DoctorAPK||!['admin','monitoreo','gerencia'].includes(role()))b.remove();
  const items=[...(!window.DoctorAPK&&['admin','monitoreo'].includes(role())?[["v76PermitsDate","Permisos de mañana"]]:[]),...(!window.DoctorAPK&&['admin','monitoreo','gerencia'].includes(role())?[["v76Reports","Reportería"]]:[]),...(canRoutes()?[['rutas','Asignación de rutas'],['v30Weekend','Jornada fin de semana · 4h / 8h']]:[]),...(canClose()?[['v30Closures','Cierre anticipado']]:[]),...(role()==='admin'?[['v30Links','Formularios · enlaces externos'],['v30Archive','Archivo diario · Drive']]:[])];
  for(const [key,label]of items)if(!nav.querySelector('[data-view="'+key+'"]')){const b=document.createElement('button');b.type='button';b.dataset.cmd='nav';b.dataset.view=key;b.textContent=label;nav.append(b);}
  for(const b of nav.querySelectorAll('[data-view]')){const active=b.dataset.view===view;b.classList.toggle('active',active);if(active)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');}
 }orderMenus();return r;};
 const renderBefore=render;
 render=function(...args){generation++;if(window.DoctorAPK&&['v76PermitsDate','v76Reports'].includes(view))view='home';if(state?.user&&!window.DoctorAPK&&['v76PermitsDate','v76Reports'].includes(view)){clearInterval(hubTimer);hubTimer=null;renderNav();window.DoctorReports76.render(view);return;}if(state?.user&&['rutas','v30Weekend','v30Links','v30Archive','v30Closures'].includes(view)){
  clearInterval(hubTimer);hubTimer=null;renderNav();const content=document.getElementById('content');content.innerHTML='<div class="v30-panel" role="status">Cargando catálogos…</div>';const g=generation;
  void context().then(()=>{if(g!==generation)return;if(view==='rutas')routesPage();else if(view==='v30Weekend')weekendPage();else if(view==='v30Closures')closurePage();else if(view==='v30Archive')archivePage();else linksPage();}).catch(e=>{if(g===generation)content.innerHTML='<p role="alert">'+esc30(e.message)+'</p><button data-v30-refresh>Reintentar</button>';});return;
 }
 const r=renderBefore(...args);if(state?.user){void context().catch(()=>{});void refreshBrowserField();if(['formularios','formulariosAdmin'].includes(view))void appendLinks();queueMicrotask(decorateMarks);}return r;};
 window.DoctorWeb30={context,getPeople:()=>ctx?.personal||[],ready:true,openIncident:openIncident30,glyph};
 let closureRows=[];
 async function closurePage(){
  if(!canClose()){view='home';render();return;}
  document.getElementById('content').innerHTML='<div class="v30-panel">'+header('Cierre anticipado','Admin y Monitoreo · todo cierre requiere motivo y queda auditado.')+'<section class="card"><p>Autorizar habilita al titular para finalizar con las reglas GPS. Finalizar administrativamente cierra jornada y tracking sin simular una nueva captura GPS.</p><button type="button" class="outline" data-v68-refresh-closures>Actualizar</button><p id="v68-close-status" role="status">Consultando jornadas abiertas…</p><div id="v68-close-list" class="v30-scroll"></div></section></div>';
  document.querySelector('[data-v68-refresh-closures]').onclick=()=>void closurePage();
  const session=token;try{const r=await D.rpc('doctor_cierre_gestion',{p_token:session,p_accion:'listar'});if(token!==session||view!=='v30Closures')return;closureRows=r.rows||[];document.getElementById('v68-close-list').innerHTML=closureRows.length?'<table><thead><tr><th>Personal</th><th>Fecha / inicio</th><th>Estado</th><th>Solicitud</th><th>Acción</th></tr></thead><tbody>'+closureRows.map((x,i)=>'<tr><td>'+esc30(x.personal_id+' · '+x.nombre)+'</td><td>'+esc30(x.fecha)+'<br>'+esc30(time(x.inicio))+'</td><td>'+esc30(x.salida_anticipada_aprobada?'Autorizado · pendiente de marcación':'Abierto')+'</td><td>'+esc30(x.solicitud_motivo||'Sin solicitud')+'</td><td><button type="button" class="outline" data-v68-close="'+i+'">Gestionar cierre</button></td></tr>').join('')+'</tbody></table>':'<p>No hay jornadas ni sesiones de tracking abiertas.</p>';msg('v68-close-status',closureRows.length+' registros abiertos.');}catch(error){msg('v68-close-status',error,true);}
 }
 document.addEventListener('click',event=>{const button=event.target.closest('[data-v68-close]');if(!button||!canClose())return;event.preventDefault();const row=closureRows[Number(button.dataset.v68Close)];if(!row)return;showModal('Cierre anticipado · '+row.personal_id,'<form id="v68-close-control" class="v30-panel"><p>'+esc30(row.nombre)+' · '+esc30(row.fecha)+'</p><label>Operación<select name="accion">'+(row.jornada_id?'<option value="autorizar">Autorizar al titular para finalizar en sitio verificado</option>':'')+'<option value="finalizar">Finalizar administrativamente jornada y tracking</option></select></label><label>Motivo obligatorio<textarea name="motivo" required minlength="10" maxlength="1500" rows="3"></textarea></label><p id="v68-close-result" role="status"></p><div class="modal-foot"><button type="button" class="outline" data-cmd="close">Cancelar</button><button type="submit">Confirmar</button></div></form>');document.getElementById('v68-close-control').onsubmit=async e=>{e.preventDefault();e.stopPropagation();const form=e.currentTarget,b=form.querySelector('[type=submit]');b.disabled=true;try{const result=await D.rpc('doctor_cierre_gestion',{p_token:token,p_accion:form.elements.accion.value,p_personal:row.personal_id,p_fecha:row.fecha,p_motivo:form.elements.motivo.value.trim()});void wakeNotice31();D.clearCache();closeModal();toast(result.mensaje||'Cierre actualizado');await closurePage();}catch(error){msg('v68-close-result',error,true);}finally{b.disabled=false;}};});

 function archivePage(){if(role()!=='admin'){view='home';render();return;}const c=ctx.archivo_diario||{};document.getElementById('content').innerHTML='<div class="v30-panel">'+header('Archivo diario · Google Drive','Respaldos de más de 24 horas, con verificación antes de purgar.')+'<section class="card"><p><strong>Retención:</strong> '+(c.retencion_horas||24)+' horas</p><p>Worker: '+(c.worker_habilitado?'habilitado':'pendiente de instalar en Apps Script')+' · Lector: '+(c.lector_hibrido_listo?'verificado':'pendiente de verificar')+' · Purga: '+(c.purga_habilitada?'habilitada':'desactivada')+'</p><button class="outline" data-v30-refresh>Actualizar estado</button></section><form id="v30-archive-form" class="card"><h2>Comprobar lectura autenticada desde Drive</h2><label>Tipo de datos<select name="tipo"><option>RUTAS_GPS</option><option>JORNADAS_MARCACIONES</option><option>INCIDENCIAS</option><option>LOGS</option></select></label><label>Personal<select name="usuario"><option value="">Todos los autorizados</option>'+ctx.personal.map(p=>personOption(p,'')).join('')+'</select></label><div class="v30-grid v30-gap-4 md:v30-grid-cols-2"><label>Desde<input name="desde" type="date" required value="'+new Date(Date.now()-7*86400000).toISOString().slice(0,10)+'"></label><label>Hasta<input name="hasta" type="date" required value="'+day()+'"></label></div><button '+(!c.endpoint_lector?'disabled':'')+'>Leer copia institucional</button><p id="v30-archive-status" role="status"></p><pre id="v30-archive-results" style="white-space:pre-wrap;overflow-wrap:anywhere;max-height:360px;overflow:auto"></pre></form></div>';
 document.getElementById('v30-archive-form').onsubmit=async e=>{e.preventDefault();const f=e.currentTarget,d=new FormData(f);if((Date.parse(d.get('hasta'))-Date.parse(d.get('desde')))/86400000>31){msg('v30-archive-status','Consulta un máximo de 31 días.',true);return;}const b=f.querySelector('button');b.disabled=true;try{const response=await fetch(c.endpoint_lector,{method:'POST',headers:{'Content-Type':'text/plain;charset=UTF-8'},credentials:'omit',body:JSON.stringify({op:'diario_datos',token:String(token).replace(/^v2:/,''),tipo:d.get('tipo'),usuario:d.get('usuario')||null,desde:d.get('desde'),hasta:d.get('hasta')})});const r=await response.json();if(!r.ok)throw Error(r.error);document.getElementById('v30-archive-results').textContent=JSON.stringify(r.rows,null,2);msg('v30-archive-status',r.rows.length?r.rows.length+' registros leídos y comprobados desde Drive.':'Todavía no hay copias verificadas en ese rango.');}catch(e){msg('v30-archive-status',e,true);}finally{b.disabled=false;}};
 }
 function safeLink(url){try{const u=new URL(url);return u.protocol==='https:'?u.href:null;}catch{return null;}}
 const externalInk=l=>{const hex=externalColor(l).slice(1);const rgb=[0,2,4].map(i=>{const v=parseInt(hex.slice(i,i+2),16)/255;return v<=0.04045?v/12.92:((v+0.055)/1.055)**2.4;});const lum=0.2126*rgb[0]+0.7152*rgb[1]+0.0722*rgb[2];return lum>0.179?'#000000':'#ffffff';};
 const externalColor=l=>/^#[0-9a-fA-F]{6}$/.test(l.color||'')?l.color:'#2563eb';
 function externalLinks(c){const seen=new Set();return (c?.enlaces||[]).filter(l=>{const url=safeLink(l.url_externa);if(!l.activo||!url||seen.has(url))return false;seen.add(url);return true;});}
 async function appendLinks(){const g=generation;try{const c=await context();if(g!==generation||!['formularios','formulariosAdmin'].includes(view))return;const host=document.getElementById('content');host.querySelector('#v30-external-links')?.remove();host.querySelector('#field30-links')?.remove();host.querySelectorAll('[data-field30-link]').forEach(e=>e.remove());host.querySelectorAll('[data-v30-external-link]').forEach(e=>e.remove());let grid=host.querySelector('.choices');if(!grid){grid=document.createElement('div');grid.className='choices';host.append(grid);}for(const link of externalLinks(c)){const url=safeLink(link.url_externa);if(!url)continue;const a=document.createElement('a');a.className='form-choice';a.style.setProperty('--external-color',externalColor(link));a.style.setProperty('--external-ink',externalInk(link));a.dataset.v30ExternalLink=link.id;a.href=url;a.target='_blank';a.rel='noopener noreferrer';a.innerHTML='<span class="symbol">'+glyph(link.icono)+'</span><strong>'+esc30(link.titulo)+'</strong><span>Enlace externo ↗</span>';grid.append(a);}if(role()==='admin'){const box=document.createElement('div');box.id='v30-external-links';box.innerHTML='<button type="button" class="outline" data-v30-open-links>Administrar enlaces externos</button>';host.append(box);}}catch(error){toast(error.message,true);}}
 const externalHost=document.getElementById('content');let externalScheduled=false;if(externalHost)new MutationObserver(()=>{if(externalScheduled||!['formularios','formulariosAdmin'].includes(view))return;const needed=externalLinks(ctx).length;if(!needed||externalHost.querySelectorAll('[data-v30-external-link]').length===needed&&!externalHost.querySelector('#field30-links,[data-field30-link]'))return;externalScheduled=true;queueMicrotask(()=>{void appendLinks().finally(()=>{externalScheduled=false;});});}).observe(externalHost,{childList:true,subtree:true});
 function linksPage(){if(role()!=='admin'){view='home';render();return;}document.getElementById('content').innerHTML='<div class="v30-panel">'+header('Formularios · enlaces externos','Publica enlaces HTTPS con título e icono.')+'<div class="row between"><button data-v30-link-new>Agregar enlace</button><button class="outline" data-v30-refresh>Actualizar</button></div><div class="v30-grid v30-gap-4 md:v30-grid-cols-2">'+ctx.enlaces.map(l=>'<section class="card"><div class="row">'+glyph(l.icono)+'<h2>'+esc30(l.titulo)+'</h2></div><p>'+esc30(l.url_externa)+'</p><p>'+esc30(l.activo?'Publicado':'Eliminado / oculto')+'</p><button data-v30-link-edit="'+l.id+'">Editar</button> '+(l.activo?'<button class="outline" data-v30-link-delete="'+l.id+'">Eliminar</button>':'')+'</section>').join('')+'</div></div>';}
 function editLink(id){if(role()!=='admin')return;const l=ctx.enlaces.find(x=>x.id===id)||{titulo:'',url_externa:'',icono:'link',color:'#2563eb',orden:ctx.enlaces.length,activo:true};showModal(id?'Editar enlace':'Agregar enlace','<form id="v30-link-form" class="v30-panel p4-form"><label>Nombre / título<input name="titulo" required maxlength="160" value="'+esc30(l.titulo)+'"></label><label>URL completa HTTPS<input type="url" name="url" required value="'+esc30(l.url_externa)+'" placeholder="https://"></label><label>Color de la tarjeta<input type="color" name="color" value="'+externalColor(l)+'" required></label><fieldset><legend>Icono</legend><div class="v30-icons">'+iconNames.map(n=>'<label title="'+n+'"><input type="radio" name="icono" value="'+n+'" '+(n===l.icono?'checked':'')+' required>'+glyph(n)+'<span>'+n+'</span></label>').join('')+'</div></fieldset><label>Orden<input name="orden" type="number" value="'+l.orden+'" required></label><label class="row"><input name="activo" type="checkbox" '+(l.activo?'checked':'')+'>Publicado</label><p id="v30-link-status" role="status"></p><div class="modal-foot"><button type="button" data-cmd="close" class="outline">Cancelar</button><button>Guardar enlace</button></div></form>');
 document.getElementById('v30-link-form').onsubmit=async e=>{e.preventDefault();const f=e.currentTarget,data=new FormData(f),url=safeLink(data.get('url'));if(!url){msg('v30-link-status','Usa una URL HTTPS completa.',true);return;}const b=f.querySelector('button:not([type=button])');b.disabled=true;try{await D.rpc('formularios_enlaces_operar',{p_token:token,p_accion:'guardar',p_datos:{...(id?{id}:{}),titulo:data.get('titulo').trim(),url_externa:url,icono:data.get('icono'),color:data.get('color'),orden:Number(data.get('orden')),activo:data.get('activo')==='on'}});ctxAt=0;await context(true);closeModal();render();toast('Enlace guardado.');}catch(e){msg('v30-link-status',e,true);}finally{b.disabled=false;}};
 }
 async function deleteLink(id){if(role()!=='admin'||!confirm('¿Eliminar este enlace de Formularios? Quedará oculto y podrás recuperarlo al editarlo.'))return;try{await D.rpc('formularios_enlaces_operar',{p_token:token,p_accion:'eliminar',p_datos:{id}});await context(true);render();}catch(e){toast(e.message,true);}}

 let weekendDate='',weekendUntil='';
 function weekendPage(){if(!canRoutes()){view='home';render();return;}
 const people=ctx.personal.filter(p=>['visitador','supervisor'].includes(p.rol)&&(role()!=='supervisor'||p.id===ctx.actor.id||p.supervisor_id===ctx.actor.id));
 weekendDate||=ctx.sabado;if(ctx._weekendLoadedDate!==weekendDate){const selected=weekendDate,session=token;document.getElementById('content').innerHTML='<p role="status">Cargando programación de '+esc30(selected)+'…</p>';void D.rpc('panel_fin_semana_fecha',{p_token:session,p_sabado:selected}).then(r=>{if(token!==session||view!=='v30Weekend'||weekendDate!==selected)return;ctx.programacion=r.programacion;ctx._weekendLoadedDate=selected;weekendPage();}).catch(e=>{if(view==='v30Weekend')document.getElementById('content').textContent=e.message;});return;}const sun=new Date(Date.parse(weekendDate+'T00:00:00Z')+86400000).toISOString().slice(0,10);
 document.getElementById('content').innerHTML='<div class="v30-panel">'+header('Fin de semana · 4h / 8h','Selecciona cualquier fin de semana futuro. Cada supervisor programa únicamente su jornada y la de su equipo.')+'<form id="v30-week-choice" class="card"><label>Sábado del fin de semana<input name="week" type="date" required value="'+esc30(weekendDate)+'"></label><button>Ver fin de semana</button></form><form id="v30-weekend"><div class="row between"><label>Buscar personal<input id="v30-week-search" type="search"></label><label>Repetir cada fin de semana hasta (opcional)<input name="repeatUntil" type="date" value="'+esc30(weekendUntil)+'"></label></div><p>Sin fecha de repetición se guarda solo este sábado y domingo. Con repetición se copia la duración elegida a cada sábado y domingo hasta esa fecha (máximo un año por operación).</p><div class="v30-scroll"><table><thead><tr><th>Personal</th><th>Sábado '+esc30(weekendDate)+'</th><th>Domingo '+sun+'</th></tr></thead><tbody>'+people.map(p=>'<tr data-v30-week-person="'+esc30((p.id+' '+p.nombre).toLowerCase())+'"><td><strong>'+esc30(p.id+' · '+p.nombre)+'</strong></td>'+[weekendDate,sun].map(date=>{const old=ctx.programacion.find(x=>x.usuario_id===p.id&&x.fecha===date)?.duracion||'';return '<td><select '+(date<ctx.hoy?'disabled ':'')+'aria-label="'+esc30(p.nombre+' '+date)+'" data-person="'+p.id+'" data-date="'+date+'" data-original="'+old+'"><option value="" '+(old?'disabled':'')+'>Sin programar</option><option value="4_horas" '+(old==='4_horas'?'selected':'')+'>4 horas · media jornada</option><option value="8_horas" '+(old==='8_horas'?'selected':'')+'>8 horas · jornada completa</option></select></td>';}).join('')+'</tr>').join('')+'</tbody></table></div><p id="v30-week-status" role="status"></p><button type="submit">Guardar programación</button></form></div>';
 document.getElementById('v30-week-choice').onsubmit=async e=>{e.preventDefault();const date=e.currentTarget.elements.week.value;if(new Date(date+'T00:00:00Z').getUTCDay()!==6){msg('v30-week-status','Selecciona un sábado.',true);return;}try{const r=await D.rpc('panel_fin_semana_fecha',{p_token:token,p_sabado:date});if(view!=='v30Weekend')return;weekendDate=date;ctx.programacion=r.programacion;ctx._weekendLoadedDate=date;weekendPage();}catch(error){msg('v30-week-status',error,true);}};
 document.getElementById('v30-week-search').oninput=e=>{const q=e.target.value.trim().toLowerCase();for(const tr of document.querySelectorAll('[data-v30-week-person]'))tr.hidden=!tr.dataset.v30WeekPerson.includes(q);};
 document.getElementById('v30-weekend').onsubmit=async e=>{e.preventDefault();const form=e.currentTarget;weekendUntil=form.elements.repeatUntil.value;const start=Date.parse(weekendDate+'T00:00:00Z'),end=weekendUntil?Date.parse(weekendUntil+'T00:00:00Z'):start+86400000;if(end<start||end-start>366*86400000){msg('v30-week-status','Elige una fecha de repetición desde el sábado seleccionado y hasta un año después.',true);return;}const selected=[...form.querySelectorAll('select[data-person]')].filter(s=>!s.disabled&&s.value&&(weekendUntil||s.value!==s.dataset.original)),rows=[];for(const s of selected)for(let date=Date.parse(s.dataset.date+'T00:00:00Z');date<=end;date+=7*86400000)rows.push({usuario_id:s.dataset.person,fecha:new Date(date).toISOString().slice(0,10),duracion:s.value});if(!rows.length){msg('v30-week-status','Selecciona 4 u 8 horas para el personal.');return;}const b=form.querySelector('[type=submit]');b.disabled=true;let total=0,errors=[];try{for(let i=0;i<rows.length;i+=400){msg('v30-week-status','Guardando '+Math.min(i+400,rows.length)+' de '+rows.length+' asignaciones…');const r=await D.rpc('programar_fin_semana_batch',{p_token:token,p_programacion:rows.slice(i,i+400)});total+=r.guardadas;errors.push(...(r.errores||[]));}const r=await D.rpc('panel_fin_semana_fecha',{p_token:token,p_sabado:weekendDate});ctx.programacion=r.programacion;ctx._weekendLoadedDate=weekendDate;if(view==='v30Weekend'){weekendPage();msg('v30-week-status',total+' asignaciones guardadas'+(errors.length?' · '+errors.map(x=>x.usuario_id+' '+x.fecha+': '+x.error).join('; '):''),!!errors.length);}}catch(error){msg('v30-week-status',total+' guardadas. '+error.message,true);}finally{b.disabled=false;}};
 }

 function routesPage(){if(!canRoutes()){view='home';render();return;}document.getElementById('content').innerHTML='<div class="v30-panel">'+header('Asignación de rutas','Carga Excel o agrega sitios manualmente; la validación final se realiza en Supabase.')+'<div class="v30-tabs" role="tablist"><button type="button" role="tab" aria-selected="true" data-v30-tab="manual">Asignación manual</button><button type="button" role="tab" aria-selected="false" data-v30-tab="excel">Carga masiva por Excel</button>'+(role()==='admin'?'<button type="button" role="tab" aria-selected="false" data-v30-tab="manage">Modificar / eliminar rutas</button>':'')+'<button type="button" class="outline" data-v30-refresh>Actualizar catálogo</button><button type="button" class="outline" data-v30-catalog-export>Descargar códigos de sitios</button></div><section id="v30-tab-manual"></section><section id="v30-tab-excel" hidden></section>'+(role()==='admin'?'<section id="v30-tab-manage" hidden></section>':'') +teamRouteRemovalPanel()+'<section id="v30-assigned" class="card"></section></div>';manualPage();excelPage();assignedRoutesPage();bindTeamRouteRemoval();if(role()==='admin'){adminRoutesPage();const codes=document.createElement('button');codes.type='button';codes.className='outline';codes.textContent='Editar códigos de sucursales';codes.onclick=()=>openBranchCodes();document.querySelector('.v30-tabs').append(codes);}}
 function personOption(p,selected){return '<option value="'+esc30(p.id)+'" '+(p.id===selected?'selected':'')+'>'+esc30(p.id+' · '+p.nombre+' · '+p.rol)+'</option>';}
 function manualPage(){if(role()==='supervisor')manual.supervisor=ctx.actor.id;const supervisors=ctx.personal.filter(p=>p.rol==='supervisor');const users=ctx.personal.filter(p=>['visitador','supervisor'].includes(p.rol)&&(p.id===manual.supervisor||p.supervisor_id===manual.supervisor));
 document.getElementById('v30-tab-manual').innerHTML='<form id="v30-manual" class="card"><div class="v30-grid v30-gap-4 md:v30-grid-cols-2"><label>Supervisor responsable<select name="supervisor" '+(role()==='supervisor'?'disabled':'')+'><option value="">Selecciona supervisor…</option>'+supervisors.map(p=>personOption(p,manual.supervisor)).join('')+'</select></label><label>Visitador / supervisor de ruta<select name="persona"><option value="">Selecciona personal…</option>'+users.map(p=>personOption(p,manual.persona)).join('')+'</select></label><label>Departamento<select name="departamento"><option value="">Todos los departamentos</option>'+ctx.departamentos.map(d=>'<option value="'+d.id+'" '+(d.id===manual.departamento?'selected':'')+'>'+esc30(d.nombre)+'</option>').join('')+'</select></label><label>Servicio<select name="servicio"><option value="">Todos los servicios</option>'+ctx.servicios.map(s=>'<option value="'+esc30(s.id)+'" '+(s.id===manual.servicio?'selected':'')+'>'+esc30(s.nombre)+'</option>').join('')+'</select></label><label>Fecha visita ideal<input name="fecha" type="date" required value="'+manual.fecha+'"></label><label>Tipo de visita<input name="tipo" required maxlength="120" list="v30-visitas" value="'+esc30(manual.tipo)+'"><datalist id="v30-visitas"><option>VISITA ORDINARIA</option><option>SALA FOCO</option><option>SEGUIMIENTO</option><option>SUPERVISIÓN</option></datalist></label></div><label>Buscar sitios<input id="v30-site-search" type="search" value="'+esc30(manual.query)+'"></label><p id="v30-site-count" role="status"></p><div id="v30-sites" class="v30-scroll v30-sites"></div><section><h2>Sitios seleccionados</h2><div id="v30-selected"></div></section><p id="v30-route-status" role="status"></p><button>Asignar ruta</button></form>';
 const form=document.getElementById('v30-manual');form.onchange=e=>{const n=e.target.name;if(n==='supervisor'){manual.supervisor=e.target.value;manual.persona='';manual.selected.clear();manualPage();}else if(n==='persona'){manual.persona=e.target.value;manual.selected.clear();drawSites();drawSelected();}else if(['departamento','servicio'].includes(n)){manual[n]=e.target.value;drawSites();}else if(n==='fecha'||n==='tipo')manual[n]=e.target.value;};
 document.getElementById('v30-site-search').oninput=e=>{manual.query=e.target.value;drawSites();};
 form.onsubmit=async e=>{e.preventDefault();manual.fecha=form.elements.fecha.value;manual.tipo=form.elements.tipo.value.trim().toUpperCase();const rows=[...manual.selected.values()].map(s=>({sitio_id:s.id,sucursal:s.nombre,visitador_id:manual.persona,supervisor_id:manual.supervisor,fecha_visita:manual.fecha,tipo_visita:manual.tipo}));if(!rows.length||!manual.persona){msg('v30-route-status','Selecciona personal y al menos un sitio.',true);return;}const errors=rows.flatMap(r=>V.validateRoute(r,ctx));if(errors.length){msg('v30-route-status',[...new Set(errors)].join('; '),true);return;}await saveRoutes(rows,'v30-route-status',form.querySelector('button:not([type=button])'));};drawSites();drawSelected();
 }
 function routeScopeAllows(s,target){if(role()!=='supervisor'||!target)return true;const assigned=ctx.sitios_asignados_supervisor||[];return (assigned.length?assigned.includes(s.id):s.departamento_id===target.departamento_id)&&(target.servicios==null||target.servicios.includes(s.servicio));}
 function drawSites(){const query=manual.query.trim().toLowerCase();const target=ctx.personal.find(p=>p.id===manual.persona);const sites=ctx.sitios.filter(s=>(!manual.departamento||s.departamento_id===manual.departamento)&&(!manual.servicio||s.servicio===manual.servicio)&&(!query||(branchCode(s)+' '+s.id+' '+s.nombre).toLowerCase().includes(query))&&routeScopeAllows(s,target));
 document.getElementById('v30-site-count').textContent=sites.length+' sitios disponibles · '+manual.selected.size+' seleccionados';document.getElementById('v30-sites').innerHTML=sites.length?'<table><thead><tr><th>Agregar</th><th>Sitio</th><th>Servicio</th></tr></thead><tbody>'+sites.map(s=>'<tr><td><input type="checkbox" data-v30-site="'+esc30(s.id)+'" aria-label="Agregar '+esc30(s.nombre)+'" '+(manual.selected.has(s.id)?'checked':'')+' '+(!manual.persona?'disabled':'')+'></td><td><strong>'+esc30(branchCode(s))+'</strong> · '+esc30(s.nombre)+'</td><td>'+esc30(ctx.servicios.find(x=>x.id===s.servicio)?.nombre||s.servicio)+'</td></tr>').join('')+'</tbody></table>':'<p>No hay sitios para estos filtros.</p>';
 for(const box of document.querySelectorAll('[data-v30-site]'))box.onchange=()=>{const s=ctx.sitios.find(s=>s.id===box.dataset.v30Site);if(box.checked)manual.selected.set(s.id,s);else manual.selected.delete(s.id);drawSelected();};}
 function drawSelected(){const host=document.getElementById('v30-selected');if(!host)return;host.innerHTML=manual.selected.size?'<ul class="v30-selected">'+[...manual.selected.values()].map(s=>'<li><span><strong>'+esc30(branchCode(s))+'</strong> · '+esc30(s.nombre)+'<small>'+esc30(s.servicio)+'</small></span><button type="button" class="outline" data-v30-remove-site="'+esc30(s.id)+'">Quitar</button></li>').join('')+'</ul>':'<p class="muted">Los sitios que agregues aparecerán aquí y podrás quitarlos individualmente.</p>';for(const b of host.querySelectorAll('[data-v30-remove-site]'))b.onclick=()=>{manual.selected.delete(b.dataset.v30RemoveSite);drawSites();drawSelected();};}
 function excelPage(){document.getElementById('v30-tab-excel').innerHTML='<section class="card"><h2>PLANTILLA_VISITAS_VISITADOR.xlsx</h2><p>Usa el código del Roll Out en IDENTIFICADOR INTERNO SUCURSAL. Si un código pertenece a varios servicios, agrega la columna SERVICIO. Se procesan hasta 500 filas de la primera hoja.</p><label>Archivo Excel<input id="v30-excel-file" type="file" accept=".xlsx"></label><p id="v30-excel-status" role="status"></p><div id="v30-excel-preview" class="v30-scroll"></div><button id="v30-excel-confirm" disabled>Confirmar filas válidas</button></section>';
 document.getElementById('v30-excel-file').onchange=async e=>{try{const f=e.target.files[0];if(!f)return;if(f.size>10*1024*1024||!f.name.toLowerCase().endsWith('.xlsx'))throw Error('Selecciona un archivo XLSX de hasta 10 MiB');msg('v30-excel-status','Leyendo primera hoja…');await V.loadSheetJS();const r=V.parseRoutesWorkbook(await f.arrayBuffer(),ctx);importRows=r.rows;drawPreview(r.sheetName);}catch(e){importRows=[];document.getElementById('v30-excel-confirm').disabled=true;msg('v30-excel-status',e,true);}};
 document.getElementById('v30-excel-confirm').onclick=async e=>{const valid=importRows.filter(r=>!r.errors.length);if(!valid.length)return;const r=await saveRoutes(valid,'v30-excel-status',e.currentTarget);if(r?.errores?.length){for(const error of r.errores){const row=valid[error.fila-1];if(row)row.errors.push(error.error);}drawPreview('Primera hoja');msg('v30-excel-status',r.insertadas+' insertadas, '+r.actualizadas+' actualizadas; revisa los errores de Supabase.',true);}};
 }
 function drawPreview(sheet){const valid=importRows.filter(r=>!r.errors.length).length;msg('v30-excel-status',sheet+' · '+valid+' filas válidas · '+(importRows.length-valid)+' con errores. Puedes agregar sitios distintos a una ruta ya cargada. Un visitador y un supervisor pueden compartir sitio en la misma fecha. No se permite asignarlo a dos visitadores ni repetirlo para la misma persona.');document.getElementById('v30-excel-confirm').disabled=valid===0;
 document.getElementById('v30-excel-preview').innerHTML='<table><thead><tr><th>Fila Excel</th><th>Sitio</th><th>Personal</th><th>Supervisor</th><th>Fecha</th><th>Tipo visita</th><th>Validación</th></tr></thead><tbody>'+importRows.map(r=>'<tr class="'+(r.errors.length?'v30-invalid':'')+'"><td>'+r.excelRow+'</td><td>'+esc30((r.codigo_original&&r.codigo_original!==r.sitio_id?r.codigo_original+' → ':'')+r.sitio_id+' · '+r.sucursal)+'</td><td>'+esc30(r.visitador_id)+'</td><td>'+esc30(r.supervisor_id)+'</td><td>'+esc30(r.fecha_visita)+'</td><td>'+esc30(r.tipo_visita)+'</td><td>'+esc30(r.errors.join('; ')||'Válida')+'</td></tr>').join('')+'</tbody></table>';}
 async function saveRoutes(rows,status,button){const label=button.textContent;button.disabled=true;button.textContent='Guardando asignaciones…';msg(status,'Guardando los sitios en Supabase…');try{const data=rows.map(({sitio_id,sucursal,visitador_id,supervisor_id,fecha_visita,tipo_visita})=>({sitio_id,SUCURSAL:sucursal,visitador_id,supervisor_id,fecha_visita,tipo_visita}));const r=await D.rpc('cargar_rutas_masivo',{p_token:token,p_rutas:data});D.clearCache();const failed=new Set((r.errores||[]).map(e=>Number(e.fila)-1));const saved=rows.filter((_,i)=>!failed.has(i));if(saved.length){assignedFilter={date:saved[0].fecha_visita,person:new Set(saved.map(x=>x.visitador_id)).size===1?saved[0].visitador_id:''};assignedRoutesPage();toast((r.insertadas+r.actualizadas)+' sitios guardados. Consulta el detalle debajo.');}msg(status,r.insertadas+' insertadas · '+r.actualizadas+' actualizadas'+(r.errores.length?' · '+r.errores.map(e=>'Fila '+(rows[e.fila-1]?.excelRow||e.fila)+': '+e.error).join('; '):' · Ruta guardada.'),!!r.errores.length);if(r.errores.length)toast(r.errores[0].error,true);return r;}catch(e){msg(status,e,true);return null;}finally{button.disabled=false;button.textContent=label;}}

 let assignedFilter={date:'',person:''},assignedRequest=0;
 function assignedRoutesPage(){
  const box=document.getElementById('v30-assigned');if(!box)return;
  assignedFilter.date||=ctx.hoy;
  box.innerHTML='<h2>Sitios asignados por visitador</h2><form id="v30-assigned-filter" class="v30-grid v30-gap-4 md:v30-grid-cols-2"><label>Fecha de la ruta<input name="date" type="date" required value="'+esc30(assignedFilter.date)+'"></label><label>Visitador / supervisor<select name="person"><option value="">Todo mi personal autorizado</option>'+ctx.personal.filter(p=>['visitador','supervisor'].includes(p.rol)).map(p=>personOption(p,assignedFilter.person)).join('')+'</select></label><button type="submit">Consultar asignaciones</button></form><p id="v30-assigned-status" role="status"></p><div id="v30-assigned-list"></div>';
  document.getElementById('v30-assigned-filter').onsubmit=e=>{e.preventDefault();assignedFilter={date:e.currentTarget.elements.date.value,person:e.currentTarget.elements.person.value};void loadAssignedRoutes();};void loadAssignedRoutes();
 }
 async function loadAssignedRoutes(){
  const request=++assignedRequest,session=token,g=generation,host=document.getElementById('v30-assigned-list');if(!host||!canRoutes())return;
  msg('v30-assigned-status','Consultando asignaciones guardadas…');
  try{
   const data=await D.rpc('panel_v30_rutas_asignadas',{p_token:session,p_fecha:assignedFilter.date,p_personal:assignedFilter.person||null});
   if(request!==assignedRequest||token!==session||generation!==g||!host.isConnected)return;
   const rows=data.filas||[],groups=new Map();for(const row of rows){const key=row.personal_id+'|'+row.fecha+'|'+row.ruta_id;if(!groups.has(key))groups.set(key,{...row,sites:[]});groups.get(key).sites.push(row);}
   msg('v30-assigned-status',rows.length+' sitios asignados a '+groups.size+' personas · '+data.fecha+(data.limite_alcanzado?' · Se muestran los primeros 1,000 sitios; filtra por personal.':''));
   host.innerHTML=rows.length?[...groups.values()].map(p=>'<article class="card"><h3>'+esc30(p.personal_id+' · '+p.personal_nombre)+'</h3><p>'+esc30(p.fecha)+' · '+p.sites.length+' sitio'+(p.sites.length===1?'':'s')+'</p>'+(role()==='admin'?'<p><button type="button" class="outline" data-v30-route-edit="'+p.ruta_id+'">Modificar ruta</button> <button type="button" class="outline danger" data-v30-route-delete="'+p.ruta_id+'">Eliminar ruta</button></p>':'')+'<div class="v30-scroll"><table><thead><tr><th>ID del sitio</th><th>Sitio</th><th>Servicio</th><th>Supervisor</th><th>Tipo de visita</th></tr></thead><tbody>'+p.sites.map(s=>'<tr><td>'+esc30(s.sitio_codigo||s.sitio_id)+'</td><td>'+esc30(s.sitio_nombre)+'</td><td>'+esc30(ctx.servicios.find(x=>x.id===s.servicio)?.nombre||s.servicio)+'</td><td>'+esc30((s.supervisor_id||'')+' · '+(s.supervisor_nombre||''))+'</td><td>'+esc30(s.tipo_visita)+'</td></tr>').join('')+'</tbody></table></div></article>').join(''):'<p>No hay sitios asignados para la fecha y personal seleccionados.</p>';
  }catch(error){if(request===assignedRequest&&token===session&&generation===g&&host.isConnected){host.replaceChildren();msg('v30-assigned-status','No se pudo consultar el detalle guardado: '+error.message,true);}}
 }
 async function photoURL(photo){const key=photo.uri||'storage://'+photo.bucket+'/'+photo.storage_path;const cached=urls.get(key);if(cached?.until>Date.now())return cached.url;D.setToken(token);const url=await D.photoUrl(key);urls.set(key,{url,until:Date.now()+60000});return url;}
 let incidentOpenGeneration30=0;
 async function openIncident30(id){const sequence=++incidentOpenGeneration30,session=token;showModal('Incidencia '+id,'<p role="status">Cargando información y galería…</p>');try{let x;try{x=await D.rpc('panel_v30_incidencia',{p_token:token,p_folio:id});}catch(error){if(!/no encontrada/i.test(error.message)||!D.archiveReady())throw error;const c=await context();if(!c.archivo_diario?.lector_hibrido_listo)throw error;const h=await D.bridgeArchive({op:'diario_datos',tipo:'INCIDENCIAS',clave:id});const i=h.rows?.find(r=>r.clave===id)?.datos;if(!i)throw error;const p=c.personal.find(p=>p.id===i.reportado_por),s=c.personal.find(s=>s.id===p?.supervisor_id),b=c.sitios.find(b=>b.id===i.sucursal_id);x={folio:id,estado:i.estado,fecha:i.reportado_en,motivo:i.motivo,cabecera:{visitador_id:i.reportado_por,visitador:p?.nombre||i.reportado_por,supervisor_id:s?.id||'',supervisor:s?.nombre||'',sitio_id:i.sucursal_id,sitio:b?.nombre||i.sucursal_id,departamento:c.departamentos.find(d=>d.id===b?.departamento_id)?.nombre||'',servicio:i.servicio||b?.servicio||''},respuestas:i.formulario?.Respuestas||i.formulario,etiquetas:i.formulario?._etiquetas||{},comentario:i.formulario?.Comentario_Breve,fotos:(i.fotos||[]).filter(f=>f.confirmado_en).map(f=>({...f,uri:'storage://'+f.bucket+'/'+f.storage_path})),historial:(i.mensajes||[]).map(m=>({id:m.id,autor:m.autor_nombre||m.autor_id,rol:m.autor_rol,texto:m.texto,fecha:m.creado_en,visibilidad:m.visibilidad})),puede_gestionar:false,puede_actualizar:false};}
 if(token!==session||sequence!==incidentOpenGeneration30||!document.getElementById('modal')?.open)return;incident=x;gallery=x.fotos.slice(0,5);renderIncident();}catch(e){if(token!==session||sequence!==incidentOpenGeneration30||!document.getElementById('modal')?.open)return;showModal('No se pudo abrir la incidencia','<p role="alert">'+esc30(e.message)+'</p><button type="button" data-v30-incident-retry="'+esc30(id)+'">Reintentar</button>');}}
 openIncident=async id=>openIncident30(id);
 function renderIncident(){const x=incident,c=x.cabecera,closed=['FINALIZADA','FINALIZADO'].includes(x.estado),escalated=['ESCALADA_GERENCIA','RESUELTA_GERENCIA'].includes(x.estado);const names={PENDIENTE:'Pendiente',EN_SEGUIMIENTO:'En Proceso',REQUIERE_INFO_VISITADOR:'Más información solicitada',INFO_ACTUALIZADA_VISITADOR:'Información actualizada',ESCALADA_GERENCIA:'En Gerencia',RESUELTA_GERENCIA:'Resuelta por Gerencia',FINALIZADA:'Resuelto',FINALIZADO:'Resuelto'};
 const seen=new Set(['Motivo de incidencia|'+x.motivo,'Reportado por|'+c.visitador]);const questions=Object.entries(x.respuestas||{}).filter(([k,v])=>!k.startsWith('_')&&v!=null&&v!==''&&!['Respuestas','Archivo_ID','Archivo_Nombre','Marca temporal','marca_temporal','Request_ID','Request_Hash'].includes(k)).map(([k,v])=>{const normalized=k.toLowerCase().replace(/[^a-z0-9]/g,'');const entry=Object.entries(x.etiquetas||{}).find(([id])=>id.toLowerCase().replace(/[^a-z0-9]/g,'')===normalized);const label=x.etiquetas?.[k]||entry?.[1]||({reason:'Motivo de incidencia',reporter:'Reportado por'}[k])||(/^q\d/.test(k)?'Pregunta del formulario':pretty(k));const text=typeof v==='object'?JSON.stringify(v):String(v),key=label+'|'+text;if(seen.has(key))return '';seen.add(key);return '<div class="v30-answer"><dt>'+esc30(label)+'</dt><dd>'+esc30(text)+'</dd></div>';}).join('');
 const selected=closed?'FINALIZADA':x.estado==='PENDIENTE'?'PENDIENTE':'EN_SEGUIMIENTO';

 let management='';
 if(x.puede_gestionar&&!closed){
  management='<form id="v30-incident-form"><label>Comentario<textarea name="comentario" required maxlength="6000"></textarea></label><div class="v30-actions"><button type="button" data-v31-op="SEGUIMIENTO">Dar seguimiento</button><button type="button" data-v31-op="NOTIFICAR_VISITADOR" class="outline">Notificar al visitador</button><button type="button" data-v31-finish class="outline" '+(x.estado==='ESCALADA_GERENCIA'?'disabled':'')+'>Finalizar</button>'+(!escalated?'<button type="button" data-v31-op="SOLICITAR_INFO" class="outline">Solicitar más información</button><button type="button" data-v31-op="ESCALAR_GERENCIA" class="outline">Escalar a Gerencia</button>':'')+'</div></form>';
 }else if(x.puede_actualizar&&!closed&&!escalated)management='<form id="v30-incident-form"><label>Tu actualización<textarea name="comentario" required maxlength="6000"></textarea></label><label>Fotografía opcional<input name="foto" type="file" accept="image/jpeg,image/png,image/webp"></label><button>Enviar actualización</button></form>';
 else if(x.puede_resolver_gerencia)management='<form id="v30-incident-form"><label>Resolución de Gerencia<textarea name="comentario" required maxlength="6000"></textarea></label><button>Marcar como resuelta</button></form>';

 showModal(x.folio,'<div class="v30-panel v30-incident v30-grid v30-gap-5 lg:v30-grid-cols-2"><section tabindex="0" aria-label="Datos de la incidencia"><p class="v30-badge">'+esc30(names[x.estado]||x.estado)+'</p><h2>'+esc30(c.sitio)+'</h2><dl class="v30-report-meta">'+[['Visitador / reportante',c.visitador_id+' · '+c.visitador],['Supervisor',(c.supervisor_id||'')+' · '+(c.supervisor||'Sin supervisor asignado')],['Sitio',c.sitio_id+' · '+c.sitio],['Departamento / servicio',c.departamento+' · '+c.servicio],['Fecha y hora',time(x.fecha)],['Motivo de incidencia',x.motivo]].map(([k,v])=>'<div><dt>'+k+'</dt><dd>'+esc30(v)+'</dd></div>').join('')+'</dl><h3>Preguntas y respuestas</h3><dl>'+questions+'</dl>'+(x.comentario?'<section class="v30-answer"><h3>Comentario del reporte</h3><p>'+esc30(x.comentario)+'</p></section>':'')+'</section><section tabindex="0" aria-label="Evidencias y gestión de la incidencia"><h2>Evidencias fotográficas <small>'+gallery.length+' / 5</small></h2><div class="v30-gallery">'+gallery.map((p,i)=>'<button type="button" data-v30-photo="'+i+'" aria-label="Ampliar fotografía '+(i+1)+'"><span>Fotografía '+(i+1)+'</span><img alt="'+esc30(p.nombre||'Evidencia '+(i+1))+'" loading="lazy" data-v30-photo-img="'+i+'"></button>').join('')+'</div>'+(!gallery.length?'<p class="muted">No hay fotografías confirmadas en esta incidencia.</p>':'')+'<section class="v30-management"><h2>Gestión de la incidencia</h2><p>'+esc30(names[x.estado]||x.estado)+'</p>'+management+'<p id="v30-incident-status" role="status"></p><h3>Historial de seguimiento</h3><div class="v30-history">'+(x.historial||[]).map(m=>'<article><strong>'+esc30(m.autor)+' · '+esc30(m.rol)+'</strong><small>'+esc30(time(m.fecha))+(m.visibilidad==='INTERNO'?' · Interno':'')+'</small><p>'+esc30(m.texto)+'</p>'+(m.adjunto?'<button type="button" class="outline" data-v30-message-photo="'+m.id+'">Ver evidencia de seguimiento</button>':'')+'</article>').join('')+(!x.historial.length?'<p class="muted">Sin comentarios de seguimiento.</p>':'')+'</div></section></section></div>');document.getElementById('modal').classList.add('v30-inc-modal');
 gallery.forEach((photo,i)=>void photoURL(photo).then(url=>{if(incident!==x)return;const img=document.querySelector('[data-v30-photo-img="'+i+'"]');if(img)img.src=url;}).catch(e=>{const b=document.querySelector('[data-v30-photo="'+i+'"]');if(b)b.title=e.message;}));

 const form=document.getElementById('v30-incident-form');if(form){
 form.onsubmit=e=>{e.preventDefault();void saveIncident();};
 form.querySelectorAll('[data-v31-op]').forEach(b=>b.onclick=()=>{if(form.reportValidity())void saveIncident(b.dataset.v31Op);});
 const finish=form.querySelector('[data-v31-finish]');if(finish)finish.onclick=()=>{
  const comment=form.elements.comentario.value;
  form.innerHTML='<label>Tipificación<select name="tipo" required><option value="">Selecciona…</option><option value="SIN_INCIDENCIA">Sin incidencia</option><option value="AFLUENCIA_ALTA">Afluencia alta</option><option value="SE_ESCALA_EL_CASO">Se escala el caso</option><option value="SALA_FUNCIONANDO_NORMAL">Sala funcionando normal</option></select></label><label>Comentario<textarea name="comentario" required maxlength="6000"></textarea></label><button type="submit">Guardar</button>';
  const comentario=form.elements.comentario,tipo=form.elements.tipo;
  comentario.value=comment;let automatico='';
  tipo.onchange=()=>{
   const etiqueta=tipo.value?tipo.options[tipo.selectedIndex].textContent.trim():'';
   let texto=comentario.value;
   if(automatico&&texto===automatico)texto='';
   else if(automatico&&texto.startsWith(automatico+'\n'))texto=texto.slice(automatico.length+1);
   comentario.value=etiqueta?(texto?etiqueta+'\n'+texto:etiqueta):texto;
   automatico=etiqueta;
  };
  form.onsubmit=e=>{e.preventDefault();void saveIncident('FINALIZAR');};
 };
 }

 }
 async function saveIncident(forced){const x=incident,f=document.getElementById('v30-incident-form');if(!x||!f||!f.reportValidity())return;const data=new FormData(f),text=String(data.get('comentario')).trim();if(!text){msg('v30-incident-status','Escribe un comentario.',true);return;}let op=forced;
 if(!op)op=x.puede_gestionar?({PENDIENTE:'PENDIENTE',EN_SEGUIMIENTO:'SEGUIMIENTO',FINALIZADA:'FINALIZAR'}[data.get('estado')]):x.puede_resolver_gerencia?'RESOLVER_GERENCIA':'ACTUALIZAR_VISITADOR';
 const buttons=[...f.querySelectorAll('button')];buttons.forEach(b=>b.disabled=true);const req=crypto.randomUUID();try{const file=data.get('foto');let attachment=null;if(file?.size)attachment=await D.uploadEvidence(x.folio,req,file);if(op==='FINALIZAR'){await D.rpc('doctor_finalizar_incidencia_31',{p_token:token,p_folio:x.folio,p_texto:text,p_tipo:data.get('tipo'),p_solicitud:req});}else if(op==='NOTIFICAR_VISITADOR'){await D.rpc('doctor_notificar_visitador_31',{p_token:token,p_folio:x.folio,p_texto:text,p_solicitud:req});}else{await D.rpc('doctor_v2_transicion_incidencia',{p_token:token,p_folio:x.folio,p_accion:op,p_texto:text,p_solicitud:req,p_adjunto:attachment});}D.clearCache();try{readCache.clear();fastManagementPending.clear();}catch{}state.initialOverview=null;
 if(op==='FINALIZAR'){closeModal();if(view==='incidencias')await loadIncidentList();else if(String(view).startsWith('hub'))await hubLoad(true);toast('Incidencia finalizada. El cierre quedó interno.');}else await openIncident30(x.folio);
 }catch(e){msg('v30-incident-status',e,true);}finally{buttons.forEach(b=>b.disabled=false);}}
 async function showPhoto(index,photos=gallery){galleryIndex=index;viewerPhotos=photos;const p=photos[index];if(!p)return;let dialog=document.getElementById('v30-photo-dialog');if(!dialog){dialog=document.createElement('dialog');dialog.id='v30-photo-dialog';dialog.innerHTML='<div class="modal-head"><h2 id="v30-photo-title"></h2><button type="button" data-v30-photo-close aria-label="Cerrar fotografía">×</button></div><div class="modal-body" data-modal-body><img id="v30-photo-large" alt="Evidencia ampliada"><p id="v30-photo-error" role="status"></p></div><div class="modal-foot"><button type="button" data-v30-photo-prev>Anterior</button><button type="button" data-v30-photo-next>Siguiente</button></div>';document.body.append(dialog);}document.getElementById('v30-photo-title').textContent='Fotografía '+(index+1)+' de '+photos.length;document.getElementById('v30-photo-large').removeAttribute('src');msg('v30-photo-error','Cargando evidencia…');dialog.querySelector('[data-v30-photo-prev]').disabled=index===0;dialog.querySelector('[data-v30-photo-next]').disabled=index===photos.length-1;if(!dialog.open)dialog.showModal();try{const url=await photoURL(p);if(galleryIndex!==index)return;document.getElementById('v30-photo-large').src=url;msg('v30-photo-error','');}catch(e){msg('v30-photo-error',e,true);}}

 function decorateMarks(){const table=document.querySelector('#p4-marks-result tbody');const journeys=window.DoctorP4?.getJourneys?.();if(!table||!journeys)return;[...table.rows].forEach((row,index)=>{const j=journeys[index];if(!j||row.dataset.v30Gps===String(j.id))return;row.dataset.v30Gps=j.id;const keys=['inicio','inicio_almuerzo','fin_almuerzo','fin'];keys.forEach((k,i)=>{const p=point(j,k);if(!p)return;const button=document.createElement('button');button.type='button';button.className='outline v30-gps-button';button.dataset.v30Journey=j.id;button.dataset.v30Step=k;button.textContent=(k==='inicio'?j.sitio_inicio:k==='fin'?j.sitio_fin:null)||'Ver coordenadas GPS';row.cells[i+1]?.append(document.createElement('br'),button);});});}
 function point(j,k){const old=j.ubicaciones?.[k];const suffix={inicio:'inicio',inicio_almuerzo:'almuerzo',fin_almuerzo:'fin_almuerzo',fin:'fin'}[k];const la=old?.lat??j['lat_'+suffix],lo=old?.lng??j['lng_'+suffix];return la!=null&&lo!=null&&Number.isFinite(Number(la))&&Number.isFinite(Number(lo))?{lat:Number(la),lng:Number(lo)}:null;}
 function showJourneyGPS(id,key){const j=window.DoctorP4.getJourneys().find(j=>String(j.id)===id);if(!j)return;showModal('Marcaciones GPS · '+j.personal_id,'<div class="v30-panel"><p>'+esc30(j.nombre)+' · '+esc30(j.fecha)+'</p><div id="v30-gps-map" style="height:350px"></div><dl>'+['inicio','inicio_almuerzo','fin_almuerzo','fin'].map(k=>{const p=point(j,k);return p?'<div class="v30-answer"><dt>'+esc30(pretty(k))+' · '+esc30(time(j[k]))+'</dt><dd>Latitud: '+p.lat+' · Longitud: '+p.lng+'</dd></div>':'';}).join('')+'</dl></div>');if(map30)map30.remove();map30=L.map('v30-gps-map').setView([13.78,-88.9],8);L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{attribution:'© OpenStreetMap'}).addTo(map30);const points=[];for(const k of ['inicio','inicio_almuerzo','fin_almuerzo','fin']){const p=point(j,k);if(p){points.push([p.lat,p.lng]);L.marker([p.lat,p.lng]).bindPopup(esc30(pretty(k))+'<br>'+esc30(time(j[k]))).addTo(map30);}}if(points.length)map30.fitBounds(L.latLngBounds(points).pad(.2),{maxZoom:17});}
 const observer=new MutationObserver(()=>queueMicrotask(decorateMarks));observer.observe(document.getElementById('content'),{childList:true,subtree:true});
 document.addEventListener('click',event=>{const input=event.target.closest('input[type="date"],input[type="datetime-local"]');if(!input||input.disabled||input.readOnly||typeof input.showPicker!=='function')return;try{input.showPicker();event.preventDefault();}catch{input.focus();}},true);
 document.addEventListener('click',e=>{const b=e.target.closest('[data-v30-incident-retry],[data-v30-catalog-export],[data-v30-refresh],[data-v30-open-links],[data-v30-link-new],[data-v30-link-edit],[data-v30-link-delete],[data-v30-tab],[data-v30-photo],[data-v30-photo-close],[data-v30-photo-prev],[data-v30-photo-next],[data-v30-action],[data-v30-message-photo],[data-v30-journey]');if(!b)return;e.preventDefault();
 if(b.hasAttribute('data-v30-catalog-export')){if(!canRoutes())return;b.disabled=true;void V.loadSheetJS().then(()=>{const rows=ctx.sitios.map(s=>({'IDENTIFICADOR INTERNO SUCURSAL':branchCode(s),'ID INTERNO':s.id,'CÓDIGO ORIGINAL':branchCode(s),'SUCURSAL':s.nombre,'SERVICIO':s.servicio,'DEPARTAMENTO':ctx.departamentos.find(d=>d.id===s.departamento_id)?.nombre||s.departamento_id}));const w=window.XLSX.utils.book_new();window.XLSX.utils.book_append_sheet(w,window.XLSX.utils.json_to_sheet(rows),'Sitios');window.XLSX.writeFile(w,'DoctorSV-Codigos-Sitios.xlsx');}).catch(e=>toast(e.message,true)).finally(()=>{b.disabled=false;});return;}
 if(b.hasAttribute('data-v30-incident-retry'))void openIncident30(b.dataset.v30IncidentRetry);
 else if(b.hasAttribute('data-v30-refresh'))void context(true).then(()=>render()).catch(e=>toast(e.message,true));
 else if(b.hasAttribute('data-v30-open-links')){view='v30Links';render();}
 else if(b.hasAttribute('data-v30-link-new'))editLink();else if(b.dataset.v30LinkEdit)editLink(b.dataset.v30LinkEdit);else if(b.dataset.v30LinkDelete)void deleteLink(b.dataset.v30LinkDelete);
 else if(b.dataset.v30Tab){for(const key of ['manual','excel','manage']){const section=document.getElementById('v30-tab-'+key);if(section)section.hidden=key!==b.dataset.v30Tab;}for(const tab of document.querySelectorAll('[data-v30-tab]'))tab.setAttribute('aria-selected',String(tab===b));}
 else if(b.hasAttribute('data-v30-photo'))void showPhoto(Number(b.dataset.v30Photo));else if(b.hasAttribute('data-v30-photo-close'))document.getElementById('v30-photo-dialog').close();else if(b.hasAttribute('data-v30-photo-prev'))void showPhoto(galleryIndex-1,viewerPhotos);else if(b.hasAttribute('data-v30-photo-next'))void showPhoto(galleryIndex+1,viewerPhotos);
 else if(b.dataset.v30Action)void saveIncident(b.dataset.v30Action);else if(b.dataset.v30MessagePhoto){const p=incident?.historial.find(m=>String(m.id)===b.dataset.v30MessagePhoto)?.adjunto;if(p)void showPhoto(0,[p]);}
 else if(b.dataset.v30Journey)showJourneyGPS(b.dataset.v30Journey,b.dataset.v30Step);
 });
 document.getElementById('modal').addEventListener('close',()=>{document.getElementById('modal').classList.remove('v30-inc-modal');if(map30){map30.remove();map30=null;}});
})();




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

/* Consultas y descargas bajo demanda; sin sondeo de permisos o reportes. */
(function(){
 if(window.DoctorAPK)return;
 const D=window.DoctorDirect,V=window.DoctorV30;
 const roles={permisos:['admin','monitoreo'],reportes:['admin','monitoreo','gerencia']};
 const types={JORNADAS:'Marcaciones y jornadas',PERMISOS:'Permisos RR. HH.',INCIDENCIAS:'Incidencias y respuestas',RUTAS_ASIGNADAS:'Rutas asignadas',VISITAS:'Visitas realizadas',RUTAS_GPS:'Puntos GPS por jornada',SUCURSALES:'Catálogo de sucursales',PERSONAL:'Personal',LOGS:'Auditoría',EXCEL_PENDIENTES:'Excel · pendientes de revisión'};
 const archiveTypes={JORNADAS:'JORNADAS_MARCACIONES',PERMISOS:'PERMISOS',INCIDENCIAS:'INCIDENCIAS',RUTAS_GPS:'RUTAS_GPS',LOGS:'LOGS'};
 const E=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const role=()=>state?.user?.accessRole||state?.user?.role;
 const allowed=kind=>roles[kind].includes(role());
 const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/El_Salvador'}).format(new Date());
 const addDay=(day,n)=>new Date(Date.parse(day+'T12:00:00Z')+n*86400000).toISOString().slice(0,10);
 let generation=0,permitRows=[],permitDate=addDay(today(),1),permitState='APROBADO',firstPage=null;
 if(typeof managementViews!=='undefined'){managementViews.add('v76Reports');}
 function guard(kind){if(!allowed(kind))throw Error('Tu rol no tiene acceso a este apartado.');}
 function status(id,text){const el=document.getElementById(id);if(el)el.textContent=text;}
 function table(rows,columns){return '<div class="v30-scroll"><table><thead><tr>'+columns.map(([k,label])=>'<th>'+E(label)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+columns.map(([k])=>'<td>'+E(typeof r[k]==='object'?JSON.stringify(r[k]):r[k]??'—')+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';}
 function textCell(value){if(value==null)return '';return typeof value==='object'?JSON.stringify(value):String(value);}
 function csv(rows){const cols=[...new Set(rows.flatMap(r=>Object.keys(r)))];const cell=v=>{let s=textCell(v);if(typeof v==='string'&&/^[=+\-@\t\r]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"';};return '\ufeff'+[cols.map(cell).join(','),...rows.map(r=>cols.map(k=>cell(r[k])).join(','))].join('\r\n');}
 function download(name,bytes,type){const url=URL.createObjectURL(new Blob([bytes],{type})),a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);}
 async function save(book,name,format){if(format==='csv'){const key=Object.keys(book)[0];download(name+'.csv',csv(book[key]),'text/csv;charset=utf-8');return;}await V.loadSheetJS();const wb=XLSX.utils.book_new();for(const [title,rows]of Object.entries(book)){const ws=rows.length?XLSX.utils.json_to_sheet(rows.map(r=>Object.fromEntries(Object.entries(r).map(([k,v])=>[k,v&&typeof v==='object'?JSON.stringify(v):v])))):XLSX.utils.aoa_to_sheet([['Sin registros para el rango seleccionado']]);XLSX.utils.book_append_sheet(wb,ws,title.slice(0,31));}download(name+'.xlsx',XLSX.write(wb,{bookType:'xlsx',type:'array'}),'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');}
 async function permits(){guard('permisos');const g=++generation,session=token;firstPage=null;
  document.getElementById('content').innerHTML='<div class="v30-panel">'+header('Permisos de mañana y por fecha','Consulta permisos que abarcan el día elegido. Los preaprobados y pendientes todavía requieren resolución.')+'<form id="v76-permit-filter" class="p4-filters"><label>Fecha<input type="date" name="fecha" required value="'+permitDate+'"></label><label>Estado<select name="estado"><option value="APROBADO">Aprobados</option><option value="PREAPROBADO">Preaprobados</option><option value="PENDIENTE">Pendientes</option><option value="TODOS">Todos los vigentes</option></select></label><button>Consultar</button><button type="button" class="outline" data-v76-day="-1">Día anterior</button><button type="button" class="outline" data-v76-day="1">Día siguiente</button><button type="button" class="outline" data-v76-tomorrow>Mañana</button><button type="button" class="outline" data-v76-permit-download>Descargar Excel</button></form><p id="v76-permit-status" role="status"></p><div id="v76-permit-results"></div></div>';
  const form=document.getElementById('v76-permit-filter');form.elements.estado.value=permitState;
  let requestId=0;async function load(){if(g!==generation||session!==token)return false;const request=++requestId;const selected=form.elements.fecha.value,stateSelected=form.elements.estado.value;if(!form.reportValidity())return;permitDate=selected;permitState=stateSelected;const b=form.querySelector('button');b.disabled=true;status('v76-permit-status','Consultando permisos…');try{const r=await D.rpc('doctor_panel_permisos_fecha',{p_token:session,p_fecha:selected,p_estado:stateSelected});if(request!==requestId||g!==generation||session!==token||view!=='v76PermitsDate'||form.elements.fecha.value!==selected||form.elements.estado.value!==stateSelected)return;permitRows=r.rows;document.getElementById('v76-permit-results').innerHTML=permitRows.length?table(permitRows,[['personal_id','ID'],['nombre','Personal'],['supervisor','Supervisor'],['tipo','Permiso'],['estado','Estado'],['desde','Desde'],['hasta','Hasta'],['hora_inicio','Hora de inicio'],['hora_fin','Hora de fin'],['cantidad','Total solicitado'],['unidad','Unidad'],['observaciones','Comentario']]):'<section class="card">No hay permisos con ese estado para el día seleccionado.</section>';status('v76-permit-status',r.total+' permisos · '+r.fecha);return true;}catch(e){if(request===requestId)status('v76-permit-status',e.message);return false;}finally{if(request===requestId)b.disabled=false;}}
  form.onsubmit=e=>{e.preventDefault();void load();};for(const b of form.querySelectorAll('[data-v76-day]'))b.onclick=()=>{form.elements.fecha.value=addDay(form.elements.fecha.value||today(),Number(b.dataset.v76Day));void load();};form.querySelector('[data-v76-tomorrow]').onclick=()=>{form.elements.fecha.value=addDay(today(),1);void load();};form.querySelector('[data-v76-permit-download]').onclick=async()=>{try{if(!await load())return;if(permitDate!==form.elements.fecha.value)throw Error('Consulta primero la fecha elegida.');await save({'Permisos':permitRows},'DoctorSV-Permisos-'+permitDate,'xlsx');}catch(e){status('v76-permit-status',e.message);}};await load();
 }
 function flat(type,row,people){const r={...row};if(!r.personal_id)r.personal_id=r.usuario_id||r.reportado_por||r.visitador_id||'';if(!r.nombre&&people.has(r.personal_id))r.nombre=people.get(r.personal_id);if(type==='INCIDENCIAS'){const answers=r.respuestas||r.formulario?.Respuestas;for(const [k,v]of Object.entries(answers||{}))r['Pregunta: '+k]=v;delete r.respuestas;delete r.formulario;}if(type==='RUTAS_GPS')return (r.puntos||[]).map((p,i)=>({personal_id:r.personal_id,nombre:r.nombre,fecha:r.fecha,punto:i+1,fecha_hora:new Date(Number(p.t)*1000).toLocaleString('es-SV',{timeZone:'America/El_Salvador'}),latitud:p.la,longitud:p.lo}));return [r];}
 function recordKey(type,r){return type==='JORNADAS'?[r.personal_id,r.fecha].join('|'):type==='RUTAS_GPS'?[r.personal_id||r.usuario_id,r.fecha].join('|'):String(r.folio||r.numero_log||r.asignacion_id||r.id||r.personal_id);}
 async function reports(){guard('reportes');++generation;firstPage=null;const g=generation,session=token;
  document.getElementById('content').innerHTML='<div class="v30-panel">'+header('Reportería','Descargas bajo demanda en Excel o CSV. Las horas de jornada se muestran en hora de El Salvador; catálogos y personal reflejan el estado actual.')+'<form id="v76-report-filter" class="p4-filters"><label>Reporte<select name="tipo">'+Object.entries(types).map(([k,v])=>'<option value="'+k+'">'+E(v)+'</option>').join('')+'<option value="TODO">Todos · libro Excel</option></select></label><label>Desde<input type="date" name="desde" required value="'+today()+'"></label><label>Hasta<input type="date" name="hasta" required value="'+today()+'"></label><label>Personal<select name="personal"><option value="">Todos</option></select></label><label>Formato<select name="formato"><option value="xlsx">Excel</option><option value="csv">CSV</option></select></label><button type="submit">Vista previa</button><button type="button" data-v76-export>Descargar reporte</button></form><p id="v76-report-status" role="status">Selecciona reporte y fechas. No se realizan consultas automáticas.</p><div id="v76-report-preview"></div></div>';
  const form=document.getElementById('v76-report-filter');try{const ctx=await window.DoctorWeb30.context();if(g!==generation||session!==token||view!=='v76Reports')return;form.elements.personal.innerHTML='<option value="">Todos</option>'+ctx.personal.map(p=>'<option value="'+E(p.id)+'">'+E(p.id+' · '+p.nombre)+'</option>').join('');}catch(e){status('v76-report-status',e.message);}
  const current=()=>{if(session!==token||g!==generation||view!=='v76Reports')throw Error('Consulta cancelada al cambiar de pantalla o sesión.');};
  function filters(){if(!form.reportValidity())return null;const d=Object.fromEntries(new FormData(form));if(d.hasta<d.desde||Date.parse(d.hasta)-Date.parse(d.desde)>366*86400000)throw Error('Selecciona un rango de hasta un año.');if(d.tipo==='TODO'&&d.formato==='csv')throw Error('Selecciona Excel para descargar todos los reportes en un libro.');return d;}
  async function read(type,d,all){current();const key=JSON.stringify([type,d.desde,d.hasta,d.personal]);let r=firstPage?.key===key?firstPage.result:await D.rpc('doctor_panel_reporte',{p_token:session,p_tipo:type,p_desde:d.desde,p_hasta:d.hasta,p_personal:d.personal||null,p_offset:0});current();firstPage={key,result:r};let rows=r.rows.slice();if(all)while(r.hay_mas){status('v76-report-status','Leyendo '+types[type]+' · '+rows.length+' registros…');r=await D.rpc('doctor_panel_reporte',{p_token:session,p_tipo:type,p_desde:d.desde,p_hasta:d.hasta,p_personal:d.personal||null,p_offset:r.siguiente});current();rows.push(...r.rows);}
   const cutoff=window.DoctorWeb30.dailyEnabled?today():addDay(today(),-7);
   if(all&&archiveTypes[type]&&d.desde<cutoff&&D.archiveReady()){const h=await D.hybridAll(archiveTypes[type],d.personal||null,d.desde,d.hasta);current();const found=new Map(rows.map(row=>[recordKey(type,row),row]));for(const item of h.rows){const raw=item.datos;if(raw&&!found.has(recordKey(type,raw)))found.set(recordKey(type,raw),raw);}rows=[...found.values()];}
   const people=new Map((window.DoctorWeb30.getPeople()||[]).map(p=>[p.id,p.nombre]));return rows.flatMap(row=>flat(type,row,people));}
  async function run(exporting){guard('reportes');let d;try{d=filters();if(!d)return;}catch(e){status('v76-report-status',e.message);return;}const buttons=[...form.querySelectorAll('button')];buttons.forEach(b=>b.disabled=true);status('v76-report-status',exporting?'Preparando descarga…':'Consultando primera página…');try{const chosen=d.tipo==='TODO'?(exporting?Object.keys(types):['JORNADAS']):[d.tipo],book={};let count=0;for(const type of chosen){current();const rows=await read(type,d,exporting);book[types[type]]=rows;count+=rows.length;}current();if(exporting){await save(book,'DoctorSV-'+d.tipo+'-'+d.desde+'-'+d.hasta,d.formato);status('v76-report-status','Descarga preparada · '+count+' filas · '+chosen.length+' reportes.');}else{const rows=book[types[chosen[0]]];document.getElementById('v76-report-preview').innerHTML=rows.length?table(rows.slice(0,100),Object.keys(rows[0]).slice(0,10).map(k=>[k,k.replaceAll('_',' ')])):'<section class="card">Sin registros para esos filtros.</section>';status('v76-report-status','Vista previa: hasta 100 filas de la primera página. La descarga incluye todas las páginas y el histórico disponible en Drive.');}}catch(e){status('v76-report-status',e.message);}finally{buttons.forEach(b=>b.disabled=false);}}
  form.onsubmit=e=>{e.preventDefault();void run(false);};form.querySelector('[data-v76-export]').onclick=()=>void run(true);
 }
 window.DoctorReports76={render(key){const kind=key==='v76PermitsDate'?'permisos':'reportes';if(!allowed(kind)){view='home';render();return;}void (kind==='permisos'?permits():reports()).catch(e=>toast(e.message,true));},csv,flat,recordKey,allowed};
})();

(function(){
 if(window.DoctorAPK)return;
 const before=leaveBalancesModal,E=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 let selected='',selectedSession='';
 leaveBalancesModal=async function(employeeId,date,eventDate){
  const role=state?.user?.accessRole||state?.user?.role;if(!['admin','monitoreo','gerencia'].includes(role))return before(employeeId,date,eventDate);
  const session=token;if(selectedSession!==session){selected='';selectedSession=session;}
  date=date||state.today;eventDate=eventDate||date;showModal('Saldos de permisos','<p role="status">Cargando personal y saldos…</p>');const revision=modalRevision;
  try{
   const ctx=await window.DoctorWeb30.context(),people=ctx.personal||[];if(session!==token||revision!==modalRevision||!document.getElementById('modal').open)return;
   const target=employeeId||selected||people.find(p=>['visitador','supervisor','radiologo'].includes(p.rol))?.id||people[0]?.id;
   const person=people.find(p=>String(p.id)===String(target));if(!person)throw Error('Selecciona una persona disponible para consultar sus saldos.');
   const balance=await api('leaveBalances',{employeeId:person.id,date,eventDate});if(session!==token||revision!==modalRevision||!document.getElementById('modal').open)return;
   if(balance.employeeId&&balance.employeeId!==person.id)throw Error('El servidor devolvió un saldo de otra persona. Vuelve a consultar.');
   selected=person.id;
   const options=people.map(p=>'<option value="'+E(p.id)+'" '+(p.id===person.id?'selected':'')+'>'+E(p.id+' · '+p.nombre)+'</option>').join('');
   const config=role==='admin'?'<hr><h3>Configuración RR. HH. de '+E(person.id+' · '+person.nombre)+'</h3><form id="leave-config-form"><input type="hidden" name="employeeId" value="'+E(person.id)+'"><label>Vacaciones<select name="regime"><option value="OPERATIVO" '+(balance.config?.Vacaciones_Regimen!=='ADMINISTRATIVO'?'selected':'')+'>Operativo: 15 días anuales</option><option value="ADMINISTRATIVO" '+(balance.config?.Vacaciones_Regimen==='ADMINISTRATIVO'?'selected':'')+'>Administrativo: 2 períodos anuales</option></select></label><label>Lactancia: horas por día autorizadas<select name="lactationHours"><option value="1" '+(Number(balance.config?.Lactancia_Horas||1)===1?'selected':'')+'>1 hora</option><option value="2" '+(Number(balance.config?.Lactancia_Horas)===2?'selected':'')+'>2 horas</option></select></label><button>Guardar configuración</button></form>':'';
   const back=typeof permitBalanceReturn!=='undefined'&&permitBalanceReturn?.session===session?'<button type="button" class="outline balance-back" data-back-to-permit>← Volver al permiso</button>':'';
   showModal('Saldos de permisos',back+'<section class="notice" data-saldo-persona><strong>Saldo mostrado de: '+E(person.id+' · '+person.nombre)+'</strong><p>Fecha consultada: '+E(date)+' · Evento: '+E(eventDate)+'</p></section><form id="leave-balance-filter"><div class="grid"><label>Personal a consultar<select name="employeeId" required>'+options+'</select></label><label>Fecha para consultar año / mes / día<input name="date" type="date" required value="'+E(date)+'"></label><label>Fecha del evento para permisos por evento<input name="eventDate" type="date" required value="'+E(eventDate)+'"></label></div><button>Consultar saldo de esta persona</button><p class="tiny muted">Al cambiar el personal o las fechas, pulsa Consultar para actualizar los valores mostrados.</p></form>'+leaveWarnings(balance.warnings||[])+'<div class="leave-catalog">'+(balance.rules||[]).map(r=>'<article class="leave-period"><h3>'+E(r.name)+'</h3><small>'+E(r.periodKey)+' · '+E(leaveUnit(r.unit))+' · '+E(leavePay(r.pay))+'</small><div class="leave-grid">'+[['Cupo',r.limit],['Usado',r.used],['Pendiente',r.pending],['Saldo',r.remaining],['Disponible',r.available]].map(([label,value])=>'<div><small>'+label+'</small><b>'+leaveN(value)+'</b></div>').join('')+'</div><p>'+E(r.note)+'</p></article>').join('')+'</div>'+config);
  }catch(e){if(session===token&&revision===modalRevision&&document.getElementById('modal')?.open)showModal('Saldos de permisos','<p role="alert">'+E(e.message)+'</p>');}
 };
})();

(function(){
 const colors={recorded:'#1565e8',gap:'#d97706'};
 const angle=(a,b)=>Math.atan2(b.y-a.y,b.x-a.x)*180/Math.PI;
 const time=t=>Number.isFinite(t)?new Date(t*1000).toLocaleString('es-SV',{timeZone:'America/El_Salvador'}):'Hora no disponible';
 const mapStates=new WeakMap();
 function viewport(map){
  let state=mapStates.get(map);if(state)return state;
  state={moving:false,version:0,jobs:new Map()};mapStates.set(map,state);
  map.on('movestart',()=>{state.moving=true;});
  map.on('dragstart zoomstart',()=>{state.version++;});
  map.on('moveend',()=>{
   state.moving=false;
   const jobs=[...state.jobs.values()];state.jobs.clear();
   for(const job of jobs)job();
  });
  map.once('unload',()=>state.jobs.clear());
  return state;
 }
 function whenIdle(map,key,job){const state=viewport(map);if(state.moving)state.jobs.set(key,job);else job();}
 function draw(L,map,layer,quality){
  viewport(map);
  const arrows=L.layerGroup().addTo(layer);let disposed=false;
  for(const segment of quality.segments)if(segment.length>1){L.polyline(segment,{smoothFactor:0,color:'#fff',weight:8,opacity:.95,interactive:false}).addTo(layer);L.polyline(segment,{smoothFactor:0,color:colors.recorded,weight:5,opacity:.95}).bindPopup('Secuencia de posiciones GPS registradas').addTo(layer);}
  for(const link of quality.links.filter(l=>l.kind==='gap')){const points=[link.a.xy,link.b.xy];L.polyline(points,{smoothFactor:0,color:'#fff',weight:7,opacity:.9,interactive:false}).addTo(layer);L.polyline(points,{smoothFactor:0,color:colors.gap,weight:4,dashArray:'9 8',opacity:.95}).bindPopup('<strong>Conexión orientativa entre dos registros GPS</strong><br>'+time(link.a.t)+' → '+time(link.b.t)+'<br>No hay puntos suficientes para conocer el camino exacto en este intervalo.').addTo(layer);}
  for(const p of quality.samples)L.circleMarker(p.xy,{radius:3,color:'#163d80',weight:1,fillColor:'#6dd9ff',fillOpacity:.95}).bindPopup('<strong>'+(p.source==='MARCACION'?'Marcación con GPS':'Punto GPS registrado')+'</strong><br>'+time(p.t)).addTo(layer);
  if(quality.samples.length){const first=quality.samples[0],last=quality.samples.at(-1);for(const [p,label,color]of [[first,'Primer GPS registrado','#059669'],[last,'Último GPS registrado','#dc2626']])L.circleMarker(p.xy,{radius:7,color:'#fff',weight:2,fillColor:color,fillOpacity:1}).bindPopup('<strong>'+label+'</strong><br>'+time(p.t)).addTo(layer);}
  function paintArrows(){
   if(disposed)return;
   arrows.clearLayers();
   const segments=[];let length=0;
   for(const link of quality.links){
    if(window.DoctorRouteQuality.distance(link.a.xy,link.b.xy)<.5)continue;
    const a=map.project(link.a.xy),b=map.project(link.b.xy);
    const pixels=Math.hypot(b.x-a.x,b.y-a.y);
    if(pixels>=.05){segments.push({a,b,pixels,kind:link.kind});length+=pixels;}
   }
   const interval=Math.max(85,length/118);
   let until=Math.min(55,length/2),count=0;
   for(const {a,b,pixels,kind} of segments){
    const dx=(b.x-a.x)/pixels,dy=(b.y-a.y)/pixels;
    while(until<=pixels&&count<120){
     const x=a.x+until*dx,y=a.y+until*dy;
     const head=[[x+8*dx,y+8*dy],[x-6*dx-5*dy,y-6*dy+5*dx],[x-6*dx+5*dy,y-6*dy-5*dx]];
     L.polygon(head.map(point=>map.unproject(point)),{interactive:false,color:'#fff',weight:1.5,fillColor:colors[kind],fillOpacity:1}).addTo(arrows);
     until+=interval;count++;
    }
    until-=pixels;
   }
  }
  function dispose(){if(disposed)return;disposed=true;map.off('zoomend',paintArrows);map.off('unload',dispose);arrows.clearLayers();}
  map.on('zoomend',paintArrows);map.on('unload',dispose);paintArrows();return dispose;
 }
 window.DoctorRoutePainter={draw,angle,whenIdle,viewportVersion:map=>viewport(map).version};
})();

/* Decoración local del login: termina al iniciar 2027 en El Salvador. */
(function(){
 const start=Date.parse('2026-12-01T00:00:00-06:00'),end=Date.parse('2027-01-01T00:00:00-06:00');
 const activeAt=ms=>ms>=start&&ms<end;
 let root=null,host=null,timer=null,observer=null,ownedHost=false;
 const now=()=>window.DoctorDirect?.serverNow?.()??Date.now();
 const style=document.createElement('style');style.id='doctorsv-holiday-style';style.textContent=`
 .doctor-holiday-host{position:relative}
 .doctor-holiday-login{position:absolute;inset:0;overflow:hidden;pointer-events:none;z-index:4;border-radius:inherit}
 .doctor-holiday-greeting{position:absolute;top:calc(8px + env(safe-area-inset-top,0px));left:50%;transform:translateX(-50%);white-space:nowrap;padding:5px 15px;border-radius:999px;background:rgba(3,30,78,.72);border:1px solid rgba(255,222,145,.6);color:#fff3cb;box-shadow:0 2px 10px #00245c30;font:600 12px/1.4 system-ui,sans-serif;letter-spacing:.07em}
 .doctor-holiday-snow{position:absolute;inset:0;overflow:hidden}
 .doctor-holiday-flake{position:absolute;left:var(--x);top:-24px;width:var(--size);height:var(--size);border-radius:50%;background:#f8fcff;box-shadow:0 0 5px #bcecff80;opacity:var(--opacity);animation:doctor-holiday-fall var(--duration) linear var(--delay) infinite;will-change:transform}
 .doctor-holiday-flake.star{width:auto;height:auto;background:none;box-shadow:none;color:white;font-size:var(--flake-font,14px);line-height:1}
 @keyframes doctor-holiday-fall{from{transform:translate3d(0,-20px,0) rotate(0)}to{transform:translate3d(var(--sway),var(--snow-travel,360px),0) rotate(230deg)}}
 .doctor-holiday-login[hidden]{display:none!important}
 .doctor-holiday-flight{position:absolute;left:0;right:0;top:48px;height:68px;animation:doctor-santa-flight 24s linear -3s infinite;will-change:transform}
 .doctor-holiday-flight svg{width:190px;height:68px;filter:drop-shadow(0 2px 3px #031d5150)}
 .doctor-holiday-tree{position:absolute;right:12px;bottom:12px;width:clamp(62px,14vw,92px);height:clamp(97px,22vw,144px);filter:drop-shadow(0 2px 4px #00205060)}
 .doctor-holiday-tree .lights{animation:doctor-tree-lights 2.5s ease-in-out infinite alternate}
 @keyframes doctor-santa-flight{0%{transform:translate3d(-220px,8px,0)}25%{transform:translate3d(calc(25% - 165px),-6px,0)}50%{transform:translate3d(calc(50% - 110px),5px,0)}75%{transform:translate3d(calc(75% - 55px),-7px,0)}100%{transform:translate3d(100%,8px,0)}}
 @keyframes doctor-tree-lights{from{opacity:.55}to{opacity:1}}
 @media(prefers-reduced-motion:reduce){.doctor-holiday-flake{animation:none;top:var(--rest);opacity:.45}}
 @media(prefers-reduced-motion:reduce){.doctor-holiday-flight{animation:none;left:8px;transform:none}.doctor-holiday-tree .lights{animation:none}}
 `;document.head.append(style);
 function remove(){if(root)root.remove();if(host&&ownedHost)host.classList.remove('doctor-holiday-host');root=null;host=null;ownedHost=false;if(timer){clearTimeout(timer);timer=null;}}
 function sync(){
  const t=now();if(!activeAt(t)){remove();if(t>=end){observer?.disconnect();document.removeEventListener('visibilitychange',sync);window.removeEventListener('resize',sync);style.remove();}else timer=setTimeout(sync,Math.min(Math.max(1000,start-t),86400000));return;}
  const login=document.getElementById('login'),target=document.getElementById('dsv-login-hero')||login?.querySelector('.login-art');
  if(login&&target){
   if(host!==target||!root?.isConnected){remove();host=target;if(getComputedStyle(host).position==='static'){host.classList.add('doctor-holiday-host');ownedHost=true;}
    root=document.createElement('div');root.className='doctor-holiday-login';root.dataset.holidayUntil='2027-01-01T00:00:00-06:00';
    const snow=document.createElement('div');snow.className='doctor-holiday-snow';snow.setAttribute('aria-hidden','true');
    for(let i=0;i<64;i++){const flake=document.createElement('span');flake.className='doctor-holiday-flake star';flake.textContent='❄';flake.style.cssText='--flake-font:'+(11+i%4*2)+'px;--x:'+((i*37+5)%100)+'%;--size:'+(2+i%3)+'px;--opacity:'+(0.35+i%4*0.12)+';--duration:'+(5+i%5)+'s;--delay:-'+(i*.71)+'s;--sway:'+(i%2?16:-12)+'px;--rest:'+(8+i*6)+'%';snow.append(flake);}
    const flight=document.createElement('div');flight.className='doctor-holiday-flight';flight.setAttribute('aria-hidden','true');
    const deer=(x,y)=>`<g transform="translate(${x} ${y})"><ellipse cx="22" cy="27" rx="19" ry="9" fill="#ba824c"/><path d="M35 27 43 12 52 14 54 20 45 23 39 31" fill="#ba824c"/><path d="m42 13-3-10m3 5 5-5m-5 8-8-4" fill="none" stroke="#e4bd80" stroke-width="2.5" stroke-linecap="round"/><path d="m10 31-9 11m17-9 10 8m2-9 10 10m-4-13 15 2" stroke="#a66b3b" stroke-width="4" stroke-linecap="round"/><path d="m6 24-6-5" stroke="#e4bd80" stroke-width="3" stroke-linecap="round"/><circle cx="54" cy="17" r="3" fill="#f45e65"/><circle cx="48" cy="14" r="1.3" fill="#172b43"/><path d="m40 22 3 2" stroke="#e9c85e" stroke-width="3"/></g>`;
    flight.innerHTML=`<svg viewBox="0 0 250 90" xmlns="http://www.w3.org/2000/svg"><path d="M55 61 Q110 72 160 47 Q186 54 220 30" fill="none" stroke="#e4ce82" stroke-width="1.5"/>${deer(105,21)}${deer(175,5)}<path d="M12 61h57l8-12 7 3-9 20H27Q12 72 12 61" fill="#c83950"/><path d="M18 73q-6 9 12 9h40q13 0 17-8M27 71v9m37-9v9" stroke="#f4d17d" stroke-width="3" fill="none" stroke-linecap="round"/><ellipse cx="23" cy="51" rx="16" ry="18" fill="#b98a4e"/><path d="m16 36 4-7 7 7" fill="#dfb475"/><path d="M36 60V46q1-17 14-17t14 17v14" fill="#ed5361"/><path d="M37 57h26" stroke="#fff6e7" stroke-width="5"/><circle cx="51" cy="26" r="11" fill="#f7c6a1"/><path d="M39 24q-5 17 12 18 16-2 11-18l-8 8-5-1z" fill="#fff7eb"/><path d="M39 20q1-22 22-13l7 12-14-6-2 8" fill="#ed5361"/><path d="M39 21h23" stroke="#fff6e7" stroke-width="5" stroke-linecap="round"/><circle cx="69" cy="19" r="4" fill="#fff7eb"/><path d="m61 43 14 5 10-6" fill="none" stroke="#ed5361" stroke-width="7" stroke-linecap="round"/><circle cx="86" cy="41" r="4" fill="#fff7eb"/></svg>`;
    const tree=document.createElement('div');tree.className='doctor-holiday-tree';tree.setAttribute('aria-hidden','true');tree.innerHTML='<svg viewBox="0 0 60 94" xmlns="http://www.w3.org/2000/svg"><path d="M26 76h8v14h-8z" fill="#c28d57"/><path d="M30 12 12 42h9L6 62h10L1 80h58L44 62h10L39 42h9z" fill="#209869" stroke="#7cdeb5" stroke-width="1"/><path d="m30 1 3 7 8 1-6 5 2 8-7-4-7 4 2-8-6-5 8-1z" fill="#ffdd86"/><path d="m18 40 22 8m-27 9 34 10" stroke="#f8d884" stroke-width="2" fill="none"/><g class="lights"><circle cx="27" cy="34" r="3" fill="#ffdb7c"/><circle cx="37" cy="51" r="3" fill="#ff7288"/><circle cx="19" cy="61" r="3" fill="#81ddff"/><circle cx="40" cy="73" r="3" fill="#ffdc7f"/><circle cx="22" cy="76" r="3" fill="#ff7288"/></g></svg>';
    const greeting=document.createElement('span');greeting.className='doctor-holiday-greeting';greeting.textContent='Felices fiestas';root.append(snow,flight,tree,greeting);host.append(root);
   }
   const travel=(host.clientHeight+48)+'px';if(root.style.getPropertyValue('--snow-travel')!==travel)root.style.setProperty('--snow-travel',travel);
   const paused=document.hidden||login.hidden||login.classList.contains('hidden')||getComputedStyle(login).display==='none';if(root.hidden!==paused)root.hidden=paused;
  }
  if(timer)clearTimeout(timer);timer=setTimeout(sync,Math.min(end-t,86400000));
 }
 observer=new MutationObserver(sync);const login=document.getElementById('login');if(login)observer.observe(login,{childList:true,subtree:true,attributes:true,attributeFilter:['class','hidden','style']});if(document.body)observer.observe(document.body,{childList:true,attributes:true,attributeFilter:['class']});
 document.addEventListener('visibilitychange',sync);window.addEventListener('resize',sync);window.DoctorHoliday={activeAt,until:end,sync};sync();
})();

 // Aviso inmediato al servicio institucional; la entrega pendiente se reintenta en Apps Script.
 let noticeWake31At=0;
 function wakeNotice31(){
  if(!token||Date.now()-noticeWake31At<2000)return Promise.resolve();
  noticeWake31At=Date.now();
  return fetch('https://script.google.com/macros/s/AKfycbx676XFPljcZi9vwElD5dpUnOxfxRFvGNtFdhZb2m0N8V1fQ8c-6ChXT1LWcqNnoiIO/exec',{
   method:'POST',mode:'no-cors',keepalive:true,headers:{'Content-Type':'text/plain;charset=UTF-8'},
   body:JSON.stringify({method:'doctorNoticeWake31',args:[token]})
  }).catch(()=>{});
 }
 if(typeof uiLiveInvalidate==='function'&&typeof loadManagementBell==='function'){
  const beforeNotice31=uiLiveInvalidate;
  uiLiveInvalidate=function(scope,...args){const r=beforeNotice31(scope,...args);if(['incidencia','jornada','notificaciones'].includes(scope))void loadManagementBell();return r;};
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)void loadManagementBell();});
  setInterval(()=>{if(!document.hidden&&state?.user)void loadManagementBell();},30000);
 }
