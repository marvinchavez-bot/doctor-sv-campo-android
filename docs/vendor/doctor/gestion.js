globalThis.APP_VERSION=Object.freeze({name:"1.0.0.29",code:62,date:"2026-12-12"});
let isManagementSession=state?.user?.accessRole==='gerencia';
const managementViews=new Set(['home','personalDashboard','hubPeople','miDashboard','equipo','hubMap','hubTrack','adminTracking','tracking','staffHistory','rutas','fieldReport','sitios','formularios','hubHome','incidencias','hubHistory','hubAnalytics','reportes','registros','hubMarks','adminAttendance','jornada','hubApprovals','hubPermits','adminPermissions','permisos','ejecutivo','operaciones']);
async function managementRequest(action,data={}){return window.DoctorDirect.dispatch(action,token,data);}
window.doctorManagementRpc=async function(name,...args){
 const original=window.doctorManagementBaseRpc;
 if(name==='iniciarSesion'){const result=await original(name,...args);isManagementSession=result.user?.role==='gerencia';return result;}
 if(name==='api'&&args[1]==='operaciones'){
  const packet=args[2]||{},data=packet.data||{};
  if(packet.action==='saveClosure'){const result=await managementExtra('guardarCierre',{site:data.roomId,date:data.date,start:data.start,end:data.end,reason:data.reason,requestId:closureRequestId});closureRequestId=crypto.randomUUID();return result;}
  if(packet.action==='overview'){const request=isManagementSession||state?.user?.accessRole==='gerencia'?managementRequest('operaciones',packet):original(name,...args);const [result,catalog]=await Promise.all([request,managementExtra('cierreCatalogo',{from:data.from,to:data.to})]);managementClosureCatalog=catalog;result.closures=catalog.closures;return result;}
 }
 if(name==='api'&&!['changePassword','logout'].includes(args[1])){
  if(isManagementSession||state?.user?.accessRole==='gerencia')return managementRequest(args[1],args[2]||{});
  try{return await original(name,...args);}catch(error){if(args[1]==='boot'&&/Rol inválido/.test(error.message)){const result=await managementRequest('boot',args[2]||{});isManagementSession=true;return result;}throw error;}
 }
 const result=await original(name,...args);if(name==='api'&&args[1]==='logout')isManagementSession=false;return result;
};
function cleanManagementNavigation(){installHoursNavigation();document.querySelectorAll('[data-question-editor],[data-planning-ai-test],[data-doctor-v2-preview],[data-v2-test-login]').forEach(b=>b.remove());if(state?.user?.accessRole!=='gerencia')return;for(const b of document.querySelectorAll('#nav [data-view],#doctor-rail-nav [data-view]'))if(!managementViews.has(b.dataset.view))b.remove();for(const group of document.querySelectorAll('#nav details'))if(!group.querySelector('[data-view]'))group.remove();const role=$('#userrole');if(role&&role.textContent!=='Gerencia')role.textContent='Gerencia';}
const managementNavBefore=renderNav;renderNav=function(...args){const result=managementNavBefore(...args);cleanManagementNavigation();return result;};
const managementRenderBefore=render;render=function(...args){if(state?.user?.accessRole==='gerencia'&&!managementViews.has(view))view='hubHome';const result=managementRenderBefore(...args);cleanManagementNavigation();return result;};
const managementOpenUserBefore=openUser;openUser=function(...args){managementOpenUserBefore(...args);const form=$('#user-form');if(!form||state?.user.role!=='admin'||state.user.accessRole==='gerencia')return;const sel=form.elements.role;if(![...sel.options].some(o=>o.value==='gerencia'))sel.add(new Option('Gerencia','gerencia'));const old=(state.users||[]).find(u=>u.ID===form.dataset.id);if(old?.Role==='gerencia')sel.value='gerencia';updatePersonalIdInput(form);};
const managementIdBefore=updatePersonalIdInput;updatePersonalIdInput=function(form){if(form?.elements.role?.value!=='gerencia')return managementIdBefore(form);const input=form.elements.personalId,code=input.value.trim().toUpperCase(),duplicate=(state.users||[]).some(u=>u.ID!==form.dataset.id&&String(u.Empleado_ID).toUpperCase()===code);const error=!/^G[0-9]{3}$/.test(code)||Number(code.slice(1))<1?'Usa un ID de Gerencia como G001.':duplicate?'Ese ID ya tiene una cuenta.':'';input.setCustomValidity(error);form.elements.username.value=code;const hint=$('#personal-id-help');if(hint)hint.textContent=error||'Gerencia: acceso operativo sin administración de usuarios.';};
// La selección abre opciones; solo el buscador del desplegable abre el teclado.
const dsvCombos=new WeakMap();let dsvComboActive=null,dsvComboSerial=0;
function dsvComboClose(){const c=dsvComboActive;if(!c)return;if(document.activeElement===c.search)c.search.blur();c.list.remove();c.input.setAttribute('aria-expanded','false');c.input.removeAttribute('aria-activedescendant');dsvComboActive=null;}
function dsvComboPosition(c){const r=c.input.getBoundingClientRect(),h=Math.min(330,innerHeight*.48),below=innerHeight-r.bottom-12;Object.assign(c.list.style,{left:Math.max(8,Math.min(r.left,innerWidth-r.width-8))+'px',width:Math.min(r.width,innerWidth-16)+'px',top:(below>=Math.min(h,160)?r.bottom+5:Math.max(8,r.top-h-5))+'px',maxHeight:Math.max(120,Math.min(h,below>=160?below:r.top-12))+'px'});}
function dsvComboSync(c){const s=c.select,o=s.selectedOptions[0];c.input.value=o?.value?o.textContent.trim():'';c.input.placeholder=s.dataset.comboPlaceholder||s.getAttribute('aria-label')||o?.textContent.trim()||'Seleccionar…';c.input.disabled=s.disabled;c.input.setAttribute('aria-required',String(s.required));if(dsvComboActive===c)dsvComboFilter(c);}
function dsvComboFilter(c){
 const fold=x=>String(x||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim(),q=fold(c.query);
 c.shown=[...c.select.options].filter(o=>!o.hidden&&!o.disabled&&!o.closest('optgroup')?.disabled&&(!q||fold(o.textContent).includes(q)));c.index=c.shown.findIndex(o=>o.selected);if(c.index<0)c.index=0;c.options.replaceChildren();
 for(const[i,o]of c.shown.entries()){
  const n=document.createElement('div');n.id=c.input.id+'-option-'+i;n.setAttribute('role','option');n.setAttribute('aria-selected',String(o.selected));n.textContent=o.textContent;n.dataset.comboIndex=String(i);
  n.addEventListener('pointerdown',e=>{c.pointer={id:e.pointerId,x:e.clientX,y:e.clientY,scroll:c.options.scrollTop,index:i,moved:false};if(e.pointerType==='touch')c.touchUntil=Date.now()+800;if(e.pointerType==='mouse')e.preventDefault();});
  n.addEventListener('pointerup',e=>{const p=c.pointer;c.pointer=null;if(!p||p.id!==e.pointerId||p.moved||Math.abs(e.clientX-p.x)>8||Math.abs(e.clientY-p.y)>8||Math.abs(c.options.scrollTop-p.scroll)>2)return;e.preventDefault();dsvComboChoose(c,i);});c.options.append(n);
 }
 if(!c.shown.length){const n=document.createElement('small');n.className='dsv-combo-note';n.textContent='Sin coincidencias';c.options.append(n);}
 dsvComboPosition(c);dsvComboHighlight(c);
}
function dsvComboHighlight(c){const nodes=c.options.querySelectorAll('[role=option]');nodes.forEach((n,i)=>n.classList.toggle('is-focused',i===c.index));const n=nodes[c.index];if(n){c.input.setAttribute('aria-activedescendant',n.id);c.search.setAttribute('aria-activedescendant',n.id);const top=n.offsetTop-c.options.offsetTop;if(top<c.options.scrollTop)c.options.scrollTop=top;else if(top+n.offsetHeight>c.options.scrollTop+c.options.clientHeight)c.options.scrollTop=top+n.offsetHeight-c.options.clientHeight;}}
function dsvComboChoose(c,index){const o=c.shown[index];if(!o)return;c.query='';c.select.value=o.value;c.input.value=o.value?o.textContent.trim():'';c.input.setCustomValidity('');dsvComboClose();if(document.activeElement===c.input)c.input.blur();c.select.dispatchEvent(new Event('input',{bubbles:true}));c.select.dispatchEvent(new Event('change',{bubbles:true}));dsvComboSync(c);}
function dsvComboOpen(c){if(c.select.disabled)return;dsvComboClose();dsvComboActive=c;c.previousValue=c.select.value;c.query='';c.search.value='';c.input.setAttribute('aria-expanded','true');(c.select.closest('dialog')||document.body).append(c.list);dsvComboFilter(c);}
function decorateSearches(){
 if(typeof dsvHideDuplicateSearches==='function')dsvHideDuplicateSearches();if(dsvComboActive&&!dsvComboActive.select.isConnected)dsvComboClose();
 for(const select of document.querySelectorAll('select')){
  if(dsvCombos.has(select)){const c=dsvCombos.get(select);if(dsvComboActive!==c)dsvComboSync(c);continue;}if(select.multiple||select.closest('#question-editor')||select.dataset.noCombobox==='true')continue;
  const label=select.closest('label')||document.querySelector('label[for="'+CSS.escape(select.id)+'"]'),wrap=document.createElement('span'),input=document.createElement('input'),list=document.createElement('div'),search=document.createElement('input'),options=document.createElement('div');
  wrap.className='dsv-combo';input.type='text';input.readOnly=true;input.inputMode='none';input.id='dsv-combo-'+(++dsvComboSerial);input.autocomplete='off';input.className='dsv-combo-input';input.setAttribute('role','combobox');input.setAttribute('aria-haspopup','listbox');input.setAttribute('aria-expanded','false');input.setAttribute('aria-controls',input.id+'-options');input.setAttribute('aria-label',select.getAttribute('aria-label')||label?.childNodes[0]?.textContent?.trim()||select.name||'Seleccionar');
  list.id=input.id+'-list';list.className='dsv-combo-list';options.className='dsv-combo-options';options.id=input.id+'-options';options.setAttribute('role','listbox');search.type='search';search.autocomplete='off';search.className='dsv-combo-search';search.placeholder='Buscar en esta lista…';search.setAttribute('aria-label','Buscar en '+input.getAttribute('aria-label'));search.setAttribute('aria-controls',options.id);list.append(search,options);
  select.before(wrap);wrap.append(input,select);select.classList.add('dsv-combo-source');select.tabIndex=-1;select.dataset.universalSearch='1';if(label)label.htmlFor=input.id;
  const c={select,input,list,search,options,index:0,shown:[],query:''};dsvCombos.set(select,c);dsvComboSync(c);
  options.addEventListener('pointermove',e=>{const p=c.pointer;if(p&&p.id===e.pointerId&&(Math.abs(e.clientX-p.x)>8||Math.abs(e.clientY-p.y)>8))p.moved=true;});options.addEventListener('pointercancel',()=>{c.pointer=null;c.touchUntil=Date.now()+800;});
  // No focus listener: tabbing, redraws and another selector's change do not open this one.
  input.addEventListener('click',()=>{if(dsvComboActive!==c)dsvComboOpen(c);else dsvComboClose();});
  search.addEventListener('input',()=>{c.query=search.value;dsvComboFilter(c);});
  const keys=e=>{if(e.key==='Escape'){e.preventDefault();dsvComboClose();return;}if(e.key==='Tab'){dsvComboClose();return;}if(!['ArrowDown','ArrowUp','Enter',' '].includes(e.key))return;if(e.target===search&&e.key===' ')return;e.preventDefault();if(dsvComboActive!==c){dsvComboOpen(c);return;}if(e.key==='Enter'||e.key===' '){dsvComboChoose(c,c.index);return;}c.index=Math.max(0,Math.min(c.shown.length-1,c.index+(e.key==='ArrowDown'?1:-1)));dsvComboHighlight(c);};input.addEventListener('keydown',keys);search.addEventListener('keydown',keys);
  select.addEventListener('change',()=>dsvComboSync(c));select.addEventListener('invalid',e=>{e.preventDefault();input.setCustomValidity('Selecciona una opción de la lista.');input.focus({preventScroll:true});input.reportValidity();});
  new MutationObserver(()=>{if(dsvComboActive!==c)dsvComboSync(c);else{c.input.disabled=select.disabled;if(select.disabled)dsvComboClose();}}).observe(select,{childList:true,subtree:true,attributes:true,attributeFilter:['disabled','required','selected','hidden']});
 }
}
document.addEventListener('pointerdown',e=>{const c=dsvComboActive;if(c&&!c.input.contains(e.target)&&!c.list.contains(e.target))dsvComboClose();});
window.addEventListener('resize',()=>{if(dsvComboActive)dsvComboPosition(dsvComboActive);});
document.addEventListener('scroll',e=>{if(dsvComboActive&&!dsvComboActive.list.contains(e.target))dsvComboPosition(dsvComboActive);},true);

let decorationScheduled=false;new MutationObserver(()=>{if(decorationScheduled)return;decorationScheduled=true;requestAnimationFrame(()=>{decorationScheduled=false;cleanManagementNavigation();decorateSearches();installRecipientExtension();});}).observe(document.body,{childList:true,subtree:true});cleanManagementNavigation();decorateSearches();
async function managementExtra(op,data={}){return managementRequest(op,data);}
let managementClosureCatalog=null,closureRequestId=crypto.randomUUID();
opClosuresUI=function(){const catalog=managementClosureCatalog,branches=(catalog?.branches||[]).filter(b=>!opDepartment||b.department===opDepartment||(state.departments||[]).some(d=>d.ID===b.department&&d.Nombre===opDepartment));return '<section class="card"><h2>Registrar cierre de sala</h2><form id="op-closure" class="op-form"><div class="op-grid">'+opSelect('roomId','Sala y servicio',[['','Selecciona una sala…'],...branches.map(b=>[b.id,b.id+' · '+b.name+' · '+(opLabels[b.type]||b.type)])])+opInput('date','Día','date',opCatalog.today,'required')+opInput('start','Inicio del cierre','time','08:00','required')+opInput('end','Fin del cierre','time','17:00','required')+opInput('reason','Motivo del cierre','text','','required maxlength="500"')+'</div><button>Guardar cierre</button></form><p class="tiny muted">Catálogo de sucursales activas. Se registra quién realizó el cierre, su fecha y horario.</p></section>'+opTable(['Sala','Fecha','Horario','Motivo','Registrado por'],(catalog?.closures||[]).map(c=>'<tr><td>'+esc(c.sala)+'<small>'+esc(c.tipo)+'</small></td><td>'+esc(c.fecha)+'</td><td>'+esc(c.inicio+'–'+c.fin)+'</td><td>'+esc(c.motivo)+'</td><td>'+esc(c.registrado_nombre)+'</td></tr>'));};

let recipientExtensionInstalled=false;
function installRecipientExtension(){installOperationalAgent();if(recipientExtensionInstalled||typeof loadExtraFormsAdmin!=='function')return;recipientExtensionInstalled=true;
let formRecipientStaff=[];
const assignedFormsLoadBefore=loadExtraFormsAdmin;loadExtraFormsAdmin=async function(){formRecipientStaff=await managementRequest('destinatariosCatalogo');return assignedFormsLoadBefore();};
const assignedFormOpenBefore=openExtraFormEditor;openExtraFormEditor=function(form){assignedFormOpenBefore(form);extraFormDraft.recipients=form?.destinatarios||null;paintExtraFormEditor();};
const assignedFormPaintBefore=paintExtraFormEditor;paintExtraFormEditor=function(){assignedFormPaintBefore();const fields=$('#extra-fields');if(!fields)return;const selected=extraFormDraft.recipients;fields.insertAdjacentHTML('beforebegin','<fieldset><legend>Asignar formulario</legend><label>Destinatarios<select name="formAudience"><option value="ALL" '+(!selected?'selected':'')+'>Todos los visitadores</option><option value="SELECTED" '+(selected?'selected':'')+'>Sólo visitadores seleccionados</option></select></label><label>Buscar visitador<input type="search" id="form-recipient-search" placeholder="ID o nombre"></label><div style="max-height:230px;overflow:auto">'+formRecipientStaff.map(p=>'<label class="site-check" data-form-recipient><input type="checkbox" name="formRecipient" value="'+esc(p.id)+'" '+(selected?.includes(p.id)?'checked':'')+'><span>'+esc(p.id+' · '+p.name)+'</span></label>').join('')+'</div><p class="tiny muted">Al elegir Todos se ignora la selección individual. En Seleccionados debes marcar al menos una persona.</p></fieldset>');};
const assignedFormCaptureBefore=captureExtraDraft;captureExtraDraft=function(){assignedFormCaptureBefore();const form=$('#extra-form-save');if(form)extraFormDraft.recipients=form.elements.formAudience.value==='ALL'?null:[...form.querySelectorAll('[name=formRecipient]:checked')].map(x=>x.value);};
document.addEventListener('input',event=>{if(event.target.id!=='form-recipient-search')return;const q=event.target.value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();for(const row of document.querySelectorAll('[data-form-recipient]'))row.hidden=!row.textContent.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().includes(q);});

if(state?.user.role==='admin'&&state.user.accessRole!=='gerencia')managementRequest('destinatariosCatalogo').then(rows=>{formRecipientStaff=rows;}).catch(()=>{});
}
installRecipientExtension();

// Extensión del cliente distribuido: mismo diseño y conexión autenticada de la app.
managementViews.add('horasJornada');
function installHoursNavigation(){
 if((state?.user?.accessRole||state?.user?.role)!=='admin')return;
 const nav=$('#nav');if(!nav||nav.querySelector('[data-view="horasJornada"]'))return;
 const group=[...nav.querySelectorAll('details')].find(d=>/recursos humanos|jornada y permisos/i.test(d.querySelector('summary')?.textContent||''))||nav;
 const b=document.createElement('button');b.type='button';b.dataset.cmd='nav';b.dataset.view='horasJornada';b.innerHTML=icon('clock')+'<span>Horas por jornada</span>';b.classList.toggle('active',view==='horasJornada');group.append(b);
 const rail=$('#doctor-rail-nav');if(rail){const copy=b.cloneNode(true);copy.title='Horas por jornada';copy.setAttribute('aria-label','Horas por jornada');copy.querySelector('span')?.remove();rail.insertBefore(copy,rail.querySelector('.ordered-footer'));}
}
let hoursRows=[],hoursEpoch=0;
const operationalRenderBefore=render;render=function(...args){
 if(view!=='horasJornada')return operationalRenderBefore(...args);
 if((state?.user?.accessRole||state?.user?.role)!=='admin'){view='home';return operationalRenderBefore(...args);}
 stopLive();clearInterval(hubTimer);clearInterval(ownMapTimer);clearRouteMaps();hoursEpoch++;renderNav();
 $('#content').innerHTML=header('Horas por jornada','Fecha, marcaciones y tiempo que excede las 8 horas.')+'<section class="card"><form id="hours-query"><div class="grid"><label>Desde<input name="from" type="date" required value="'+esc(state.today)+'"></label><label>Hasta<input name="to" type="date" required value="'+esc(state.today)+'"></label><label>Buscar personal<input name="search" type="search" placeholder="ID o nombre"></label></div><button type="submit">Consultar jornadas</button> <button type="button" class="outline" data-hours-export>Descargar CSV</button><span id="hours-status" role="status" style="margin-left:12px"></span></form><p class="tiny muted">Trabajo = salida menos entrada y almuerzo. El exceso se calcula sobre 8 horas de trabajo. Se muestra también la permanencia total. Sin salida, el tiempo de hoy es provisional; jornadas anteriores incompletas requieren revisión.</p></section><div id="hours-result"></div>';
 loadHoursReport().catch(e=>{if($('#hours-status'))$('#hours-status').textContent=e.message;});
};
function hoursDuration(seconds){if(seconds==null)return '—';const minutes=Math.floor(seconds/60);return Math.floor(minutes/60)+' h '+String(minutes%60).padStart(2,'0')+' min';}
function hoursStamp(value){return value?new Intl.DateTimeFormat('es-SV',{timeZone:'America/El_Salvador',dateStyle:'short',timeStyle:'short'}).format(new Date(value)):'—';}
function filteredHours(){const q=($('#hours-query')?.elements.search.value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();return hoursRows.filter(r=>(r.person+' '+r.name).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().includes(q));}
async function loadHoursReport(){const form=$('#hours-query'),epoch=++hoursEpoch,session=token,status=$('#hours-status'),button=form.querySelector('[type=submit]');button.disabled=true;status.textContent='Consultando…';
 try{const result=await window.DoctorDirect.rpc('doctor_web_horas_admin',{p_token:String(token).replace(/^v2:/,''),p_desde:form.elements.from.value,p_hasta:form.elements.to.value});if(epoch!==hoursEpoch||session!==token||view!=='horasJornada')return;if(!Array.isArray(result?.rows))throw Error('No se recibió el reporte de horas. Pulsa Consultar jornadas para reintentar.');hoursRows=result.rows;paintHoursReport();status.textContent=hoursRows.length+' jornadas · Actualizado '+hoursStamp(result.calculatedAt);}
 finally{if(form.isConnected)button.disabled=false;}
}
function paintHoursReport(){const rows=filteredHours(),final=rows.filter(r=>r.status==='FINALIZADA'),excess=final.reduce((n,r)=>n+(r.excessSeconds||0),0);const box=$('#hours-result');if(!box)return;
 box.innerHTML='<div class="hub-metrics">'+hubMetric('Jornadas finalizadas',final.length)+hubMetric('Jornadas con exceso',final.filter(r=>r.excessSeconds>0).length)+hubMetric('Exceso acumulado',hoursDuration(excess))+'</div><section class="card"><div class="table-wrap" style="overflow:auto;max-height:65vh"><table style="min-width:1400px"><thead><tr>'+['Fecha','ID','Nombre','Entrada','Inicio almuerzo','Fin almuerzo','Salida','Permanencia','Almuerzo','Trabajo','Exceso de trabajo','Exceso de permanencia','Estado'].map(s=>'<th>'+esc(s)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+[r.date,r.person,r.name,hoursStamp(r.start),hoursStamp(r.lunchStart),hoursStamp(r.lunchEnd),hoursStamp(r.end),hoursDuration(r.elapsedSeconds),hoursDuration(r.lunchSeconds),hoursDuration(r.workedSeconds),hoursDuration(r.excessSeconds),hoursDuration(r.elapsedExcessSeconds),r.status].map((v,i)=>'<td style="white-space:nowrap;'+(i===10&&r.excessSeconds>0?'color:var(--danger,#b42318);font-weight:700':'')+'">'+esc(v)+'</td>').join('')+'</tr>').join('')+'</tbody></table>'+(rows.length?'':'<p class="muted">No hay jornadas en este periodo.</p>')+'</div></section>';
}
function exportHoursReport(){const data=[['Fecha','ID','Nombre','Entrada','Inicio almuerzo','Fin almuerzo','Salida','Permanencia minutos','Almuerzo minutos','Trabajo minutos','Exceso trabajo minutos','Exceso permanencia minutos','Estado'],...filteredHours().map(r=>[r.date,r.person,r.name,hoursStamp(r.start),hoursStamp(r.lunchStart),hoursStamp(r.lunchEnd),hoursStamp(r.end),...[r.elapsedSeconds,r.lunchSeconds,r.workedSeconds,r.excessSeconds,r.elapsedExcessSeconds].map(s=>s==null?'':(s/60).toFixed(2)),r.status])],cell=v=>'"'+String(v??'').replace(/^[=+@\-]/,"'$&").replace(/"/g,'""')+'"',blob=new Blob(['\ufeff'+data.map(row=>row.map(cell).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}),url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download='DoctorSV-Horas-'+$('#hours-query').elements.from.value+'.csv';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
function installOperationalAgent(){if(installOperationalAgent.ready||typeof paintAdminAgent!=='function')return;installOperationalAgent.ready=true;
 paintAdminAgent=function(){const p=planningPanel;$('#planning-body').innerHTML='<section class="card"><h2>Agente de rutas</h2><p>Escribe la orden y el agente generará y asignará las rutas válidas. Ejemplo: «Asigna las rutas de mañana para San Salvador». Puedes pedir todos los departamentos o sólo una propuesta. Las rutas existentes se conservan.</p><form id="admin-agent"><div class="grid"><label>Fecha predeterminada<input name="date" type="date" required value="'+planningTomorrow()+'"></label><label>Departamento predeterminado<select name="department">'+option('ALL','Todos los departamentos')+p.departments.map(d=>option(d.id,d.nombre,'SS')).join('')+'</select></label></div><label>Orden<textarea name="message" maxlength="3000" required placeholder="Asigna las rutas de mañana para todos los departamentos"></textarea></label><button>Enviar orden</button> <span id="agent-action-status" role="status"></span></form><div id="admin-agent-result" aria-live="polite"></div></section>';};
}
document.addEventListener('submit',event=>{
 if(event.target.id!=='hours-query'&&event.target.id!=='admin-agent')return;
 event.preventDefault();event.stopImmediatePropagation();const form=event.target;
 if(form.id==='hours-query'){loadHoursReport().catch(e=>{if($('#hours-status'))$('#hours-status').textContent=e.message;});return;}
 const button=form.querySelector('button'),status=$('#agent-action-status');if(button.disabled)return;button.disabled=true;status.textContent='Procesando orden…';
 managementRequest('agenteRutas',Object.fromEntries(new FormData(form))).then(result=>{if(!form.isConnected)return;$('#admin-agent-result').innerHTML='<p>'+esc(result.explanation)+'</p>'+(result.date?'<p>Fecha: '+esc(result.date)+'</p>':'')+hubTable(['Departamento','Resultado','Detalle'],result.results.map(r=>'<tr><td>'+esc(r.name)+'</td><td>'+esc(r.status)+'</td><td>'+esc(r.error||(r.assignments?r.assignments.length+' rutas asignadas':(r.issues||[]).map(x=>x.message).join('; ')))+'</td></tr>'));status.textContent=result.results.some(r=>!['ASIGNADO','PROPUESTA'].includes(r.status))?'Finalizó con observaciones':'Completado';}).catch(e=>{if(form.isConnected)status.textContent=e.message;}).finally(()=>{if(form.isConnected)button.disabled=false;});
},true);
document.addEventListener('input',e=>{if(e.target.closest('#hours-query')&&e.target.name==='search')paintHoursReport();});
document.addEventListener('click',e=>{if(e.target.closest('[data-hours-export]'))exportHoursReport();});
installHoursNavigation();installOperationalAgent();

;
// Estilos visuales: no reemplaza las acciones ni el estado de las marcaciones.
(()=>{
 if(document.getElementById('doctor-negro-jornada'))return;
 if(document.getElementById('doctor-android-blue')||location.origin==='https://appassets.androidplatform.net')document.documentElement.classList.add('doctor-apk-theme');
 const dark=':is(html.doctor-pearl.theme-dark body:is([data-pearl-role="admin"],[data-pearl-role="gerencia"]),html.doctor-pearl body.hub-dark:is([data-pearl-role="admin"],[data-pearl-role="gerencia"]))';
 const style=document.createElement('style');style.id='doctor-negro-jornada';
 style.textContent=`
${dark}{--bg:#000;--card:#000;--soft:#000;--ink:#f5f5f5;--muted:#c5c5c5;--line:#343434;--pearl-bg:#000;--pearl-panel:#000;--pearl-soft:#000;--pearl-ink:#f5f5f5;--pearl-muted:#c5c5c5;--module-wash:#000;--module-edge:#383838;background:#000!important;color:#f5f5f5!important;color-scheme:dark}
${dark} #app :is(.main,.content,.topbar){background:#000!important;background-image:none!important;color:#f5f5f5!important}
${dark} #app #sidebar,${dark} #app #sidebar :is(.doctor-side-account,.ordered-module,.doctor-side-footer){background:#000!important;background-image:none!important;color:#f5f5f5!important;--module-ink:#eee}
${dark} #app #sidebar :is(summary,button){color:#eee!important}
${dark} #app #sidebar button:is(.active,:hover){background:#000!important;color:#fff!important;box-shadow:inset 3px 0 #80b7ff!important}
${dark} #app #content :is(.card,.hub-card,.ax-panel,.ax-kpi,.ax-range,.hub-filters,.metric,.hub-metric,.info-tile,.detail-field,.list-item,.panel,.question-editor,.service-report-section,.site-check,.notice,.empty){background:#000!important;background-image:none!important;border-color:#343434!important;color:#f5f5f5!important;box-shadow:none!important;backdrop-filter:none!important}
${dark} #app #content :is(.hero,.ax-hero,.hub-hero,.ax-empty,.person-banner,.table-wrap,.table-container,.detail-fields,.filters){background:#000!important;background-image:none!important;color:#f5f5f5!important;border-color:#343434!important}
${dark} #app #content :is(p,label,legend,small,h1,h2,h3,h4,summary,.muted,.tiny,.caption,.value,.time){color:#eee!important;text-shadow:none!important;opacity:1!important}
${dark} #app #content :is(.card,.hub-card,.ax-panel,.hub-metric,.info-tile) strong{color:#f5f5f5!important}
${dark} #app #content :is(input,select,textarea,option,table,thead,tbody,tr,th,td){background:#000!important;background-image:none!important;color:#f5f5f5!important;border-color:#343434!important}
${dark} #app #content :is(input,textarea)::placeholder{color:#b8b8b8!important;opacity:1}
${dark} #app #content :is(input,select,textarea):focus{border-color:#72aaff!important;outline:2px solid #72aaff55!important;outline-offset:1px}
${dark} #modal :is(.modal-head,.modal-body,.modal-foot,.card,.detail-field,.info-tile,.panel,.service-report-section){background:#000!important;background-image:none!important;color:#f5f5f5!important;border-color:#343434!important}
${dark} #modal :is(label,p,small,h2,h3,h4,legend,.muted,.tiny){color:#eee!important;opacity:1!important}
${dark} #modal :is(input,select,textarea,option){background:#000!important;color:#f5f5f5!important;border-color:#343434!important}
${dark} #modal :is(input,textarea)::placeholder{color:#b8b8b8!important;opacity:1}
${dark} #sv-form-builder :is(.shell,.bar,.admin,.panel,.question,.question-editor){background:#000!important;background-image:none!important;color:#f5f5f5!important;border-color:#343434!important}
${dark} #app #content :is(.hub-card,.permit-board,.inc-board)>h2{background:#000!important;background-image:none!important;color:#f5f5f5!important;border-bottom:1px solid #343434!important}
html.doctor-apk-theme body #content .steps .step:nth-child(1){--shift-bg:#e1f4ec;--shift-edge:#0e8660;--shift-border:#94d4b7;--shift-ink:#14583f}
html.doctor-apk-theme body #content .steps .step:nth-child(2){--shift-bg:#fff0d2;--shift-edge:#a66b10;--shift-border:#e3b467;--shift-ink:#72490c}
html.doctor-apk-theme body #content .steps .step:nth-child(3){--shift-bg:#eee5fd;--shift-edge:#7953ae;--shift-border:#bfa6e7;--shift-ink:#5b368d}
html.doctor-apk-theme body #content .steps .step:nth-child(4){--shift-bg:#e0eefe;--shift-edge:#2775b7;--shift-border:#96bdee;--shift-ink:#205a8b}
html.doctor-apk-theme body #content .steps .step{background:var(--shift-bg)!important;background-image:none!important;border:1px solid var(--shift-border)!important;border-top:4px solid var(--shift-edge)!important;border-radius:17px;color:var(--shift-ink)!important;box-shadow:0 4px 14px #1734540b}
html.doctor-apk-theme body #content .steps .step :is(h3,.time,.tiny){color:var(--shift-ink)!important;opacity:1!important}
html.doctor-apk-theme body #content .steps .step .circle{background:var(--shift-edge)!important;color:#fff!important;border:0!important;box-shadow:0 0 0 5px #ffffff70}
html.doctor-apk-theme body #content .steps .step button[data-cmd="mark"]{background:var(--shift-edge)!important;background-image:none!important;color:#fff!important;border-color:var(--shift-edge)!important}
html.doctor-apk-theme body #content .steps .step button[data-cmd="mark"]:disabled{opacity:.6!important}
html.doctor-apk-theme body #content .steps .step.current{outline:2px solid var(--shift-edge);outline-offset:3px}
html.doctor-apk-theme body #content .steps .step.done{border-bottom:3px solid var(--shift-edge)!important}
html.doctor-apk-theme body.hub-dark #content .steps .step,html.doctor-apk-theme.theme-dark body #content .steps .step{background:#000!important;color:#f5f5f5!important;border-color:var(--shift-edge)!important}
html.doctor-apk-theme body.hub-dark #content .steps .step :is(h3,.time,.tiny),html.doctor-apk-theme.theme-dark body #content .steps .step :is(h3,.time,.tiny){color:#f5f5f5!important}
`;
 document.head.append(style);
})();

// Un catálogo de servicios compartido por administración y campo.
let serviceRegistryList=()=>state?.services?.length?state.services:[{id:'Farmacia',nombre:'Farmacia',color:'#159879'},{id:'Laboratorio',nombre:'Laboratorio',color:'#8b52d4'},{id:'Imagenes',nombre:'Imágenes',color:'#d78621'}];
const serviceRegistryName=id=>serviceRegistryList().find(s=>s.id===id)?.nombre||id;
// pretty es constante en la web instalada; las etiquetas se obtienen del catálogo sin reasignarla.
let registryReadyToken='',registryLoading=null,registryReport=null,registryFilters={};
async function ensureServiceRegistry(force=false){
 if(!state?.user)return [];
 if(!force&&registryReadyToken===token&&state.services?.length)return state.services;
 if(registryLoading)return registryLoading;
 const session=token;
 registryLoading=fetch('doctor-direct://doctor-planificador',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({op:'serviciosCatalogo',token})}).then(async r=>{const body=await r.json();if(!r.ok||!body.ok)throw Error(body.error||'No se pudo cargar el catálogo de servicios');return body.result;}).then(c=>{if(token===session){state.services=c.serviceTypes||state.services||[];registryReadyToken=session;if(typeof currentServiceReporter!=='undefined')currentServiceReporter=c.reporter||currentServiceReporter;}return c.serviceTypes||[];}).finally(()=>registryLoading=null);
 return registryLoading;
}
function registryUserFields(){
 const form=document.getElementById('user-form');if(!form||!state?.user||state.user.role!=='admin')return;
 const serviceKey=serviceRegistryList().map(s=>s.id).join('|');if(form.dataset.serviceRegistry===serviceKey)return;
 const u=(state.users||[]).find(u=>String(u.ID)===String(form.dataset.id)),p=(state.employees||[]).find(p=>p.Empleado_ID===u?.Empleado_ID)||{};
 const previous=[...form.querySelectorAll('[name=areas]:checked')].map(i=>i.value);
 const all=p.Servicios_Todos!==false;let assigned=previous;
 try{assigned=p.Areas_JSON?JSON.parse(p.Areas_JSON):previous;}catch(_){}
 const old=new Set([...form.querySelectorAll('[name=areas]')].map(i=>i.closest('fieldset')).filter(Boolean));old.forEach(f=>f.remove());
 const fieldset=document.createElement('fieldset');fieldset.id='registry-user-services';fieldset.innerHTML='<legend>Servicios asignados</legend><label class="row"><input type="checkbox" name="allServices" '+(all?'checked':'')+'>Todos los servicios actuales y futuros</label><div class="registry-service-options">'+serviceRegistryList().filter(s=>s.activo!==false).map(s=>'<label class="row"><input type="checkbox" name="areas" value="'+esc(s.id)+'" '+(all||assigned.includes(s.id)?'checked':'')+'><span class="registry-color" style="background:'+(/^#[a-f0-9]{6}$/i.test(s.color)?s.color:'#1766d2')+'"></span>'+esc(s.nombre)+'</label>').join('')+'</div>';
 const submit=form.querySelector('.modal-foot')||form.querySelector('button[type=submit]')||form.lastElementChild;form.insertBefore(fieldset,submit);
 for(const [name,label,type,value] of [['email','Correo electrónico','email',p.Email||u?.Email||''],['phone','Teléfono','tel',p.Telefono||u?.Telefono||'']]){
  let input=form.querySelector('[name='+name+']');if(!input){const wrap=document.createElement('label');wrap.textContent=label;input=document.createElement('input');input.name=name;input.type=type;wrap.append(input);(form.querySelector('.grid')||form).append(wrap);}input.value=value;input.maxLength=name==='email'?254:40;
 }
 form.dataset.serviceRegistry=serviceKey;
}
function registrySelects(){
 const services=serviceRegistryList();
 document.querySelectorAll('select').forEach(select=>{
  if(select.closest('#sv-form-builder')||select.id==='registry-report-service')return;
  const values=[...select.options].map(o=>o.value),tables=values.includes('Formularios_Farmacia')&&values.includes('Formularios_Laboratorio'),types=values.includes('Farmacia')&&values.includes('Laboratorio')&&values.includes('Imagenes');if(!tables&&!types)return;
  const key=services.map(s=>s.id+':'+s.nombre).join('|');if(select.dataset.serviceRegistry===key)return;
  const current=select.value;
  services.forEach(s=>{const value=tables?'Formularios_'+s.id:s.id;let o=[...select.options].find(o=>o.value===value);if(!o){o=document.createElement('option');o.value=value;select.append(o);}o.textContent=(tables?'Formulario · ':'')+s.nombre;});select.value=current;select.dataset.serviceRegistry=key;
 });
}
let registryPaintPending=false;
function scheduleRegistryPaint(){if(registryPaintPending)return;registryPaintPending=true;requestAnimationFrame(()=>{registryPaintPending=false;registryUserFields();registrySelects();});}
new MutationObserver(scheduleRegistryPaint).observe(document.body,{childList:true,subtree:true});
document.addEventListener('change',event=>{
 const input=event.target,form=input.closest('#user-form');if(!form)return;
 if(input.name==='allServices'&&input.checked)form.querySelectorAll('[name=areas]').forEach(i=>i.checked=true);
 if(input.name==='areas')form.querySelector('[name=allServices]').checked=false;
});
const registryOpenUserBefore=openUser;
openUser=function(...args){const result=registryOpenUserBefore(...args);registryUserFields();ensureServiceRegistry().then(scheduleRegistryPaint).catch(e=>toast(e.message,true));return result;};
async function registryPortal(action,data={}){
 const response=await fetch('doctor-direct://doctor-campo',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({method:'portalDoctorV2',args:[action,{token,...data}]})});const body=await response.json();if(!response.ok||!body.ok)throw Error(body.error||'No se pudo consultar servicios');return body.result;
}
const registryNavBefore=renderNav;
renderNav=function(...args){const result=registryNavBefore(...args);if(state?.user.role!=='admin'||state.user.accessRole==='gerencia')return result;const nav=document.getElementById('nav');if(nav&&!nav.querySelector('[data-registry-nav]')){const group=nav.querySelector('[data-view="formulariosAdmin"]')?.parentElement||[...nav.querySelectorAll('details')].find(d=>/Administraci/.test(d.querySelector('summary')?.textContent||''))||nav;const button=document.createElement('button');button.type='button';button.dataset.registryNav='1';button.dataset.view='serviciosAdmin';button.innerHTML=icon('building')+'<span>Servicios</span>';button.classList.toggle('active',view==='serviciosAdmin');group.append(button);}return result;};
const registryRenderBefore=render;
render=function(...args){if(state?.user?.role==='admin'&&state.user.accessRole!=='gerencia'&&view==='serviciosAdmin'){renderNav();return renderServiceRegistry();}const result=registryRenderBefore(...args);if(state?.user)ensureServiceRegistry().then(scheduleRegistryPaint).catch(()=>{});return result;};
async function renderServiceRegistry(){
 stopLive();clearInterval(hubTimer);clearInterval(ownMapTimer);clearRouteMaps();if(hubMap){hubMap.remove();hubMap=null;hubLayer=null;}hubEpoch++;viewEpoch++;const session=token;
 document.getElementById('content').innerHTML=header('Servicios','Catálogo compartido de formularios, sitios, personal y reportes.','<button data-registry-create>Nuevo servicio</button>')+'<p role="status">Cargando servicios…</p>';
 try{const [panel]=await Promise.all([registryPortal('servicios'),ensureServiceRegistry(true)]);if(token!==session||view!=='serviciosAdmin')return;
 document.getElementById('content').innerHTML=header('Servicios','Al crear un servicio desde Formularios queda disponible en toda la app.','<button data-registry-create>Nuevo servicio</button>')+'<section class="card"><div class="table-wrap"><table><thead><tr><th>Servicio</th><th>Prefijo</th><th>Sitios</th><th>Personal de campo habilitado</th><th>Incidencias</th></tr></thead><tbody>'+(panel.services||[]).map(s=>'<tr><td><span class="registry-color" style="background:'+esc(s.color)+'"></span>'+esc(s.nombre)+(s.activo?'':' · Archivado')+'</td><td>'+esc(s.prefijo)+'</td><td>'+s.sites+'</td><td>'+Number(s.people||0)+'<small>'+Number(s.peopleAssigned||0)+' asignados · '+Number(s.peopleAllServices||0)+' con todos los servicios</small></td><td>'+s.incidents+'</td></tr>').join('')+'</tbody></table></div></section><section class="card"><h2>Información por servicio</h2><form id="registry-report-filter" class="grid"><label>Servicio<select id="registry-report-service" name="area"><option value="">Todos los servicios</option>'+serviceRegistryList().map(s=>option(s.id,s.nombre,registryFilters.area||'')).join('')+'</select></label><label>Desde<input name="from" type="date" required value="'+esc(registryFilters.from||state.today.slice(0,8)+'01')+'"></label><label>Hasta<input name="to" type="date" required value="'+esc(registryFilters.to||state.today)+'"></label><button>Consultar</button></form><div id="registry-report-result"></div></section>';
 }catch(e){if(token===session&&view==='serviciosAdmin')document.getElementById('content').innerHTML=header('Servicios','Catálogo de servicios')+'<p role="alert">'+esc(e.message)+'</p>';}
}
async function loadRegistryReport(page=0){
 const result=document.getElementById('registry-report-result');if(!result)return;result.textContent='Consultando…';
 try{const data=await api('hubMonitor',{...registryFilters,page});if(view!=='serviciosAdmin')return;registryReport=data;
 result.innerHTML='<p>'+data.total+' incidencias · Página '+(page+1)+'</p><div class="table-wrap"><table><thead><tr><th>Folio</th><th>Servicio</th><th>Sitio</th><th>Personal</th><th>Fecha</th><th>Estado</th><th>Motivo</th></tr></thead><tbody>'+data.rows.map(r=>'<tr><td>'+esc(r.ID)+'</td><td>'+esc(serviceRegistryName(r.Area))+'</td><td>'+esc(r.Sucursal)+'</td><td>'+esc(r.Empleado)+'</td><td>'+esc(fmt(r.Creado_En))+'</td><td>'+esc(r.Estado)+'</td><td>'+esc(r.Motivo)+'</td></tr>').join('')+'</tbody></table></div><div class="row"><button data-registry-page="'+(page-1)+'" '+(!page?'disabled':'')+'>Anterior</button><button data-registry-page="'+(page+1)+'" '+((page+1)*data.size>=data.total?'disabled':'')+'>Siguiente</button><button data-registry-export>Exportar CSV</button></div>';
 }catch(e){result.textContent=e.message;}
}
document.addEventListener('click',event=>{
 const b=event.target.closest('[data-registry-nav],[data-registry-create],[data-registry-page],[data-registry-export]');if(!b)return;event.preventDefault();event.stopImmediatePropagation();
 if(b.hasAttribute('data-registry-nav')){view='serviciosAdmin';render();return;}
 if(b.hasAttribute('data-registry-create')){window.doctorRegistryCreateRequested=true;view='formulariosAdmin';renderNav();render();return;}
 if(b.hasAttribute('data-registry-page')){loadRegistryReport(Number(b.dataset.registryPage));return;}
 task(async()=>{let page=0,rows=[],data;do{data=await api('hubMonitor',{...registryFilters,page:page++});rows.push(...data.rows);}while(rows.length<data.total&&data.rows.length);const cell=v=>'"'+(/^[=+@-]/.test(String(v??''))?"'":'')+String(v??'').replaceAll('"','""')+'"';const csv=[['Folio','Servicio','Sitio','Personal','Fecha','Estado','Motivo'],...rows.map(r=>[r.ID,serviceRegistryName(r.Area),r.Sucursal,r.Empleado,r.Creado_En,r.Estado,r.Motivo])].map(r=>r.map(cell).join(',')).join('\r\n');const url=URL.createObjectURL(new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8'})),a=document.createElement('a');a.href=url;a.download='Incidencias-por-servicio.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);});
},true);
document.addEventListener('submit',event=>{if(event.target.id!=='registry-report-filter')return;event.preventDefault();event.stopImmediatePropagation();registryFilters=Object.fromEntries(new FormData(event.target));loadRegistryReport();},true);
// Buscar no cambia el tracking: centra la ubicación recibida sin inventar posiciones.
function registryFindPerson(people,text){const q=String(text||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase();if(!q)return null;const norm=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();const exact=people.find(p=>norm(p.employee.Empleado_ID)===q||norm(p.employee.Codigo_Personal)===q);if(exact)return exact;const matches=people.filter(p=>norm([p.employee.Empleado_ID,p.employee.Nombre].join(' ')).includes(q));return matches.length===1?matches[0]:null;}
let registryMapSearchTimer;
document.addEventListener('input',event=>{if(event.target.id!=='hub-map-search')return;clearTimeout(registryMapSearchTimer);registryMapSearchTimer=setTimeout(()=>{const p=registryFindPerson(hubData?.people||[],event.target.value);if(!p)return;hubSelected=String(p.employee.Empleado_ID);const select=document.getElementById('hub-map-person');if(select)select.value=hubSelected;hubMapSelection(true);},180);});
let registryFoundMarker=null;
if(typeof hubMapSelection==='function'){const registryMapSelectionBefore=hubMapSelection;hubMapSelection=function(focus=true){registryMapSelectionBefore(focus);if(focus&&registryFoundMarker){registryFoundMarker.remove();registryFoundMarker=null;}const p=hubData?.people?.find(p=>String(p.employee.Empleado_ID)===String(hubSelected));if(focus&&p?.point&&hubMap){const lat=Number(p.point.Latitud),lng=Number(p.point.Longitud);if(Number.isFinite(lat)&&Number.isFinite(lng)&&Math.abs(lat)<=90&&Math.abs(lng)<=180){hubMap.setView([lat,lng],16);if(!p.active&&window.L)registryFoundMarker=L.circleMarker([lat,lng],{radius:9,color:'#798391',fillOpacity:.9}).addTo(hubMap).bindTooltip(String(p.employee.Empleado_ID),{permanent:true}).bindPopup('Última ubicación recibida · '+fmt(p.point.Timestamp));}} };}
const registryStyle=document.createElement('style');registryStyle.textContent='.registry-color{display:inline-block;width:13px;height:13px;border-radius:5px;margin-right:8px;vertical-align:middle}.registry-service-options{display:flex;gap:14px;flex-wrap:wrap}.registry-service-options label{display:flex;align-items:center;gap:7px}#registry-user-services{margin:18px 0;padding:16px;border:1px solid var(--line);border-radius:14px}';document.head.append(registryStyle);
if(state?.user){ensureServiceRegistry().then(()=>{renderNav();scheduleRegistryPaint();}).catch(()=>{});}



if(typeof hubFiltersHTML==='function'){
 const registryFiltersHTMLBefore=hubFiltersHTML;
 hubFiltersHTML=function(...args){
  const html=registryFiltersHTMLBefore(...args);
  return html.replace(/(<select\b[^>]*\bname=["']area["'][^>]*>)[\s\S]*?(<\/select>)/,(_,head,tail)=>head+hubOption('','Todas las áreas',hubFilters.area)+serviceRegistryList().map(s=>hubOption(s.id,s.nombre,hubFilters.area)).join('')+tail);
 };
}
if(typeof hubMonitoringCharts==='function'){
 hubMonitoringCharts=function(data){
  const services=serviceRegistryList(),groups={};
  for(const s of services)groups[s.nombre]=data.groups?.[s.id]||0;
  return hubCard('Total de incidencias por área',hubBar(groups))+services.map(s=>'<div class="hub-chart-row">'+hubCard('Motivos · '+s.nombre,hubBar(data.motives?.[s.id]||{},s.color||'#397cec'))+hubCard('Evolución diaria · '+s.nombre,hubTrend(data.daily?.[s.id]||{},s.color||'#397cec'))+'</div>').join('');
 };
}

if(typeof hubIncidentTable==='function'){
 const servicesIncidentTableBefore=hubIncidentTable;
 hubIncidentTable=function(rows,...args){return servicesIncidentTableBefore(rows.map(r=>({...r,Area:serviceRegistryName(r.Area)})),...args);};
}

function paintCatalogSitesOnMap(){
 if(!hubMap||!hubLayer||!window.L)return;
 const services=new Map(serviceRegistryList().map(s=>[s.id,s]));
 const branches=hubData?.branches||state.branches||[];
 const remove=[];hubLayer.eachLayer(layer=>{if(String(layer.options?.icon?.options?.className||'').split(' ').includes('site-map-marker'))remove.push(layer);});remove.forEach(layer=>hubLayer.removeLayer(layer));
 for(const b of branches){
  if(b.Latitud==null||b.Longitud==null||b.Latitud===''||b.Longitud==='')continue;
  const lat=Number(b.Latitud),lng=Number(b.Longitud);if(!Number.isFinite(lat)||!Number.isFinite(lng)||Math.abs(lat)>90||Math.abs(lng)>180)continue;
  const type=b.type||b.Tipo||b.tipo,service=services.get(type),color=/^#[a-f0-9]{6}$/i.test(service?.color)?service.color:'#64748b',short=['Farmacia','Laboratorio','Imagenes'].includes(type)?(service?.prefijo||type).slice(0,1):(service?.prefijo||type||'S').slice(0,4);
  const node=document.createElement('div');node.textContent=(service?.nombre||type)+' · '+b.Nombre+(b.Direccion?' · '+b.Direccion:'');
  L.marker([lat,lng],{icon:L.divIcon({className:'site-map-marker',html:'<span style="display:grid;place-items:center;background:'+color+';color:#fff;min-width:32px;height:28px;border-radius:7px;font-size:10px;font-weight:800;border:2px solid #fff;box-shadow:0 2px 6px #0004">'+esc(short)+'</span>',iconSize:[34,28],iconAnchor:[17,14]})}).addTo(hubLayer).bindPopup(node);
 }
 const legend=document.getElementById('hub-map-legend');
 if(legend)legend.innerHTML=serviceRegistryList().map(s=>'<span><i style="background:'+(/^#[a-f0-9]{6}$/i.test(s.color)?s.color:'#64748b')+'"></i>'+esc(s.nombre)+'</span>').join('')+'<span>● Personal · gris: ubicación antigua</span>';
}
const catalogSitesMapBefore=hubPaintMap;
hubPaintMap=function(...args){const result=catalogSitesMapBefore(...args);paintCatalogSitesOnMap();return result;};

// El catálogo ya está cargado: filtrar no vuelve a consultar al servidor.
let branchesDepartmentSelected='',branchesServiceSelected='';
const branchSearchNormalize=value=>String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase();
function filterBranchesByDepartment(branches,department,query,service=''){
 const dep=branchSearchNormalize(department),q=branchSearchNormalize(query);
 return branches.filter(b=>(!service||b.type===service)&&(!dep||branchSearchNormalize(b.Departamento||b.departamento)===dep)&&(!q||branchSearchNormalize([b.Codigo,b.ID,b.Nombre,b.Cadena,b.Departamento,b.Direccion,serviceRegistryName(b.type)].join(' ')).includes(q)));
}
function mountBranchesDepartmentFilter(){
 const search=document.getElementById('hub-branch-search');if(!search)return;
 let controls=document.getElementById('branch-department-controls');
 if(!controls){
  controls=document.createElement('div');controls.id='branch-department-controls';controls.className='hub-filters';search.before(controls);
  const department=document.createElement('label');department.textContent='Departamento geográfico';const select=document.createElement('select');select.id='branch-department-filter';select.setAttribute('aria-label','Filtrar sucursales por departamento');department.append(select);
  const searchLabel=document.createElement('label');searchLabel.textContent='Buscar sitio';searchLabel.append(search);search.placeholder='Nombre, código, cadena o dirección';
  const reset=document.createElement('button');reset.id='branch-department-clear';reset.type='button';reset.className='outline';reset.textContent='Limpiar filtros';controls.append(department,searchLabel,reset);
 }
 let serviceSelect=document.getElementById('branch-service-filter');
 if(!serviceSelect){const label=document.createElement('label');label.textContent='Área / servicio';serviceSelect=document.createElement('select');serviceSelect.id='branch-service-filter';serviceSelect.setAttribute('aria-label','Filtrar sitios por servicio');label.append(serviceSelect);controls.prepend(label);}
 const services=serviceRegistryList(),serviceSignature=JSON.stringify(services.map(s=>[s.id,s.nombre]));
 if(serviceSelect.dataset.services!==serviceSignature){serviceSelect.innerHTML=option('','Todos los servicios',branchesServiceSelected)+services.map(s=>option(s.id,s.nombre,branchesServiceSelected)).join('');serviceSelect.dataset.services=serviceSignature;}
 if(branchesServiceSelected&&!services.some(s=>s.id===branchesServiceSelected))branchesServiceSelected='';serviceSelect.value=branchesServiceSelected;
 const select=document.getElementById('branch-department-filter'),departments=[...new Set([...(state.departments||[]).map(d=>d.Nombre||d.nombre),...(state.branches||[]).map(b=>b.Departamento||b.departamento)].filter(Boolean))].sort((a,b)=>a.localeCompare(b,'es'));
 const signature=JSON.stringify(departments);if(select.dataset.departments!==signature){select.innerHTML=option('','Todos los departamentos',branchesDepartmentSelected)+departments.map(d=>option(d,d,branchesDepartmentSelected)).join('');select.dataset.departments=signature;}
 if(branchesDepartmentSelected&&!departments.includes(branchesDepartmentSelected))branchesDepartmentSelected='';select.value=branchesDepartmentSelected;
}
hubBranchesList=function(query=''){
 mountBranchesDepartmentFilter();const box=document.getElementById('hub-branches-list');if(!box)return;
 const all=state.branches||[],rows=filterBranchesByDepartment(all,branchesDepartmentSelected,query,branchesServiceSelected);
 box.innerHTML='<p role="status">'+rows.length+' de '+all.length+' sucursales'+(branchesServiceSelected?' · '+esc(serviceRegistryName(branchesServiceSelected)):'')+(branchesDepartmentSelected?' · '+esc(branchesDepartmentSelected):'')+'</p><p class="muted tiny">Desliza horizontalmente para ver todas las columnas.</p>'+hubTable(['Sucursal','Cadena','Servicio','Departamento','Dirección','Teléfono','Coordenadas','Estado','Acciones'],rows.map(b=>'<tr><td>'+esc(b.Nombre)+'</td><td>'+esc(b.Cadena||'')+'</td><td>'+esc(serviceRegistryName(b.type))+'</td><td>'+esc(b.Departamento||'')+'</td><td>'+esc(b.Direccion||'')+'</td><td>'+esc(b.Telefono||'')+'</td><td>'+(b.Latitud!=null&&b.Longitud!=null?esc(b.Latitud+', '+b.Longitud):'Sin coordenadas')+'</td><td>'+badge(isActive(b.Activo)?'ACTIVA':'INACTIVA')+'</td><td><button data-hub="branch-edit" data-id="'+esc(b.key)+'">Editar</button></td></tr>'));
 const wrap=box.querySelector('.table-wrap');if(wrap){wrap.tabIndex=0;wrap.setAttribute('aria-label','Sucursales filtradas por servicio y departamento, desplazamiento horizontal');}
};
document.addEventListener('change',event=>{if(!['branch-department-filter','branch-service-filter'].includes(event.target.id))return;if(event.target.id==='branch-service-filter')branchesServiceSelected=event.target.value;else branchesDepartmentSelected=event.target.value;hubBranchesList(document.getElementById('hub-branch-search')?.value||'');});
document.addEventListener('click',event=>{if(!event.target.closest('#branch-department-clear'))return;branchesDepartmentSelected='';branchesServiceSelected='';const search=document.getElementById('hub-branch-search');if(search)search.value='';hubBranchesList('');});
if(state?.user&&document.getElementById('hub-branches-list'))hubBranchesList(document.getElementById('hub-branch-search')?.value||'');



// Detalle compacto de incidencias; el resto de roles conserva su vista.
const incAdminKey=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase().replace(/[^A-Z0-9]/g,'');
const incidentPresentation22=(()=>{
const fieldKey=value=>String(value??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase().replace(/[^A-Z0-9]/g,'');
const fieldAliases={DIRECCIONDECORREOELECTRONICO:'EMAILCONTACTO',CORREOELECTRONICO:'EMAILCONTACTO',CORREODECONTACTO:'EMAILCONTACTO',MOTIVOAUTOMATICODELAALERTA:'MOTIVOALERTA',MOTIVODEALERTA:'MOTIVOALERTA',ACCIONTOMADA:'ACCIONTOMADASITIO',ACCIONTOMADAENELSITIO:'ACCIONTOMADASITIO',ACCIONREALIZADA:'ACCIONREALIZADASITIO',ACCIONREALIZADAENSITIO:'ACCIONREALIZADASITIO',RESPONSABLEDELSEGUIMIENTO:'RESPONSABLESEGUIMIENTO',CUENTACONTICKETDECALLCENTER:'CUENTATICKETCALLCENTER',DETICKET:'NUMTICKET',TICKETCALLCENTER:'NUMTICKET',HORADEAPERTURA:'HORAAPERTURA',PERSONASENESPERASINSILLASINTERNAS:'PERSONASESPERASINSILLAS',PERSONASENESPERAFUERADESUCURSAL:'PERSONASESPERAFUERA',OTROQUEAFECTELAATENCION:'OTROAFECTEATENCION',OTROQUEDETENGAOPONGAENRIESGOLAOPERACION:'OTRORIESGOOPERACION',PACIENTESENFILAEXTERNADOCTORSV:'PACIENTESFILAEXTERNADOCTORSV',PACIENTESENSALADOCTORSV:'PACIENTESSALADOCTORSV',CUANTASRECEPCIONESDOCTORSV:'RECEPCIONESDOCTORSV',PACIENTESCONSOBREAYUNO:'PACIENTESSOBREAYUNO',TIEMPODEESPERA:'TIEMPOESPERAMINUTOS'};
const fieldLabels={FECHA:'Fecha',HORA:'Hora',EMAILCONTACTO:'Correo de contacto',COMENTARIOBREVE:'Comentario breve',MOTIVOALERTA:'Motivo de alerta',ACCIONTOMADASITIO:'Acción tomada en el sitio',ACCIONREALIZADASITIO:'Acción realizada en el sitio',RESPONSABLESEGUIMIENTO:'Responsable del seguimiento',CUENTATICKETCALLCENTER:'¿Cuenta con ticket de Call Center?',NUMTICKET:'Número de ticket',HORAAPERTURA:'Hora de apertura',PERSONASESPERASINSILLAS:'Personas en espera sin sillas',PERSONASESPERAFUERA:'Personas en espera fuera de la sucursal',OTROAFECTEATENCION:'Otro que afecta la atención',OTRORIESGOOPERACION:'Otro riesgo para la operación',PACIENTESFILAEXTERNADOCTORSV:'Pacientes en fila externa Doctor SV',PACIENTESSALADOCTORSV:'Pacientes en sala Doctor SV',RECEPCIONESDOCTORSV:'Recepciones Doctor SV',PACIENTESSOBREAYUNO:'Pacientes con sobreayuno',TIEMPOESPERAMINUTOS:'Tiempo de espera (minutos)',CADENASUCURSAL:'Cadena / sucursal',DEPARTAMENTO:'Departamento',VISITADOR:'Visitador',SUPERVISOR:'Supervisor'};
const hiddenFields=new Set(['ROW','ID','FOLIO','FOLIOORIGEN','FOLIOORIGINAL','FOLIOCORTO','TICKET','SERVICIO','ORIGEN','ESTADO','ESTADOORIGEN','ESTADOORIGINAL','REVISIONIMPORTACION','MARCATEMPORAL','TIMESTAMP','EXC','CREADOEN','ACTUALIZADOEN','UPDATEDAT','HISTORIALFLUJO','ASIGNADOA','EMPLEADOID','PERSONALID','SUPERVISORID','SUCURSALID','PUNTUACION','FORMULARIOREVISION','ANALITICA','RESPUESTAS','RESPUESTASADICIONALES','MBSOURCEHASH','REQUESTID','REQUESTHASH']);
function displayValue(key,value){if(key==='FECHA'){const m=String(value).match(/^(\d{4})-(\d{2})-(\d{2})(?:T|$)/);if(m)return m[3]+'/'+m[2]+'/'+m[1];}if(key==='HORA'){const m=String(value).match(/(?:^|T)(\d{2}):(\d{2})(?::(\d{2}))?/);if(m)return m[1]+':'+m[2]+(m[3]&&m[3]!=='00'?':'+m[3]:'');}return typeof value==='boolean'?(value?'Sí':'No'):Array.isArray(value)?value.filter(v=>v!=null&&typeof v!=='object').join(', '):value;}
function cleanIncidentForm(form={}){
 const out=Object.create(null),fields=new Map(),links=new Set(),source={...(form.Respuestas&&typeof form.Respuestas==='object'&&!Array.isArray(form.Respuestas)?form.Respuestas:{}),...form};
 const add=(key,value)=>{
  if(key.startsWith('_')){out[key]=value;return;}
  const raw=fieldKey(key),canonical=fieldAliases[raw]||raw;
  if(['ARCHIVOID','ARCHIVONOMBRE','ARCHIVOMIME'].includes(raw)){out[{ARCHIVOID:'Archivo_ID',ARCHIVONOMBRE:'Archivo_Nombre',ARCHIVOMIME:'Archivo_Mime'}[raw]]=value;return;}
  if(/EVIDENCIA|ANEXOEVIDENCIA|ADJUNTOSORIGEN/.test(raw)){for(const link of String(value||'').match(/https?:\/\/[^\s<>"']+/g)||[])try{const u=new URL(link.replace(/[),;]+$/,''));if(['http:','https:'].includes(u.protocol))links.add(u.href);}catch(_){}return;}
  if(hiddenFields.has(canonical)||/^(REQUEST|ELIMINAD|GPS|ARCHIVO|IMPORTACION)/.test(raw)||value==null||value===''||typeof value==='object'&&!Array.isArray(value))return;
  const label=fieldLabels[canonical]||String(key).replace(/^[^\p{L}\p{N}]+/u,'').replace(/_/g,' ').trim(),score=key===label?4:/^[A-Za-z0-9_]+$/.test(key)?3:2;
  if(!fields.has(canonical)||fields.get(canonical).score<score)fields.set(canonical,{label,value:displayValue(canonical,value),score});
 };
 for(const [key,value]of Object.entries(source))add(key,value);
 for(const q of Array.isArray(form.Respuestas_Adicionales)?form.Respuestas_Adicionales:[])if(q&&typeof q.pregunta==='string')add(q.pregunta,q.respuesta);
 for(const {label,value}of fields.values())out[label]=value;
 for(const link of Array.isArray(form._evidenciasOriginales)?form._evidenciasOriginales:[])if(typeof link==='string'&&/^https?:\/\//.test(link))links.add(link);
 if(links.size){out.Evidencia=[...links][0];out._evidenciasOriginales=[...links];}
 return out;
}
function incidentDisplayFields(form){return Object.entries(cleanIncidentForm(form)).filter(([key,value])=>!key.startsWith('_')&&!['Archivo_ID','Archivo_Nombre','Archivo_Mime','Evidencia'].includes(key)&&value!=null&&value!=='').map(([label,value])=>({label,value}));}

return {cleanIncidentForm,incidentDisplayFields};})();
function incAdminFields(form){return incidentPresentation22.incidentDisplayFields(form).filter(f=>incAdminKey(f.label)!=='MOTIVODEALERTA');}
const incAdminSvg=kind=>'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(kind==='chat'?'<path d="M21 11a8 8 0 0 1-8 8H7l-4 3V11a9 9 0 0 1 18 0Z"/><path d="M7 9h10M7 13h6"/>':kind==='image'?'<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8" cy="8" r="1"/><path d="m3 17 6-6 4 4 3-3 5 5"/>':'<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><path d="M14 2v6h6M8 13h8M8 17h6"/>')+'</svg>';
function incAdminDriveLinks(form,messages){
 const links=new Map();
 const add=value=>{for(const text of String(value||'').match(/https:\/\/[^\s<>"']+/g)||[]){try{const u=new URL(text.replace(/[),;]+$/,''));if(!['drive.google.com','docs.google.com'].includes(u.hostname))continue;const id=u.pathname.match(/\/d\/([A-Za-z0-9_-]+)/)?.[1]||u.searchParams.get('id');if(id&&/^[A-Za-z0-9_-]{10,160}$/.test(id))links.set(id,{id,url:'https://drive.google.com/file/d/'+id+'/view'});}catch(_){}}};
 for(const link of form?._evidenciasOriginales||[])add(link);
 for(const [key,value] of Object.entries(form||{}))if(!key.startsWith('_')&&/EVIDENCIA|ADJUNTO/.test(incAdminKey(key)))add(value);
 for(const m of messages||[])add(m.Evidencia_Origen);
 return [...links.values()].slice(0,12);
}
let incAdminOpenSeq=0,incAdminBlobUrls=[];
function incAdminRelease(){for(const u of incAdminBlobUrls)URL.revokeObjectURL(u);incAdminBlobUrls=[];}
const incAdminShowBefore=showModal;
showModal=function(...args){incAdminRelease();document.getElementById('modal')?.classList.remove('inc-admin');return incAdminShowBefore(...args);};
document.getElementById('modal')?.addEventListener('close',()=>{incAdminOpenSeq++;incAdminRelease();document.getElementById('modal')?.classList.remove('inc-admin');});
const incAdminOpenBefore=openIncident;
openIncident=async function(id){
 if(state?.user?.role!=='admin'||state.user.accessRole==='gerencia')return incAdminOpenBefore(id);
 const seq=++incAdminOpenSeq,session=token;
 showModal('Detalle de incidencia','<div class="detail-loading" role="status"><div class="skeleton"></div><p>Consultando incidencia…</p></div>');
 let x;try{x=await api('incidentDetail',{id});}catch(error){if(seq===incAdminOpenSeq&&session===token&&document.getElementById('modal')?.open)showModal('No se pudo abrir la incidencia','<p>'+esc(error.message)+'</p><button data-inc="open" data-id="'+esc(id)+'">Reintentar</button>');return;}
 if(seq!==incAdminOpenSeq||session!==token||!state||!document.getElementById('modal')?.open)return;
 incidentDetail=x;incidentRetry=null;
 const t=x.incident,form=x.form||{},messages=x.messages||[],service=serviceRegistryList().find(s=>s.id===t.Area),color=/^#[a-f0-9]{6}$/i.test(service?.color)?service.color:'#1766d2',closed=t.Estado==='Finalizado',fields=incAdminFields(form),drive=incAdminDriveLinks(form,messages);
 const evidence=(form.Archivo_ID?'<div class="inc-native-preview" role="status">Preparando vista previa…</div>':'')+drive.map((f,n)=>'<figure class="inc-evidence"><a href="'+esc(f.url)+'" target="_blank" rel="noopener noreferrer"><img loading="lazy" referrerpolicy="no-referrer" src="https://drive.google.com/thumbnail?id='+esc(f.id)+'&amp;sz=w1000" alt="Evidencia '+(n+1)+'"></a><figcaption><a href="'+esc(f.url)+'" target="_blank" rel="noopener noreferrer">Abrir evidencia '+(n+1)+' ↗</a><span class="inc-preview-fallback" hidden>La vista previa requiere acceso al archivo de Drive.</span></figcaption></figure>').join('');
 const history=messages.map(m=>'<article class="inc-entry"><div class="inc-entry-meta"><strong>'+esc(m.Autor||m.Nombre||'Autor no indicado')+'</strong><time>'+esc(fmt(m.Fecha))+'</time></div><span class="inc-entry-action">'+esc(pretty(m.Accion))+'</span><p>'+esc(m.Texto||'Sin comentario')+'</p>'+incidentFileButton(t,m.Archivo_ID,m.Archivo_Nombre)+'</article>').join('')||'<div class="inc-empty">Todavía no hay mensajes de seguimiento.</div>';
 const update=closed?'<div class="inc-closed">Incidencia finalizada. El historial se conserva.</div>':'<section class="inc-update"><h3>Actualizar incidencia</h3><form id="inc-message" data-id="'+esc(t.ID)+'"><label>Mensaje<textarea name="text" required maxlength="6000" rows="3" placeholder="Escribe la gestión realizada…"></textarea></label><div class="inc-update-row"><label>Acción<select name="action"><option value="ACTUALIZAR">Enviar actualización</option>'+(x.canManage?'<option value="FINALIZAR">Finalizar incidencia</option>':'<option value="SOLVENTADA">Informar que está solventada</option>')+'</select></label><label>Adjunto<input type="file" name="attachment" accept="image/jpeg,image/png,application/pdf"></label></div><div class="inc-send"><small>PDF, JPG o PNG · máximo 20 MB</small><button type="submit">Enviar actualización</button></div></form></section>';
 showModal(t.ID+' · '+(service?.nombre||pretty(t.Area)), '<div class="inc-summary"><div>'+badge(t.Estado)+'<h3>'+esc(t.Sucursal||'Sucursal no indicada')+'</h3><p>'+esc(t.Empleado)+' · '+esc(t.Origen||'Campo')+' · '+esc(fmt(t.Creado_En))+'</p></div></div><div class="inc-columns"><section class="inc-pane"><h3 class="inc-pane-title">'+incAdminSvg('file')+' Datos de la incidencia</h3><div class="inc-pane-scroll" tabindex="0" aria-label="Datos y evidencia de la incidencia"><div class="inc-motive"><small>Motivo de alerta</small><strong>'+esc(t.Motivo||form.Motivo_Alerta||'Sin motivo indicado')+'</strong></div>'+'<table class="inc-data"><tbody>'+fields.map(f=>'<tr><th scope="row">'+esc(f.label)+'</th><td>'+esc(f.value)+'</td></tr>').join('')+'</tbody></table>'+(evidence?'<section class="inc-evidence-section"><h4>'+incAdminSvg('image')+' Evidencia</h4>'+evidence+'</section>':'<p class="inc-empty">Sin evidencia adjunta.</p>')+'</div></section><section class="inc-pane"><h3 class="inc-pane-title">'+incAdminSvg('chat')+' Conversación y seguimiento <span>'+messages.length+'</span></h3><div class="inc-pane-scroll" tabindex="0" aria-label="Conversación y actualización">'+history+update+'</div></section></div>');
 const modal=document.getElementById('modal');modal.classList.add('inc-admin');modal.style.setProperty('--inc-service',color);
 for(const img of modal.querySelectorAll('.inc-evidence img'))img.addEventListener('error',()=>{img.hidden=true;img.closest('figure').querySelector('.inc-preview-fallback').hidden=false;},{once:true});
 if(form.Archivo_ID)void incAdminLoadPreview(t.ID,form.Archivo_ID,seq);
 void (async()=>{try{const ids=['NUEVA-'+id,...messages.map(m=>m.ID)];for(let i=0;i<ids.length;i+=200){if(seq!==incAdminOpenSeq||session!==token)return;await api('incidentRead',{id,eventIds:ids.slice(i,i+200)});}if(seq===incAdminOpenSeq)await pollIncidents();}catch(_){/* El detalle sigue visible si falla la confirmación de lectura. */}})();
};
async function incAdminLoadPreview(id,fileId,seq){
 try{
  const f=await api('incidentFile',{id,fileId});if(seq!==incAdminOpenSeq||!document.getElementById('modal')?.open)return;
  const box=document.querySelector('#modal .inc-native-preview');if(!box)return;
  if(!['image/jpeg','image/png','application/pdf'].includes(f.mime))throw Error('Formato sin vista previa');
  if(!f.base64||f.base64.length>Math.ceil(20971520/3)*4)throw Error('Archivo demasiado grande');
  const url=URL.createObjectURL(new Blob([Uint8Array.from(atob(f.base64),c=>c.charCodeAt(0))],{type:f.mime}));incAdminBlobUrls.push(url);
  box.innerHTML=(f.mime.startsWith('image/')?'<a class="inc-native-image" target="_blank" rel="noopener"><img alt="Evidencia adjunta"></a>':'<p>Documento PDF adjunto</p>')+'<a class="inc-native-download" download>Abrir / descargar '+esc(f.name||'evidencia')+'</a>';
  const image=box.querySelector('img');if(image){image.src=url;box.querySelector('.inc-native-image').href=url;}
  const download=box.querySelector('.inc-native-download');download.href=url;download.download=f.name||'evidencia';
 }catch(_){if(seq!==incAdminOpenSeq)return;const box=document.querySelector('#modal .inc-native-preview');if(box)box.innerHTML='<p>No se pudo cargar la vista previa.</p>'+incidentFileButton({ID:id},fileId,'evidencia');}
}
const incAdminStyle=document.createElement('style');incAdminStyle.textContent=`
#modal.inc-admin{width:min(1180px,calc(100vw - 32px));max-width:1180px;max-height:92dvh;border-radius:20px;overflow:hidden}
#modal.inc-admin .modal-head{background:var(--inc-service)!important;background-image:none!important;color:#fff!important;padding:16px 22px}
#modal.inc-admin .modal-head :is(h2,button,svg){color:#fff!important}#modal.inc-admin .modal-head h2{font-size:18px}
#modal.inc-admin #modal-body{max-height:calc(92dvh - 76px)!important;height:auto!important;padding:18px!important;overflow-y:auto!important;overflow-x:hidden!important;display:block!important}#modal.inc-admin #modal-body>div,#modal.inc-admin #modal-body>section{margin-bottom:18px}
#modal.inc-admin .inc-summary h3{font-size:18px;margin:8px 0 4px;line-height:1.3}#modal.inc-admin .inc-summary p{margin:0;font-size:12px;color:var(--muted)}
#modal.inc-admin .inc-columns{display:grid;grid-template-columns:minmax(0,1.08fr) minmax(0,1fr);gap:16px;flex:none;min-height:480px;align-items:start}
#modal.inc-admin .inc-pane{border:1px solid var(--line,#dce4ed);border-radius:14px;overflow:hidden;display:flex;flex-direction:column;min-height:480px;background:var(--card,#fff)}
#modal.inc-admin .inc-pane-title{display:flex;align-items:center;gap:9px;font-size:14px;margin:0;padding:14px 16px;border-bottom:1px solid var(--line,#dce4ed);background:color-mix(in srgb,var(--inc-service) 9%,white);color:var(--ink,#183248)}
#modal.inc-admin .inc-pane-title svg{color:var(--inc-service)}#modal.inc-admin .inc-pane-title span{margin-left:auto;font-size:12px;border-radius:8px;padding:2px 7px;background:var(--card,#fff)}
#modal.inc-admin .inc-pane-scroll{overflow:visible!important;padding:14px 16px;flex:none;min-height:0}
#modal.inc-admin .inc-data{width:100%;border-collapse:collapse;table-layout:fixed;font-size:12px}#modal.inc-admin .inc-data :is(th,td){background:transparent!important;color:var(--ink,#183248)!important;padding:9px 8px;vertical-align:top;border-bottom:1px solid var(--line,#e5eaf0);text-align:left;overflow-wrap:anywhere;white-space:pre-wrap}
#modal.inc-admin .inc-data th{width:44%;font-size:11px;font-weight:600;color:var(--muted,#607087)!important;text-transform:none;letter-spacing:normal}
#modal.inc-admin .inc-motive{display:flex;flex-direction:column;gap:5px;border-left:3px solid var(--inc-service);padding:8px 11px;margin:0 0 10px}#modal.inc-admin .inc-motive small{font-size:11px;color:var(--muted)}#modal.inc-admin .inc-motive strong{font-size:14px}
#modal.inc-admin .inc-review{font-size:11px;padding:9px 10px;background:#fff5dd;color:#795308;border-radius:8px}
#modal.inc-admin .inc-entry{border-left:3px solid var(--inc-service);padding:10px 12px;margin-bottom:10px;background:var(--soft,#f6f8fb);border-radius:0 10px 10px 0}
#modal.inc-admin .inc-entry-meta{display:flex;flex-wrap:wrap;justify-content:space-between;gap:5px;font-size:11px}#modal.inc-admin .inc-entry-meta time{color:var(--muted)}#modal.inc-admin .inc-entry-action{display:inline-block;font-size:10px;font-weight:600;color:var(--inc-service);margin-top:5px}#modal.inc-admin .inc-entry p{font-size:12px;line-height:1.5;margin:6px 0 0;white-space:pre-wrap;overflow-wrap:anywhere}
#modal.inc-admin .inc-update{border-top:1px solid var(--line);padding-top:14px;margin-top:16px}#modal.inc-admin .inc-update h3{font-size:14px;margin:0 0 10px}#modal.inc-admin .inc-update label{font-size:11px}#modal.inc-admin .inc-update :is(input,select,textarea){font-size:12px;padding:10px;min-width:0}#modal.inc-admin .inc-update textarea{min-height:82px}#modal.inc-admin .inc-update-row{display:grid;grid-template-columns:1fr 1fr;gap:10px}#modal.inc-admin .inc-send{display:flex;gap:10px;align-items:center;justify-content:space-between;margin-top:12px}#modal.inc-admin .inc-send small{font-size:10px;color:var(--muted)}#modal.inc-admin .inc-send button{background:var(--inc-service)!important;color:white!important;font-size:12px}
#modal.inc-admin .inc-evidence-section{margin-top:18px}#modal.inc-admin .inc-evidence-section h4{display:flex;gap:8px;align-items:center;font-size:13px}#modal.inc-admin .inc-evidence{margin:12px 0}#modal.inc-admin :is(.inc-evidence img,.inc-native-preview img){width:100%;max-height:270px;object-fit:contain;border-radius:10px;background:var(--soft,#f4f7fa)}#modal.inc-admin .inc-evidence figcaption{font-size:11px;margin-top:6px}#modal.inc-admin .inc-preview-fallback{display:block;margin-top:5px;color:var(--muted)}#modal.inc-admin [hidden]{display:none!important}#modal.inc-admin .inc-native-download{font-size:11px;display:block;margin-top:7px}
#modal.inc-admin .inc-reference{margin-top:16px;font-size:11px;color:var(--muted)}#modal.inc-admin .inc-reference dl{display:grid;grid-template-columns:110px 1fr;gap:6px}#modal.inc-admin .inc-reference dd{margin:0;overflow-wrap:anywhere}#modal.inc-admin :is(.inc-empty,.inc-closed){font-size:12px;color:var(--muted);padding:14px 4px}
:is(html.theme-dark,body.hub-dark) #modal.inc-admin .inc-pane{background:#000!important;border-color:#333}:is(html.theme-dark,body.hub-dark) #modal.inc-admin .inc-pane-title{background:#000!important;color:#fff!important}:is(html.theme-dark,body.hub-dark) #modal.inc-admin .inc-entry{background:#000!important;border-bottom:1px solid #333}:is(html.theme-dark,body.hub-dark) #modal.inc-admin .inc-review{background:#000!important;color:#e5bf63!important;border:1px solid #53401d}
@media(max-width:780px){#modal.inc-admin{width:calc(100vw - 16px);max-height:94dvh}#modal.inc-admin #modal-body{height:calc(94dvh - 66px);padding:12px!important;overflow:auto}#modal.inc-admin .inc-columns{display:flex;flex-direction:column;flex:none;min-height:auto}#modal.inc-admin .inc-pane{height:auto;min-height:0;flex:none}#modal.inc-admin .inc-summary h3{font-size:16px}#modal.inc-admin .inc-update-row{grid-template-columns:1fr}#modal.inc-admin .inc-send{flex-wrap:wrap}}
@media(prefers-reduced-motion:no-preference){#modal.inc-admin[open] .inc-columns{animation:inc-admin-in .2s ease-out}@keyframes inc-admin-in{from{opacity:0;transform:translateY(7px)}to{opacity:1;transform:translateY(0)}}}
`;document.head.append(incAdminStyle);



// Analítica unificada: mismo conjunto de gráficos para todos los orígenes.
const analyticsLoadBefore=hubLoad;
let analyticsOriginSession='';
hubLoad=async function(quiet=false){
 if(view!=='hubAnalytics')return analyticsLoadBefore(quiet);
 if(analyticsOriginSession!==token){analyticsOriginSession=token;hubFilters={...hubFilters,origin:'',page:0};}
 const busyKey=hubEpoch+':'+view;if(quiet&&hubBusy.has(busyKey))return;
 hubBusy.set(busyKey,(hubBusy.get(busyKey)||0)+1);
 const epoch=hubEpoch,request=++hubRequest,session=token;
 try{
  const status=$('#hub-status');
  const panel=$('#hub-content');
  const foreground=!quiet||!panel?.querySelector('.hub-card');
  if(foreground&&status){
   status.setAttribute('aria-busy','true');
   status.textContent='Consultando analítica…';
  }
  const filters={...hubFilters,from:hubFilters.from||state.today.slice(0,8)+'01',to:hubFilters.to||state.today,origin:hubFilters.origin||''};
  hubFilters=filters;
  if(panel&&!panel.childElementCount)panel.innerHTML=hubFiltersHTML('incidents');
  const x=await api('hubMonitor',filters);
  if(epoch!==hubEpoch||request!==hubRequest||session!==token||view!=='hubAnalytics')return;
  hubData=x;
  const scope=filters.origin||'Todos los orígenes';
  $('#hub-content').innerHTML=hubFiltersHTML('incidents')+'<p class="tiny muted" role="status">'+esc(scope)+' · '+esc(String(x.total))+' incidencias en el periodo seleccionado.</p>'+(!x.total?'<div class="notice">No hay incidencias con estos filtros. Selecciona «Todos» en Origen o amplía las fechas.</div>':'')+hubMonitoringCharts(x)+hubCard('Incidencias · '+x.total,hubIncidentTable(x.rows))+hubPager(x)+hubExportButtons();
  const origin=$('#hub-filter [name=origin]');if(origin){origin.disabled=false;origin.value=filters.origin;}
  $('#hub-status').textContent='Actualizado '+hour(new Date().toISOString());
 }catch(error){if(epoch===hubEpoch&&request===hubRequest&&$('#hub-status'))$('#hub-status').textContent=error.message;}
 finally{
  if(epoch===hubEpoch&&request===hubRequest)$('#hub-status')?.removeAttribute('aria-busy');
  const count=(hubBusy.get(busyKey)||1)-1;
  if(count)hubBusy.set(busyKey,count);else hubBusy.delete(busyKey);
 }
};



const incPremiumPaths={
 person:'<circle cx="12" cy="7" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/>',
 mail:'<rect x="3" y="5" width="18" height="14" rx="3"/><path d="m3 7 9 6 9-6"/>',
 clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
 users:'<circle cx="9" cy="8" r="3"/><path d="M2 21v-3a7 7 0 0 1 14 0v3M16 5a3 3 0 0 1 0 6M19 14a5 5 0 0 1 3 4v3"/>',
 pin:'<path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/>',
 comment:'<path d="M21 11a8 8 0 0 1-8 8H7l-4 3V11a9 9 0 0 1 18 0Z"/><path d="M7 9h10M7 13h6"/>',
 check:'<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',
 send:'<path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/>',
 paperclip:'<path d="m21 11-9 9a6 6 0 0 1-8-8L15 2a4 4 0 0 1 6 6L10 19a2 2 0 0 1-3-3L17 6"/>',
 alert:'<path d="m12 3 10 18H2Z"/><path d="M12 9v5M12 17h.01"/>',
 file:'<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><path d="M14 2v6h6M8 13h8M8 17h6"/>',
 image:'<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8" cy="8" r="1"/><path d="m3 17 6-6 4 4 3-3 5 5"/>'
};
function incPremiumIcon(name,tone='blue'){return '<span class="inc-premium-icon '+tone+'"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(incPremiumPaths[name]||incPremiumPaths.file)+'</svg></span>';}
function incPremiumDecorate(){
 const modal=document.querySelector('#modal.inc-admin');if(!modal)return;
 const header=modal.querySelector('#modal-title');if(header&&!header.querySelector('svg'))header.insertAdjacentHTML('afterbegin',incPremiumIcon('file','service'));
 const iconFor=text=>/CORREO|EMAIL/.test(text)?['mail','violet']:/FLEBOTOM|PACIENT|PERSONAS|RECEPCION/.test(text)?['users','teal']:/HORA|TIEMPO|FECHA/.test(text)?['clock','amber']:/COMENTARIO|ACCION|SEGUIMIENTO/.test(text)?['comment','blue']:/TICKET|FOLIO/.test(text)?['file','violet']:['file','blue'];
 for(const label of modal.querySelectorAll('.inc-data th'))if(!label.querySelector('.inc-premium-icon')){const [name,tone]=iconFor(incAdminKey(label.textContent));label.insertAdjacentHTML('afterbegin',incPremiumIcon(name,tone));}
 const targets=[['.inc-summary h3','pin','teal'],['.inc-motive small','alert','amber'],['.inc-update h3','comment','violet'],['.inc-send button','send','service'],['.inc-reference summary','file','blue']];
 for(const [selector,name,tone] of targets){const node=modal.querySelector(selector);if(node&&!node.querySelector('.inc-premium-icon'))node.insertAdjacentHTML('afterbegin',incPremiumIcon(name,tone));}
 for(const entry of modal.querySelectorAll('.inc-entry-meta strong'))if(!entry.querySelector('.inc-premium-icon'))entry.insertAdjacentHTML('afterbegin',incPremiumIcon('person','violet'));
 for(const label of modal.querySelectorAll('.inc-update label')){if(label.querySelector('.inc-premium-icon'))continue;const name=label.querySelector('textarea')?'comment':label.querySelector('select')?'check':'paperclip';label.insertAdjacentHTML('afterbegin',incPremiumIcon(name,name==='paperclip'?'amber':'teal'));}
}
const incPremiumOpenBefore=openIncident;
openIncident=async function(...args){const result=await incPremiumOpenBefore(...args);incPremiumDecorate();return result;};
const incPremiumStyle=document.createElement('style');incPremiumStyle.textContent=`
#modal.inc-admin .inc-premium-icon{display:inline-flex;align-items:center;justify-content:center;width:25px;height:25px;border-radius:7px;vertical-align:middle;margin-right:7px;flex:none;background:#e9f0fc;color:#3670bf}
#modal.inc-admin .inc-premium-icon.teal{background:#e0f4ee;color:#168c75}#modal.inc-admin .inc-premium-icon.violet{background:#eee7fa;color:#8655bb}#modal.inc-admin .inc-premium-icon.amber{background:#fff0d8;color:#b87618}
#modal.inc-admin .inc-premium-icon.service{background:#ffffff24;color:#fff}#modal.inc-admin #modal-title{display:flex;align-items:center;gap:2px}#modal.inc-admin .inc-data th .inc-premium-icon{width:22px;height:22px;margin-right:6px}#modal.inc-admin .inc-data th .inc-premium-icon svg{width:14px;height:14px}
#modal.inc-admin .inc-summary h3 .inc-premium-icon{width:25px;height:25px}#modal.inc-admin .inc-entry-meta strong .inc-premium-icon{width:21px;height:21px}#modal.inc-admin .inc-update label>.inc-premium-icon{width:20px;height:20px;margin-bottom:5px}#modal.inc-admin .inc-send button .inc-premium-icon{width:20px;height:20px;margin-right:5px}#modal.inc-admin .inc-reference summary .inc-premium-icon{width:20px;height:20px}
:is(html.theme-dark,body.hub-dark) #modal.inc-admin .inc-premium-icon{background:#0c1422;color:#85b8ff}:is(html.theme-dark,body.hub-dark) #modal.inc-admin .inc-premium-icon.teal{background:#071b16;color:#6bd7ba}:is(html.theme-dark,body.hub-dark) #modal.inc-admin .inc-premium-icon.violet{background:#180d26;color:#c29bee}:is(html.theme-dark,body.hub-dark) #modal.inc-admin .inc-premium-icon.amber{background:#211608;color:#efc177}:is(html.theme-dark,body.hub-dark) #modal.inc-admin .inc-premium-icon.service{background:#ffffff24;color:#fff}
`;document.head.append(incPremiumStyle);



function axAvailableNote(text){return '<p class="notice">'+esc(text)+'</p>';}
const axSlaAvailableBefore=axSlaUI;
axSlaUI=function(){const r=axLocalReports.sla||axReport,c=r.current;if(c.sla.eligible>0)return axSlaAvailableBefore();return axPanel('SLA de incidencias · sin plazos configurados',axRangeForm('sla','',true)+axAvailableNote('El SLA mide el tiempo permitido para atender o cerrar una incidencia. No hay casos con un plazo autorizado en este corte; por eso no se calcula cumplimiento ni se dibuja una gráfica en cero.')+'<div class="ax-grid">'+axKpi('Reportes del periodo',axFormat(c.total,0),'Registros disponibles')+axKpi('Sin SLA asignado',axFormat(c.total-c.sla.eligible,0),'Requieren un plazo autorizado para medir SLA')+'</div><p class="ax-muted">El cumplimiento de visitas se muestra en Producción y se calcula sobre los sitios asignados; es un indicador distinto.</p>');};
axSummaryUI=function(){const r=axReport,c=r.current,p=r.previous,hasVerdicts=c.pendingVerdict<c.total;return '<div class="ax-hero"><h2>Resumen ejecutivo · '+esc(r.filters.department==='ALL'?'Nacional':r.filters.department)+'</h2><p>'+esc(c.range.from)+' a '+esc(c.range.to)+' · comparación: '+esc(p.range.from)+' a '+esc(p.range.to)+'</p><small>Universo registrado · Informe '+esc(r.reportId)+'</small></div><div class="ax-grid">'+axKpi('Reportes registrados',axFormat(c.total,0),axFormat(c.weeklyRate)+' por 7 días calendario',axSigned(r.change.total.percent,'% promedio semanal'))+axKpi('Cierres con fecha trazable',axFormat(c.states.closed,0),'Cerrados al corte consultado')+axKpi('Pendientes / en seguimiento',axFormat(c.states.pending+c.states.following,0),'Estados reconstruidos con el historial')+axKpi('Sucursales con reportes',axFormat(r.network.withCases,0),'De '+r.network.catalog+' sucursales del catálogo')+(c.resolutionSample?axKpi('Tiempo mediano de resolución',axFormat(c.medianResolutionHours)+' h','Muestra: '+c.resolutionSample+' cierres trazables'):'')+(hasVerdicts?axKpi('Quejas confirmadas válidas',axFormat(c.valid,0),'Sólo con dictamen explícito'):'')+'</div>'+(c.states.unknown?axAvailableNote(c.states.unknown+' cierres no tienen fecha verificable y se mantienen separados de la resolución trazable.'):'')+axPanel('Reportes por semana',axStackSVG(r.weeks),'Las categorías de validez requieren dictamen. «Sin dictamen» no significa que el reporte sea una queja válida.')+'<div class="ax-panels">'+axPanel('Distribución por servicio',axBars(r.services))+axPanel('Distribución por departamento',axBars(r.departments))+'</div>'+axPanel('Disponibilidad de indicadores','<ul><li>Reportes, servicios, sucursales, fechas y estados: disponibles en este corte.</li><li>Dictamen de validez: '+(hasVerdicts?'hay registros con revisión.':'pendiente de clasificación; no se muestran tasas de validez.')+'</li><li>SLA de incidencias: '+(c.sla.eligible?c.sla.eligible+' casos calculables.':'sin plazos autorizados; no se calcula una tasa.')+'</li><li>Visitas y horas laborales: se muestran en Producción según las asignaciones y marcaciones existentes.</li></ul>');};
axCausesUI=function(){const r=axLocalReports.typifications||axReport,typed=(r.typifications||[]).filter(t=>t.name!=='Sin tipificar'&&t.count>0);return axPanel('Motivos reportados',axBars((r.reportedMotives||[]).slice(0,20)),'Texto del motivo registrado, sin convertirlo automáticamente en una queja válida.')+(typed.length?axPanel('Tipificaciones revisadas',axBars(typed),'Clasificación explícita disponible en este corte.'):axAvailableNote('No hay tipificaciones homologadas en este corte. Se muestran los motivos originales disponibles.'))+axPanel('Evolución semanal de reportes',axTable(['Semana','Reportes','Variación en casos'],r.weeklyChanges.map(w=>'<tr><td>'+esc(w.week)+(w.partial?' · parcial':'')+'</td><td>'+w.total+'</td><td>'+esc(axSigned(w.totalDelta?.absolute))+'</td></tr>')));};
axProductionUI=function(){const p=axReport.production,rooms=p.rooms.filter(r=>r.forms||r.visits||r.assignedSites||r.arrived||r.served),staff=p.staff.filter(r=>r.forms||r.visits||r.routes||r.workHours||r.incompleteDays),supervisors=p.supervisors.filter(r=>r.forms||r.visits||r.routes||r.workHours),assigned=p.staff.reduce((n,r)=>n+(r.assignedSites||0),0),visited=p.staff.reduce((n,r)=>n+(r.visitedSites||0),0),hasHours=staff.some(r=>r.closedDays>0);return axPanel('Cumplimiento de visitas',assigned?'<div class="ax-grid">'+axKpi('Sitios asignados',assigned,'Asignaciones del periodo')+axKpi('Sitios visitados',visited,'Con registro de visita')+axKpi('Cumplimiento de visitas',axFormat(visited/assigned*100)+'%','Visitados ÷ asignados × 100')+'</div>':axAvailableNote('No hay sitios asignados en este corte para calcular cumplimiento de visitas. Los formularios reportados se muestran por separado.'))+axPanel('Actividad por sucursal',axTable(['Sucursal','Servicio / departamento','Formularios','Reportes'],rooms.map(r=>'<tr><td>'+esc(r.name)+'</td><td>'+esc(r.service)+' · '+esc(r.department)+'</td><td>'+r.forms+'</td><td>'+r.incidents+'</td></tr>')),'Sólo sucursales con actividad. Los reportes no equivalen a pacientes atendidos ni a visitas verificadas.')+axPanel('Actividad por personal',axTable(['Personal','Rol','Formularios','Reportes',...(hasHours?['Horas efectivas','Jornadas por revisar']:[])],staff.map(s=>'<tr><td>'+esc(s.id+' · '+s.name)+'</td><td>'+esc(s.role)+'</td><td>'+s.forms+'</td><td>'+s.reportedIncidents+'</td>'+(hasHours?'<td>'+(s.closedDays?axFormat(s.workHours)+' h':'Sin jornada cerrada')+'</td><td>'+s.incompleteDays+'</td>':'')+'</tr>')))+axPanel('Actividad por supervisor · equipo actual',axTable(['Supervisor','Personas con actividad','Formularios','Reportes'],supervisors.map(s=>'<tr><td>'+esc(s.id+' · '+s.name)+'</td><td>'+s.people+'</td><td>'+s.forms+'</td><td>'+s.reportedIncidents+'</td></tr>')),'La supervisión corresponde a la relación actual del personal.')+(p.heatmap.some(r=>r.complete>0)?axHeatUI(p.heatmap):'');};
axModulesUI=function(){const m=axReport.modules,p=axReport.production,rows=[],hours=p.staff.reduce((n,s)=>n+(s.workHours||0),0),routes=p.staff.reduce((n,s)=>n+(s.routes||0),0),visits=p.staff.reduce((n,s)=>n+(s.visits||0),0),forms=p.staff.reduce((n,s)=>n+(s.forms||0),0);if(forms)rows.push(['Formularios',forms+' reportes','Actividad registrada del personal.']);if(routes||visits)rows.push(['Rutas y visitas',routes+' rutas · '+visits+' visitas','Asignaciones y visitas registradas.']);if(hours||p.incompleteWorkdays)rows.push(['Jornadas',axFormat(hours)+' h efectivas · '+p.incompleteWorkdays+' por revisar','Horas laborales; no horas clínicas.']);if(m.permits.total)rows.push(['Permisos',m.permits.total+' solicitudes','Estados vigentes del periodo.']);if(m.tracking.sessions)rows.push(['Tracking',m.tracking.sessions+' sesiones iniciadas','Una sesión no prueba por sí sola una visita.']);if(m.users.accounts)rows.push(['Usuarios',m.users.accounts+' cuentas · '+m.users.active+' activas','Catálogo actual.']);return axPanel('Módulos con registros disponibles',axTable(['Módulo','Información','Lectura'],rows.map(r=>'<tr>'+r.map(v=>'<td>'+esc(v)+'</td>').join('')+'</tr>')))+((m.laboratorySnapshots||[]).length?axPanel('Laboratorio · observaciones completas',axTable(['Sucursal','Fila externa','En sala','Flebotomistas','Recepciones','Espera (min)'],m.laboratorySnapshots.map(s=>'<tr><td>'+esc(s.branch)+'</td><td>'+s.outside+'</td><td>'+s.inside+'</td><td>'+s.phlebotomists+'</td><td>'+s.receptions+'</td><td>'+s.waitingMinutes+'</td></tr>'))):axAvailableNote('No hay observaciones completas para medir colas, capacidad o saturación en este corte. No se presentan como cero pacientes.'));};



// Alcance del menú de Gerencia. Admin y Monitoreo conservan sus menús.
const managerMenuViews=['hubHome','hubAnalytics','hubPeople','horasJornada','ejecutivo','operaciones'];
managementViews.clear();for(const key of managerMenuViews)managementViews.add(key);
cleanManagementNavigation();
const managerServiceIcons={Farmacia:'<path d="m9 15 6-6M7 17a5 5 0 0 1-7-7l10-10a5 5 0 0 1 7 7L7 17Z" transform="translate(3 3) scale(.8)"/>',Laboratorio:'<path d="M9 3h6M10 3v7L4 20a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1l-6-10V3M7 15h10"/>',Imagenes:'<rect x="3" y="3" width="18" height="14" rx="2"/><path d="M12 17v4M8 21h8"/>',ISBM:'<path d="M4 21V5h16v16M9 21v-6h6v6M9 8h6M12 5v6"/>',PROC:'<path d="m16 3 5 5M14 5l5 5M3 21l5-5M6 14l8-8 4 4-8 8ZM10 10l4 4"/>'};
function managerServiceIcon(id){return '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(managerServiceIcons[id]||'<rect x="4" y="3" width="16" height="18" rx="3"/><path d="M8 9h8M8 14h8"/>')+'</svg>';}
function managerServiceBoard(service,allRows){
 const rows=allRows.filter(r=>r.Area===service.id),total=rows.length,states={Pendiente:0,'En Seguimiento':0,Finalizado:0};for(const r of rows)if(Object.hasOwn(states,r.Estado))states[r.Estado]++;
 const pending=total?states.Pendiente/total*100:0,following=total?states['En Seguimiento']/total*100:0,closed=total?states.Finalizado/total*100:0,color=/^#[a-f0-9]{6}$/i.test(service.color)?service.color:'#3677c5';
 const gradient=total?'conic-gradient(#94a3b8 0% '+pending+'%,#f59e0b '+pending+'% '+(pending+following)+'%,#10b981 '+(pending+following)+'% 100%)':'conic-gradient(#e2e8f0 0% 100%)';
 return '<section class="manager-service-board" style="--manager-service:'+color+'"><div class="manager-service-main"><header class="manager-service-head"><span>'+managerServiceIcon(service.id)+esc(service.nombre)+' <small>(Hoy)</small></span><b>'+total+'</b></header><div class="manager-service-scroll" tabindex="0" aria-label="Incidencias de '+esc(service.nombre)+' de hoy"><table><thead><tr><th>Ticket</th><th>Sucursal</th><th>Visitador / supervisor</th><th>Motivo</th><th>Estado</th></tr></thead><tbody>'+(rows.map(r=>'<tr class="manager-state-'+(r.Estado==='Finalizado'?'closed':r.Estado==='En Seguimiento'?'follow':'pending')+'"><td><button class="manager-ticket" data-hub="incident" data-id="'+esc(r.ID)+'">'+esc(typeof incidentFolio==='function'?incidentFolio(r):r.ID)+'</button></td><td title="'+esc(r.Sucursal)+'">'+esc(r.Sucursal||'Sin sucursal')+'</td><td>'+esc((r.Empleado_ID?r.Empleado_ID+' · ':'')+(r.Empleado||'Sin personal indicado'))+'</td><td title="'+esc(r.Motivo)+'">'+esc(r.Motivo||'Sin motivo indicado')+'</td><td>'+badge(r.Estado)+'</td></tr>').join('')||'<tr><td colspan="5" class="manager-board-empty">Sin reportes registrados hoy para este servicio.</td></tr>')+'</tbody></table></div></div><aside class="manager-distribution"><h4>Distribución de estados</h4><div class="manager-donut" style="background:'+gradient+'" role="img" aria-label="'+esc(service.nombre)+': '+total+' reportes; '+states.Pendiente+' pendientes, '+states['En Seguimiento']+' en seguimiento y '+states.Finalizado+' finalizados"><div><strong>'+total+'</strong><small>reportes</small></div></div><div class="manager-legend"><span><i style="background:#94a3b8"></i>Pendientes '+pending.toFixed(1)+'%</span><span><i style="background:#f59e0b"></i>En seguimiento '+following.toFixed(1)+'%</span><span><i style="background:#10b981"></i>Finalizados '+closed.toFixed(1)+'%</span></div></aside></section>';
}
const managerBoardLoadBefore=hubLoad;
hubLoad=async function(quiet=false){
 if(state?.user?.accessRole!=='gerencia'||view!=='hubHome')return managerBoardLoadBefore(quiet);
 const key=hubEpoch+':'+view;if(quiet&&hubBusy.has(key))return;hubBusy.set(key,(hubBusy.get(key)||0)+1);
 const epoch=hubEpoch,request=++hubRequest,session=token,today=state.today;
 try{
  if(!quiet)$('#hub-status').textContent='';
  const first=await api('hubMonitor',{from:today,to:today,origin:'',page:0}),rows=[...(first.rows||[])],pages=Math.ceil(first.total/first.size);
  if(pages>100)throw Error('El volumen de reportes de hoy supera el límite de esta vista. Consulta Analítica por servicio.');
  for(let page=1;page<pages;page++){if(epoch!==hubEpoch||request!==hubRequest||session!==token||view!=='hubHome')return;const next=await api('hubMonitor',{from:today,to:today,origin:'',page});rows.push(...next.rows);}
  if(epoch!==hubEpoch||request!==hubRequest||session!==token||view!=='hubHome')return;
  hubData=first;
  const services=[...serviceRegistryList()],fallback={Farmacia:['Farmacia','#159879'],Laboratorio:['Laboratorio','#8b52d4'],Imagenes:['Imágenes','#d78621'],ISBM:['ISBM','#1766d2'],PROC:['Procedimientos','#d2497a']};for(const id of Object.keys(first.groups||{}))if(!services.some(s=>s.id===id))services.push({id,nombre:fallback[id]?.[0]||pretty(id),color:fallback[id]?.[1]||'#3677c5'});
  $('#hub-content').innerHTML='<section class="manager-monitor-intro"><h2>Monitor general · hoy</h2><p>Estado de los reportes de todos los servicios · '+esc(today)+' · '+first.total+' incidencias</p></section>'+services.map(s=>managerServiceBoard(s,rows)).join('');
  $('#hub-status').textContent='Actualizado '+hour(new Date().toISOString());
 }catch(error){if(epoch===hubEpoch&&request===hubRequest&&$('#hub-status'))$('#hub-status').textContent=error.message;}
 finally{const count=(hubBusy.get(key)||1)-1;if(count)hubBusy.set(key,count);else hubBusy.delete(key);}
};
const managerBoardStyle=document.createElement('style');managerBoardStyle.textContent=`
.manager-monitor-intro{border:1px solid var(--line,#dce5f0);border-radius:15px;background:var(--card,#fff);padding:18px 22px;margin:14px 0 22px}.manager-monitor-intro h2{font-size:17px;margin:0 0 6px}.manager-monitor-intro p{font-size:12px;color:var(--muted);margin:0}
.manager-service-board{display:grid;grid-template-columns:minmax(0,1fr) 265px;border:1px solid var(--line,#ccd9eb);border-radius:15px;margin:20px 0;overflow:hidden;background:var(--card,#fff);box-shadow:0 4px 16px #18345808}.manager-service-main{min-width:0}.manager-service-head{background:var(--manager-service)!important;color:#fff!important;padding:14px 18px;display:flex;justify-content:space-between;align-items:center;gap:12px}.manager-service-head>span{display:flex;gap:8px;align-items:center;font-size:14px;font-weight:700}.manager-service-head small{font-size:12px;color:#fff!important}.manager-service-head b{background:#ffffff30;border:1px solid #ffffff55;padding:3px 8px;border-radius:7px;font-size:12px}
.manager-service-scroll{height:252px;overflow:auto;overscroll-behavior:contain;scrollbar-gutter:stable;padding:10px 12px}.manager-service-scroll table{width:100%;border-collapse:separate;border-spacing:0 7px;table-layout:fixed;font-size:11px}.manager-service-scroll thead th{position:sticky;top:0;background:var(--soft,#f4f7fb)!important;color:var(--muted,#526178)!important;padding:10px 9px;font-size:10px;text-transform:uppercase;letter-spacing:.5px;z-index:1}.manager-service-scroll th:nth-child(1){width:12%}.manager-service-scroll th:nth-child(2){width:24%}.manager-service-scroll th:nth-child(3){width:26%}.manager-service-scroll th:nth-child(4){width:25%}.manager-service-scroll th:nth-child(5){width:13%}.manager-service-scroll td{padding:12px 9px;border-top:1px solid var(--line,#edf0f5);border-bottom:1px solid var(--line,#edf0f5);overflow-wrap:anywhere;vertical-align:middle}.manager-service-scroll tr td:first-child{border-left:3px solid #94a3b8;border-radius:12px 0 0 12px}.manager-service-scroll .manager-state-closed td:first-child{border-left-color:#10b981}.manager-service-scroll .manager-state-follow td:first-child{border-left-color:#f59e0b}.manager-service-scroll td:last-child{border-radius:0 12px 12px 0}.manager-service-scroll .badge{font-size:9px;padding:5px 7px;white-space:normal}.manager-service-scroll .manager-ticket{background:none!important;border:0!important;padding:0;color:var(--manager-service)!important;font-weight:700;font-size:11px;text-align:left}.manager-service-scroll .manager-board-empty{text-align:center;color:var(--muted);padding:45px 12px}
.manager-service-board>.manager-distribution{position:static!important;inset:auto!important;transform:none!important;width:auto!important;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:22px 16px!important;background:var(--card,#fff)!important;color:var(--ink,#22354e)!important;border-left:1px solid var(--line,#dce5f0);z-index:auto;overflow:visible}.manager-distribution h4{font-size:10px;text-transform:uppercase;letter-spacing:1.1px;color:var(--muted);margin:0 0 15px}.manager-donut{width:146px;height:146px;border-radius:50%;display:grid;place-items:center}.manager-donut>div{width:104px;height:104px;border-radius:50%;background:var(--card,#fff);display:flex;flex-direction:column;justify-content:center;align-items:center}.manager-donut strong{font-size:25px}.manager-donut small{font-size:10px;color:var(--muted)}.manager-legend{display:flex;flex-wrap:wrap;gap:7px 10px;justify-content:center;margin-top:15px;font-size:9px}.manager-legend span{display:flex;align-items:center;gap:4px}.manager-legend i{width:9px;height:9px;border-radius:50%;display:inline-block}
:is(html.theme-dark,body.hub-dark) .manager-service-board,:is(html.theme-dark,body.hub-dark) .manager-monitor-intro,:is(html.theme-dark,body.hub-dark) .manager-service-board>.manager-distribution,:is(html.theme-dark,body.hub-dark) .manager-donut>div{background:#000!important;color:#f4f4f4!important;border-color:#343434}:is(html.theme-dark,body.hub-dark) .manager-service-scroll thead th{background:#000!important;color:#ddd!important}
@media(max-width:1000px){.manager-service-board{grid-template-columns:minmax(0,1fr) 210px}.manager-service-scroll table{min-width:700px}.manager-donut{width:128px;height:128px}.manager-donut>div{width:92px;height:92px}}@media(max-width:680px){.manager-service-board{grid-template-columns:1fr}.manager-service-board>.manager-distribution{border-left:0;border-top:1px solid var(--line);padding:16px!important}.manager-service-scroll{height:280px}.manager-service-head>span{font-size:13px}}
`;document.head.append(managerBoardStyle);



const peopleTodayBefore=hubPaintPeople;
function peopleTodayRouteSummary(list){const complete=list.filter(p=>p.progress.end&&p.progress.total>0);if(!complete.length)return '';const groups={};for(const p of complete)groups[hubLabel(p.employee)]=p.progress.percent||0;return hubCard('Cumplimiento de rutas al finalizar jornada',hubBar(groups))+'<p class="people-today-note">'+complete.filter(p=>p.progress.percent===100).length+' completaron el 100 % · '+complete.filter(p=>p.progress.percent<100).length+' finalizaron con pendientes.</p>';}
const peopleTodayStates=[
 {key:'jornada',title:'En jornada',note:'Personal con jornada iniciada',color:'#306da7',icon:'clock',test:p=>p.progress.status==='INICIO_JORNADA'},
 {key:'almuerzo',title:'Almuerzo · inicio y regreso',note:'Inicio y regreso de almuerzo',color:'#a46c16',icon:'cup',test:p=>['INICIO_ALMUERZO','FIN_ALMUERZO'].includes(p.progress.status)},
 {key:'finalizado',title:'Jornada finalizada',note:'Personal que registró su salida',color:'#16816e',icon:'check',test:p=>p.progress.status==='FIN_JORNADA'},
 {key:'menos',title:'Menos de 8 horas netas',note:'Jornadas cerradas por debajo de 8 horas',color:'#ad526a',icon:'alert',test:p=>hubWorkHours(p)!==null&&hubWorkHours(p)<8},
 {key:'sin',title:'Sin marcar hoy',note:'Sin registro de inicio; no implica ausencia',color:'#756296',icon:'person',test:p=>p.progress.status==='SIN_INICIAR'}
];
function peopleTodayIcon(type){const paths={clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',cup:'<path d="M4 8h13v7a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5ZM17 9h2a3 3 0 0 1 0 6h-2M7 3v2M12 3v2"/>',check:'<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',alert:'<path d="m12 3 10 18H2Z"/><path d="M12 9v5M12 17h.01"/>',person:'<circle cx="12" cy="7" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/>',route:'<circle cx="6" cy="5" r="2"/><circle cx="18" cy="19" r="2"/><path d="M8 5h8a4 4 0 0 1 0 8H8a3 3 0 0 0 0 6h8"/>',exit:'<path d="M10 4H4v16h6M9 12h12m-4-4 4 4-4 4"/>',search:'<circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/>'};return '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(paths[type]||paths.clock)+'</svg>';}
function peopleJourneyElapsed(mark,now){const start=Date.parse(mark.Inicio_Jornada||''),end=Date.parse(mark.Salida||'');const seconds=Number.isFinite(start)?Math.max(0,Math.floor(((Number.isFinite(end)?end:now)-start)/1000)):0;return [Math.floor(seconds/3600),Math.floor(seconds/60)%60,seconds%60].map(n=>String(n).padStart(2,'0')).join(':');}
function peopleJourneyClock(mark){return '<strong class="people-time people-journey-clock" data-people-start="'+esc(mark.Inicio_Jornada||'')+'" data-people-end="'+esc(mark.Salida||'')+'">'+peopleJourneyElapsed(mark,window.DoctorDirect?.serverNow?.()??Date.now()+(state?.clockOffset||0))+'</strong><small class="people-clock-note">'+(mark.Salida?'Finalizada':mark.Inicio_Jornada?'Tiempo transcurrido':'Sin iniciar')+'</small>';}
function paintPeopleJourneyCounters(){if(document.hidden||!['hubPeople','hubMarks'].includes(view))return;const now=window.DoctorDirect?.serverNow?.()??Date.now()+(state?.clockOffset||0);for(const node of document.querySelectorAll('[data-people-start]')){const text=peopleJourneyElapsed({Inicio_Jornada:node.dataset.peopleStart,Salida:node.dataset.peopleEnd},now);if(node.textContent!==text)node.textContent=text;}}
setInterval(paintPeopleJourneyCounters,1000);
function peopleTodayTable(list,group){
 if(!list.length)return '<div class="people-today-empty">'+peopleTodayIcon('check')+'<span>No hay personal en este estado con los filtros actuales.</span></div>';
 return '<div class="people-today-scroll" tabindex="0" aria-label="Tabla de '+esc(group.title)+'"><table class="people-today-table"><thead><tr>'+[['person','Personal'],['check','Estado / permisos'],['clock','Entrada'],['clock','Tiempo de jornada'],['cup','Almuerzo'],['exit','Salida'],['route','Ruta']].map(([i,t])=>'<th scope="col">'+peopleTodayIcon(i)+'<span>'+esc(t)+'</span></th>').join('')+'</tr></thead><tbody>'+list.map(p=>{
  const e=p.employee,g=p.progress,m=p.marks.slice().sort((a,b)=>String(b.Inicio_Jornada).localeCompare(String(a.Inicio_Jornada)))[0]||{},name=e.Nombre||hubLabel(e),initials=String(name).split(/\s+/).filter(Boolean).slice(0,2).map(s=>s[0]).join(''),permissions=p.permissions.filter(r=>r.Estado==='APROBADO'),hours=hubWorkHours(p),time=k=>m[k]?'<span class="people-time">'+esc(hour(m[k]))+'</span>':'<span class="people-no-time">Sin registro</span>';
  return '<tr><td><button class="people-person outline" data-hub="person" data-id="'+esc(e.Empleado_ID)+'" data-category="'+esc(group.key)+'"><span class="people-avatar">'+esc(initials)+'</span><span><b>'+esc(name)+'</b><small><em>'+esc(e.Empleado_ID)+'</em> '+esc(personRole(e)==='supervisor'?'Supervisor':'Personal de campo')+'</small></span></button></td><td><span class="people-status">'+peopleTodayIcon(group.icon)+esc(workStatus(g.status))+'</span>'+permissions.map(r=>'<span class="people-permission">'+esc(r.Tipo_Permiso)+'<small>'+esc(r.Hora_Inicio||'Día completo')+(r.Hora_Fin?' – '+esc(r.Hora_Fin):'')+' · Aprobado</small></span>').join('')+'</td><td>'+time('Inicio_Jornada')+'</td><td>'+peopleJourneyClock(m)+'</td><td><div class="people-meal"><span><small>Inicio</small>'+time('Inicio_Almuerzo')+'</span><span><small>Regreso</small>'+time('Fin_Almuerzo')+'</span></div></td><td>'+time('Salida')+(hours!==null?'<small class="people-hours">'+esc(Math.floor(Math.round(hours*60)/60)+' h '+(Math.round(hours*60)%60)+' min')+' netas</small>':'')+'</td><td>'+(g.total?'<strong class="people-route-count">'+g.done+' / '+g.total+'</strong><progress max="100" value="'+Math.max(0,Math.min(100,Number(g.percent)||0))+'" aria-label="Cumplimiento de ruta"></progress><small>'+esc(g.percent==null?'Sin porcentaje':g.percent+'% completado')+'</small>':'<span class="people-no-time">Sin ruta asignada</span>')+'</td></tr>';
 }).join('')+'</tbody></table></div>';
}
hubPaintPeople=function(){
 if(!['hubPeople','hubMarks'].includes(view))return peopleTodayBefore();
 const q=$('#hub-person-search')?.value||'',sel=$('#hub-person-select')?.value||hubSelected||'',norm=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase(),query=norm(q.trim());
 let list=hubPeople;if(sel){const selected=hubPeople.find(p=>String(p.employee.Empleado_ID)===sel);list=list.filter(p=>String(p.employee.Empleado_ID)===sel||selected&&personRole(selected.employee)==='supervisor'&&String(p.employee.Supervisor_ID)===sel);}else if(query)list=list.filter(p=>norm(hubLabel(p.employee)).includes(query));
 const options=hubPeople.filter(p=>!query||String(p.employee.Empleado_ID)===sel||norm(hubLabel(p.employee)).includes(query)),groups=peopleTodayStates.map(g=>({...g,people:list.filter(g.test)}));
 const currentOpen=new Set([...document.querySelectorAll('#hub-content .people-today-card[open]')].map(n=>n.dataset.group)),initialized=!!document.querySelector('#hub-content .people-today-root');
 $('#hub-content').innerHTML='<div class="people-today-root"><section class="people-today-filters"><div class="people-filter-title">'+peopleTodayIcon('search')+'<div><h2>Encuentra a tu equipo</h2><p>'+list.length+' personas en esta vista · los estados corresponden a hoy. El tiempo de jornada incluye almuerzo.</p></div></div><div class="people-filter-fields"><label>Buscar personal<input type="search" id="hub-person-search" value="'+esc(q)+'" placeholder="ID o nombre"></label><label>Persona o equipo de supervisor<select id="hub-person-select">'+hubOption('','Todo el personal',sel)+options.map(p=>hubOption(p.employee.Empleado_ID,hubLabel(p.employee),sel)).join('')+'</select></label></div></section><div class="people-today-grid">'+groups.map(g=>'<details class="people-today-card" data-group="'+g.key+'" style="--people-tone:'+g.color+'" '+((initialized?currentOpen.has(g.key):g.people.length>0)?'open':'')+'><summary><span class="people-card-icon">'+peopleTodayIcon(g.icon)+'</span><span class="people-card-label"><strong>'+g.title+'</strong><small>'+g.note+'</small></span><b class="people-card-count">'+g.people.length+'</b><span class="people-card-chevron">⌄</span></summary>'+peopleTodayTable(g.people,g)+'</details>').join('')+'</div>'+peopleTodayRouteSummary(list)+'<p class="people-today-note">'+peopleTodayIcon('alert')+' Una persona puede figurar en «Jornada finalizada» y «Menos de 8 horas netas». Sin marcación no significa ausencia. Las personas sin ruta no se consideran incumplidas.</p></div>';
};
const peopleTodayStyle=document.createElement('style');peopleTodayStyle.textContent=`
#hub-content:has(>.people-today-root){display:block!important}.people-today-root{width:100%;min-width:0}.people-today-filters{padding:20px 22px;border:1px solid var(--line,#dce5f0);background:var(--card,#fff);border-radius:16px;margin:18px 0 22px}.people-filter-title{display:flex;gap:12px;align-items:center;margin-bottom:16px}.people-filter-title>svg{width:38px;height:38px;padding:9px;border-radius:11px;background:#e9f1fb;color:#306da7}.people-filter-title h2{font-size:16px;margin:0 0 4px;background:none!important;padding:0!important;color:var(--ink)!important}.people-filter-title p{font-size:12px;color:var(--muted);margin:0}.people-filter-fields{display:grid;grid-template-columns:1fr 1fr;gap:18px}.people-filter-fields label{font-size:12px}.people-filter-fields input,.people-filter-fields select{font-size:13px}
.people-today-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));align-items:start;gap:20px}.people-today-card{border:1px solid var(--line,#dce5f0);border-radius:16px;background:var(--card,#fff);overflow:hidden;box-shadow:0 5px 18px #21365307;min-width:0;margin:0!important;padding:0!important}.people-today-card>summary{list-style:none;display:flex;align-items:center;gap:11px;cursor:pointer;background:var(--people-tone);color:#fff!important;padding:16px 18px}.people-today-card>summary::-webkit-details-marker{display:none}.people-card-icon{width:36px;height:36px;border:1px solid #ffffff35;background:#ffffff1c;border-radius:10px;display:grid;place-items:center;flex:none}.people-card-icon svg{width:20px;height:20px}.people-card-label{display:flex;flex-direction:column;gap:4px;min-width:0}.people-card-label strong{font-size:14px;color:#fff!important}.people-card-label small{font-size:10px;color:#fff!important;opacity:.88}.people-card-count{margin-left:auto;background:#fff;color:var(--people-tone);min-width:31px;min-height:29px;display:grid;place-items:center;border-radius:9px;padding:3px 7px;font-size:13px}.people-card-chevron{font-size:19px;transition:transform .18s}.people-today-card[open] .people-card-chevron{transform:rotate(180deg)}
.people-today-scroll{max-height:375px;overflow:auto;overscroll-behavior:contain;scrollbar-gutter:stable}.people-today-table{min-width:790px;width:100%;border-collapse:collapse;table-layout:fixed}.people-today-table th{position:sticky;top:0;z-index:1;background:var(--soft,#f4f7fb)!important;color:var(--muted,#53657b)!important;font-size:10px;padding:12px 10px;text-transform:none;letter-spacing:0;white-space:nowrap}.people-today-table th svg{vertical-align:middle;margin-right:5px;color:var(--people-tone);width:14px;height:14px}.people-today-table th:first-child{width:26%}.people-today-table th:nth-child(2){width:19%}.people-today-table th:nth-child(3),.people-today-table th:nth-child(5){width:11%}.people-today-table th:nth-child(4){width:18%}.people-today-table th:nth-child(6){width:15%}.people-today-table td{font-size:11px;padding:14px 10px;border-bottom:1px solid var(--line,#e7edf4);vertical-align:top;overflow-wrap:anywhere;color:var(--ink)}.people-today-table tbody tr:hover{background:color-mix(in srgb,var(--people-tone) 5%,var(--card,#fff))}.people-today-table tr:last-child td{border-bottom:0}.people-person{display:flex;align-items:center;gap:9px;padding:0!important;background:transparent!important;border:0!important;color:var(--ink)!important;text-align:left;width:100%;box-shadow:none!important}.people-person b{font-size:11px;line-height:1.45;display:block}.people-person small{display:block;margin-top:5px;font-size:9px;color:var(--muted)}.people-person em{font-style:normal;font-weight:700;color:var(--people-tone);margin-right:4px}.people-avatar{flex:none;width:30px;height:30px;border-radius:10px;background:color-mix(in srgb,var(--people-tone) 12%,var(--card,#fff));color:var(--people-tone);display:grid;place-items:center;font-size:11px;font-weight:700}.people-status{display:inline-flex;align-items:center;gap:5px;color:var(--people-tone);font-weight:600;font-size:10px;line-height:1.4}.people-status svg{width:14px;height:14px;flex:none}.people-permission{display:block;border-left:2px solid #a46c16;margin-top:9px;padding-left:7px;font-size:10px}.people-permission small{display:block;color:var(--muted);font-size:9px;margin-top:3px}.people-time{font-size:11px;font-weight:650;white-space:nowrap;font-variant-numeric:tabular-nums}.people-no-time{font-size:10px;color:var(--muted)}.people-meal{display:flex;flex-direction:column;gap:8px}.people-meal>span{display:flex;justify-content:space-between;gap:7px}.people-meal small{font-size:9px;color:var(--muted)}.people-hours{display:block;font-size:9px;color:var(--people-tone);margin-top:6px}.people-route-count{font-size:11px;display:block;margin-bottom:6px}.people-today-table progress{height:6px;width:100%;accent-color:var(--people-tone);display:block;margin-bottom:5px}.people-today-table td>small{font-size:9px;color:var(--muted)}.people-today-empty{padding:24px 18px;display:flex;align-items:center;gap:9px;color:var(--muted);font-size:12px}.people-today-empty svg{color:var(--people-tone);flex:none}.people-today-note{display:flex;gap:8px;font-size:11px;color:var(--muted);line-height:1.6;padding:12px 2px}.people-today-note svg{flex:none;margin-top:2px}
:is(html.theme-dark,body.hub-dark) .people-today-filters,:is(html.theme-dark,body.hub-dark) .people-today-card{background:#000!important;border-color:#343434}:is(html.theme-dark,body.hub-dark) .people-today-card>summary{background:#000!important;border-bottom:1px solid var(--people-tone)}:is(html.theme-dark,body.hub-dark) .people-today-table th{background:#000!important;color:#ddd!important}:is(html.theme-dark,body.hub-dark) .people-today-table tbody tr:hover{background:#111}:is(html.theme-dark,body.hub-dark) .people-filter-title>svg{background:#111;color:#90bdf1}:is(html.theme-dark,body.hub-dark) .people-status,:is(html.theme-dark,body.hub-dark) .people-person em{color:color-mix(in srgb,var(--people-tone) 55%,white)}
@media(max-width:900px){.people-today-grid{grid-template-columns:1fr}.people-filter-fields{grid-template-columns:1fr}.people-today-card>summary{padding:14px}.people-today-scroll{max-height:360px}}
@media(prefers-reduced-motion:reduce){.people-card-chevron{transition:none}}
`;document.head.append(peopleTodayStyle);
peopleTodayStyle.textContent+='.people-today-table{min-width:980px}.people-today-table th:first-child{width:23%}.people-today-table th:nth-child(2){width:17%}.people-today-table th:nth-child(3){width:10%}.people-today-table th:nth-child(4){width:12%}.people-today-table th:nth-child(5){width:16%}.people-today-table th:nth-child(6){width:10%}.people-today-table th:nth-child(7){width:12%}.people-journey-clock{display:block;font-size:14px;color:var(--people-tone);font-variant-numeric:tabular-nums}.people-clock-note{display:block;font-size:9px;color:var(--muted);margin-top:5px}';

if(view==='hubPeople'&&Array.isArray(hubPeople))hubPaintPeople();





function trackingLockRemaining(track,now=Date.now()){if(state?.jornada?.salida_anticipada_aprobada===true)return 0;const start=Date.parse(state?.jornada?.Inicio_Jornada||track?.Inicio||track?.inicio||'');const hours=state?.horasRequeridas===4?4:8;return track&&Number.isFinite(start)?Math.max(0,start+hours*3600000-(now+(state?.clockOffset||0))):0;}
function decorateTrackingLock(){
 if(!state?.track)return;
 const remaining=trackingLockRemaining(state.track),button=document.querySelector('[data-cmd="stopTrack"]');if(!button)return;
 if(remaining>0){button.disabled=true;button.dataset.eightHourLock='1';button.title='Sólo Admin puede autorizar un cierre anticipado.';}else if(button.dataset.eightHourLock){button.disabled=false;delete button.dataset.eightHourLock;button.title='Finalizar tracking';}
 let note=document.getElementById('tracking-eight-hours');if(!note){note=document.createElement('p');note.id='tracking-eight-hours';note.className='notice';note.setAttribute('role','status');button.closest('.tracking-actions,.row')?.after(note);}
 const minutes=Math.ceil(remaining/60000);const message=remaining>0?'Tracking protegido · podrás finalizarlo en '+Math.floor(minutes/60)+' h '+(minutes%60)+' min. Para permisos o emergencias, solicita el cierre a Admin.':'Ya cumpliste la duración programada de la jornada. Puedes finalizar el tracking.';if(note.textContent!==message)note.textContent=message;
}
const trackingNativeStopBefore=nativeStop;
nativeStop=async function(...args){if(trackingLockRemaining(state?.track)>0)throw Error('El tracking está protegido hasta cumplir la duración programada. Solicita a Admin un cierre anticipado por permiso o emergencia.');return trackingNativeStopBefore(...args);};
document.addEventListener('click',event=>{if(event.target.closest('[data-cmd="stopTrack"]')&&trackingLockRemaining(state?.track)>0){event.preventDefault();event.stopImmediatePropagation();toast('Solicita a Admin el cierre anticipado del tracking.',true);}},true);
let trackingLockScheduled=false;new MutationObserver(()=>{if(trackingLockScheduled)return;trackingLockScheduled=true;requestAnimationFrame(()=>{trackingLockScheduled=false;decorateTrackingLock();installTrackingAdminAction();});}).observe(document.body,{childList:true,subtree:true});
setInterval(()=>{if(state?.track&&!document.hidden)decorateTrackingLock();},60000);
function installTrackingAdminAction(){
 if(window.DoctorWeb30?.ready)return;
 if((state?.user?.accessRole||state?.user?.role)!=='admin'||view!=='hubTrack'||document.getElementById('tracking-admin-open'))return;
 const content=document.getElementById('hub-content');if(!content)return;
 const row=document.createElement('div');row.className='row';row.style.margin='12px 0';row.innerHTML='<button type="button" id="tracking-admin-open" class="outline">'+peopleTodayIcon('check')+' Cierre anticipado por emergencia</button>';content.prepend(row);
}
document.addEventListener('click',async event=>{if(!event.target.closest('#tracking-admin-open'))return;event.preventDefault();if((state?.user?.accessRole||state?.user?.role)!=='admin')return;
 try{const sessions=await managementRequest('trackingAdmin',{accion:'panel'});showModal('Cierre anticipado por emergencia','<p>Uso exclusivo de Admin para permisos, emergencias o salidas anticipadas. La autorización queda registrada.</p>'+(sessions.length?'<form id="tracking-admin-close"><label>Personal con jornada o tracking activo<select name="sesion" required><option value="">Seleccionar personal…</option>'+sessions.map(s=>'<option value="'+esc(s.id)+'">'+esc(s.personal_id+' · '+s.nombre+' · inicio '+fmt(s.inicio))+'</option>').join('')+'</select></label><label>Operación<select name="alcance"><option value="ambos">Finalizar jornada y tracking</option><option value="tracking">Finalizar solo tracking</option><option value="jornada">Finalizar solo jornada</option></select></label><label>Motivo / referencia del permiso<textarea name="motivo" required minlength="10" maxlength="1500" rows="3" placeholder="Explica el permiso o la emergencia que autoriza esta salida."></textarea></label><button type="submit" class="danger">Autorizar y finalizar</button></form>':'<p>No hay sesiones activas.</p>'));}catch(error){toast(error.message,true);}
});
document.addEventListener('submit',event=>{const form=event.target;if(form.id!=='tracking-admin-close')return;event.preventDefault();event.stopImmediatePropagation();if(!form.reportValidity())return;const button=form.querySelector('button[type=submit]');if(button.disabled)return;button.disabled=true;button.textContent='Autorizando…';const data=Object.fromEntries(new FormData(form));(async()=>{try{await managementRequest('trackingAdmin',{accion:'cerrar',...data});closeModal();toast((data.alcance==='ambos'?'Jornada y tracking':data.alcance==='jornada'?'Jornada':'Tracking')+' finalizado por Admin. Motivo y horario registrados.');await hubLoad();}catch(error){toast(error.message,true);}finally{if(button.isConnected){button.disabled=false;button.textContent='Autorizar y finalizar tracking';}}})();},true);
decorateTrackingLock();installTrackingAdminAction();




let permitShowAnalytics=false;
let permitQueueState={estado:'',query:'',page:0},permitQueueRows=new Map(),permitQueueSequence=0;
function permitManagementRole(){return state?.user?.accessRole==='gerencia'?'gerencia':state?.user?.role;}
function permitManagementView(){return ['admin','monitoreo','supervisor'].includes(permitManagementRole())&&['hubPermits','permisos','hubApprovals','adminPermissions'].includes(view);}
function permitActionButtons(row){return (row.acciones||[]).map(action=>'<button type="button" class="small permit-action-'+action.toLowerCase()+'" data-permit-action="'+action+'" data-folio="'+esc(row.folio)+'">'+(action==='PREAPROBAR'?'✓ Preaprobar':action==='APROBAR'?'✓ Aprobar':'× Rechazar')+'</button>').join('');}
async function loadPermitManagement(){
 const seq=++permitQueueSequence,session=token,box=document.getElementById('permit-management-result');if(!box)return;
 const status=document.getElementById('permit-management-status');status.textContent='Consultando permisos…';
 try{const result=await managementRequest('permissionQueue',permitQueueState);if(seq!==permitQueueSequence||session!==token||!permitManagementView()||!box.isConnected)return;
 permitQueueRows=new Map(result.rows.map(r=>[r.folio,r]));const states=result.estados||{};
 document.getElementById('permit-management-counts').innerHTML=[['','Todas',Object.values(states).reduce((a,n)=>a+n,0),'#416c9c'],['PENDIENTE','Pendientes',states.PENDIENTE||0,'#a56e18'],['PREAPROBADO','Preaprobadas',states.PREAPROBADO||0,'#8057a5'],['APROBADO','Aprobadas',states.APROBADO||0,'#14836f'],['RECHAZADOS','Rechazadas',(states.RECHAZADO||0)+(states.RECHAZADO_ADMIN||0)+(states.RECHAZADO_SUPERVISOR||0),'#b14b63']].map(([key,label,n,color])=>'<button type="button" data-permit-state="'+key+'" class="permit-state-card '+(permitQueueState.estado===key?'selected':'')+'" style="--permit-state:'+color+'"><span>'+label+'</span><strong>'+n+'</strong></button>').join('');
 box.innerHTML='<div class="table-wrap"><table><thead><tr><th>Folio</th><th>Personal</th><th>Fechas / horas</th><th>Tipo de permiso</th><th>Estado</th><th>Acciones</th></tr></thead><tbody>'+(result.rows.map(r=>'<tr><td><button class="outline small" data-permit-detail="'+esc(r.folio)+'">'+esc(r.folio)+'</button></td><td>'+esc(r.personal_id+' · '+r.nombre)+'</td><td>'+esc(r.desde)+(r.hora_inicio?' '+esc(r.hora_inicio):'')+'<br>'+esc(r.hasta)+(r.hora_fin?' '+esc(r.hora_fin):'')+'</td><td>'+esc(r.tipo_nombre||'Permiso')+'<small>'+esc(r.cantidad+' '+r.unidad)+'</small></td><td>'+badge(r.estado)+'</td><td><div class="permit-queue-actions">'+(permitActionButtons(r)||'<span class="tiny muted">Sin acciones disponibles</span>')+'</div></td></tr>').join('')||'<tr><td colspan="6">Sin solicitudes con estos filtros.</td></tr>')+'</tbody></table></div><div class="row between" style="margin-top:15px"><button class="outline" data-permit-page="'+Math.max(0,result.page-1)+'" '+(result.page===0?'disabled':'')+'>Anterior</button><small>'+result.total+' solicitudes · página '+(result.page+1)+'</small><button class="outline" data-permit-page="'+(result.page+1)+'" '+((result.page+1)*result.size>=result.total?'disabled':'')+'>Siguiente</button></div>';
 status.textContent='Actualizado '+hour(new Date().toISOString());
 }catch(error){if(seq===permitQueueSequence&&status.isConnected)status.textContent=error.message;}
}
function paintPermitManagement(){
 renderNav();const role=permitManagementRole();document.getElementById('content').innerHTML=header('Permisos','Decisiones con justificante obligatorio y registro de quién las realizó.',role==='supervisor'?'<button data-cmd="newPermission">Solicitar permiso</button>':'')+(['admin','monitoreo'].includes(role)?'<div class="row"><button type="button" class="outline" data-permit-show-analytics>Ver analítica</button><button type="button" class="outline" data-leave="balances">Consultar saldos por persona</button></div>':'')+'<section class="card"><div id="permit-management-counts" class="permit-state-grid"></div><form id="permit-management-search" class="row" style="margin:16px 0"><label style="flex:1">Buscar personal o folio<input name="query" type="search" value="'+esc(permitQueueState.query)+'" placeholder="ID, nombre o folio"></label><button>Buscar</button><button type="button" class="outline" data-permit-reload>Actualizar</button></form><p id="permit-management-status" class="tiny muted" role="status"></p><div id="permit-management-result"></div></section>';void loadPermitManagement();
}
const permitRenderBefore=render;render=function(...args){if(!permitManagementView()||(permitShowAnalytics&&['admin','monitoreo'].includes(permitManagementRole())))return permitRenderBefore(...args);viewEpoch++;hubEpoch++;clearInterval(hubTimer);stopLive();paintPermitManagement();};
const permitNavBefore=renderNav;renderNav=function(...args){const result=permitNavBefore(...args);if(permitManagementRole()==='monitoreo'&&!document.querySelector('#nav [data-view="hubPermits"]')){const nav=document.getElementById('nav');if(nav){const group=document.createElement('details');group.className='nav-fold ordered-module';group.open=true;group.innerHTML='<summary>Recursos humanos</summary><button data-cmd="nav" data-view="hubPermits" class="'+(view==='hubPermits'?'active':'')+'">'+(typeof icon==='function'?icon('file'):'')+'<span>Permisos</span></button>';nav.append(group);}}return result;};
function openPermitJustification(folio,decision){
 const role=permitManagementRole(),row=permitQueueRows.get(folio);if(role==='supervisor'&&!['PREAPROBAR','RECHAZAR'].includes(decision)){toast('El supervisor puede preaprobar o rechazar permisos de su equipo.',true);return;}
 const label=decision==='PREAPROBAR'?'Preaprobar':decision==='APROBAR'?'Aprobar':'Rechazar';showModal(label+' permiso','<form id="permit-justify-form" data-folio="'+esc(folio)+'" data-decision="'+esc(decision)+'"><p><strong>'+esc(folio)+'</strong>'+(row?' · '+esc(row.personal_id+' · '+row.nombre):'')+'</p><label>Justificante obligatorio<textarea name="motivo" required maxlength="2000" rows="4" placeholder="Explica el motivo de esta decisión."></textarea></label><p class="tiny muted">Se registrarán tu nombre, fecha, hora y justificante. No puedes resolver tu propia solicitud.</p><button type="submit">Confirmar '+label.toLowerCase()+'</button></form>');
}
document.addEventListener('click',event=>{
 if(event.target.closest('[data-permit-show-analytics]')){permitShowAnalytics=true;permitRenderBefore();return;}if(event.target.closest('[data-permit-queue-view]')){permitShowAnalytics=false;paintPermitManagement();return;}if(event.target.closest('[data-cmd=nav]'))permitShowAnalytics=false;
 const action=event.target.closest('[data-permit-action],[data-cmd="decide"]');if(action&&['admin','monitoreo','supervisor'].includes(permitManagementRole())){event.preventDefault();event.stopImmediatePropagation();openPermitJustification(action.dataset.folio||action.dataset.id,action.dataset.permitAction||action.dataset.decision);return;}
 const stateButton=event.target.closest('[data-permit-state]');if(stateButton){permitQueueState.estado=stateButton.dataset.permitState;permitQueueState.page=0;void loadPermitManagement();return;}
 const page=event.target.closest('[data-permit-page]');if(page){permitQueueState.page=Number(page.dataset.permitPage);void loadPermitManagement();return;}
 if(event.target.closest('[data-permit-reload]'))void loadPermitManagement();
 const detailButton=event.target.closest('[data-permit-detail]');if(detailButton){const r=permitQueueRows.get(detailButton.dataset.permitDetail);if(!r)return;if(permitManagementRole()!=='monitoreo'&&typeof detail==='function'){void detail('Permisos_RRHH',r.folio);return;}showModal(r.folio,'<h3>'+esc(r.nombre)+'</h3><p>'+esc(r.tipo_nombre)+' · '+esc(r.desde)+' a '+esc(r.hasta)+'</p><p>'+badge(r.estado)+'</p><p>'+permitComment47(r.observaciones)+'</p>'+(r.motivo_resolucion?'<h4>Último justificante</h4><p>'+esc(r.motivo_resolucion)+'</p>':'')+'<div class="permit-queue-actions">'+permitActionButtons(r)+'</div>');}
},true);
document.addEventListener('submit',event=>{const form=event.target;if(!['permit-justify-form','permit-management-search'].includes(form.id))return;event.preventDefault();event.stopImmediatePropagation();if(!form.reportValidity())return;if(form.id==='permit-management-search'){permitQueueState.query=form.elements.query.value.trim();permitQueueState.page=0;void loadPermitManagement();return;}const button=form.querySelector('button[type=submit]');if(button.disabled)return;const motivo=form.elements.motivo.value.trim();if(!motivo){form.elements.motivo.setCustomValidity('Escribe el justificante.');form.elements.motivo.reportValidity();form.elements.motivo.setCustomValidity('');return;}button.disabled=true;button.textContent='Guardando decisión…';(async()=>{try{await managementRequest('permissionQueue',{accion:'decidir',folio:form.dataset.folio,decision:form.dataset.decision,motivo});if(typeof readCache!=='undefined')readCache.clear();if(typeof readGeneration!=='undefined')readGeneration++;closeModal();toast('Decisión guardada con justificante.');if(permitManagementView())await loadPermitManagement();}catch(error){toast(error.message,true);}finally{if(button.isConnected){button.disabled=false;button.textContent='Confirmar decisión';}}})();},true);
const permitQueueStyle=document.createElement('style');permitQueueStyle.textContent='.permit-state-grid{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:12px}.permit-state-card{background:var(--card,#fff)!important;color:var(--permit-state)!important;border:1px solid var(--line)!important;border-top:4px solid var(--permit-state)!important;text-align:left;padding:15px!important}.permit-state-card.selected{box-shadow:0 0 0 2px var(--permit-state)}.permit-state-card span{display:block;font-size:11px}.permit-state-card strong{font-size:25px;display:block;margin-top:5px}.permit-queue-actions{display:flex;gap:6px;flex-wrap:wrap}.permit-action-preaprobar{background:#8057a5!important;color:#fff!important}.permit-action-aprobar{background:#16816e!important;color:#fff!important}.permit-action-rechazar{background:#b14b63!important;color:#fff!important}#permit-management-result td small{display:block;margin-top:5px;color:var(--muted)}@media(max-width:700px){.permit-state-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}';document.head.append(permitQueueStyle);

const permitLoadBefore=hubLoad;hubLoad=async function(...args){const result=await permitLoadBefore(...args);if(permitShowAnalytics&&view==='hubPermits'&&permitManagementRole()==='admin'){const box=document.getElementById('hub-content');if(box&&!box.querySelector('[data-permit-queue-view]'))box.insertAdjacentHTML('afterbegin','<button class=outline data-permit-queue-view>Volver a solicitudes</button>');}return result;};
let permitButtonScheduled=false;new MutationObserver(()=>{if(permitButtonScheduled)return;permitButtonScheduled=true;requestAnimationFrame(()=>{permitButtonScheduled=false;if(permitManagementRole()==='supervisor')document.querySelectorAll('[data-cmd=decide]').forEach(b=>{if(!['PREAPROBAR','RECHAZAR'].includes(b.dataset.decision))b.remove();});});}).observe(document.body,{childList:true,subtree:true});



// Volver al permiso conservando el detalle que estaba abierto.
let permitBalanceReturn=null;
document.addEventListener('click',event=>{const b=event.target.closest('[data-leave="balances"]');if(!b)return;const dialog=document.getElementById('modal'),body=document.getElementById('modal-body');permitBalanceReturn=b.closest('#modal')&&dialog?.open?{session:token,title:document.getElementById('modal-title').textContent,html:body.innerHTML,scroll:body.scrollTop}:null;},true);
const polishedBalancesBefore=leaveBalancesModal;
leaveBalancesModal=async function(...args){const result=await polishedBalancesBefore(...args);const body=document.getElementById('modal-body');if(permitBalanceReturn?.session===token&&body&&(body.querySelector('#leave-balance-filter')||document.getElementById('modal-title')?.textContent==='Saldos de permisos')&&!body.querySelector('[data-back-to-permit]'))body.insertAdjacentHTML('afterbegin','<button type="button" class="outline balance-back" data-back-to-permit>← Volver al permiso</button>');return result;};
document.addEventListener('click',event=>{if(!event.target.closest('[data-back-to-permit]'))return;event.preventDefault();event.stopImmediatePropagation();const previous=permitBalanceReturn;if(!previous||previous.session!==token)return;showModal(previous.title,previous.html);document.getElementById('modal-body').scrollTop=previous.scroll;permitBalanceReturn=null;},true);
document.getElementById('modal')?.addEventListener('close',()=>{permitBalanceReturn=null;});
function serviceChartPanel(title,body,color,svg){return '<details class="premium-service-chart" style="--chart-service:'+color+'" open><summary><span class="service-chart-icon">'+svg+'</span><strong>'+esc(title)+'</strong><span class="service-chart-chevron">⌄</span></summary><div class="service-chart-body"><div class="service-chart-inner">'+body+'</div></div></details>';}
hubMonitoringCharts=function(data){
 const services=serviceRegistryList(),rows=services.map(s=>({...s,count:data.groups?.[s.id]||0})),max=Math.max(1,...rows.map(s=>s.count));
 const totals='<div class="service-total-bars">'+rows.map(s=>{const color=/^#[a-f0-9]{6}$/i.test(s.color)?s.color:'#3677c5';return '<div class="service-total-row" style="--chart-service:'+color+'"><span>'+managerServiceIcon(s.id)+esc(s.nombre)+'</span><div><i style="width:'+s.count/max*100+'%"></i></div><strong>'+s.count+'</strong></div>';}).join('')+'</div>';
 return serviceChartPanel('Incidencias por servicio',totals,'#356da7',peopleTodayIcon('route'))+services.map(s=>{const color=/^#[a-f0-9]{6}$/i.test(s.color)?s.color:'#3677c5',svg=managerServiceIcon(s.id);return '<div class="premium-service-chart-pair">'+serviceChartPanel('Motivos · '+s.nombre,hubBar(data.motives?.[s.id]||{},color),color,svg)+serviceChartPanel('Evolución diaria · '+s.nombre,hubTrend(data.daily?.[s.id]||{},color),color,peopleTodayIcon('clock'))+'</div>';}).join('');
};
function decorateOperationalPanels(){
 if(!['hubMap','hubTrack','rutas'].includes(view))return;
 const content=document.getElementById('content');if(!content)return;
 content.dataset.premiumOperational=view;
 for(const map of content.querySelectorAll('.hub-map,.live-map'))map.classList.add('premium-map-frame');
 for(const card of content.querySelectorAll('.card,.hub-card')){
  if(card.dataset.premiumOperational)continue;card.dataset.premiumOperational='1';card.classList.add('premium-operational-panel');
  const heading=card.querySelector(':scope>h2,:scope>h3,:scope>summary,:scope>.row>h2'),text=heading?.textContent||'';
  const color=/historial|guardad/i.test(text)?'#8057a5':/ruta|asign|sitio/i.test(text)?'#168574':'#356da7';card.style.setProperty('--operational-tone',color);
  if(heading){heading.classList.add('premium-operational-heading');if(!heading.querySelector('svg'))heading.insertAdjacentHTML('afterbegin',peopleTodayIcon(/historial/i.test(text)?'clock':view==='hubMap'?'person':'route'));}
 }
 for(const label of content.querySelectorAll('#route-form .site-check')){
  if(label.dataset.premiumSite)continue;label.dataset.premiumSite='1';const type=String(label.querySelector('input')?.value||'').split(':')[0],service=serviceRegistryList().find(s=>s.id===type);label.classList.add('premium-route-site');label.style.setProperty('--route-site',/^#[a-f0-9]{6}$/i.test(service?.color)?service.color:'#168574');
 }
}
function decoratePermissionTones(){
 for(const button of document.querySelectorAll('#content button[data-permit-state],#content button[data-permit-action],#content button[data-decision],#modal button[data-permit-action],#modal button[data-decision],#permit-justify-form button[type=submit]')){
  const decision=button.dataset.permitAction||button.dataset.decision||button.closest('#permit-justify-form')?.dataset.decision;
  const colors={PREAPROBAR:'#8057a5',APROBAR:'#16816e',RECHAZAR:'#b14b63'},tone=colors[decision]||button.style.getPropertyValue('--permit-state').trim();if(!/^#[a-f0-9]{6}$/i.test(tone))continue;
  if(button.style.getPropertyValue('background')!==tone)button.style.setProperty('background',tone,'important');if(button.style.getPropertyValue('color')!=='#fff')button.style.setProperty('color','#fff','important');button.style.setProperty('border-color',tone,'important');
 }
}
let operationalPolishScheduled=false;new MutationObserver(()=>{if(operationalPolishScheduled)return;operationalPolishScheduled=true;requestAnimationFrame(()=>{operationalPolishScheduled=false;decoratePermissionTones();decorateOperationalPanels();});}).observe(document.body,{childList:true,subtree:true});decoratePermissionTones();decorateOperationalPanels();
const polishStyle=document.createElement('style');polishStyle.textContent=`
html body #app #content [data-permit-state]{background:var(--permit-state)!important;color:#fff!important;border-color:var(--permit-state)!important;box-shadow:0 5px 14px #1b355313}html body #app #content [data-permit-state] :is(span,strong){color:#fff!important}html body #app #content [data-permit-state].selected{box-shadow:0 0 0 3px var(--card,#fff),0 0 0 5px var(--permit-state)!important}
html body :is(#content,#modal) button:is([data-permit-action="PREAPROBAR"],[data-decision="PREAPROBAR"]),html body #permit-justify-form[data-decision="PREAPROBAR"] button[type=submit]{background:#8057a5!important;color:#fff!important;border-color:#8057a5!important}
html body :is(#content,#modal) button:is([data-permit-action="APROBAR"],[data-decision="APROBAR"]),html body #permit-justify-form[data-decision="APROBAR"] button[type=submit]{background:#16816e!important;color:#fff!important;border-color:#16816e!important}
html body :is(#content,#modal) button:is([data-permit-action="RECHAZAR"],[data-decision="RECHAZAR"]),html body #permit-justify-form[data-decision="RECHAZAR"] button[type=submit]{background:#b14b63!important;color:#fff!important;border-color:#b14b63!important}
html body #app #content .inc-new>:is(h2,summary),html body #app #content .inc-board.inc-new>:is(h2,summary){background:#356da7!important;background-image:none!important;color:#fff!important}html body #app #content .inc-new>:is(h2,summary) *{color:#fff!important}
.balance-back{margin-bottom:18px!important;display:inline-flex;align-items:center;gap:7px}
.premium-service-chart{margin:20px 0!important;padding:0!important;background:var(--card,#fff);border:1px solid color-mix(in srgb,var(--chart-service) 40%,var(--line,#dce5f0));border-radius:16px;overflow:hidden;box-shadow:0 5px 18px #21365309;min-width:0}.premium-service-chart>summary{list-style:none;display:flex;align-items:center;gap:10px;cursor:pointer;padding:14px 18px;background:var(--chart-service);color:#fff!important}.premium-service-chart>summary::-webkit-details-marker{display:none}.premium-service-chart>summary strong{font-size:13px;color:#fff!important}.service-chart-icon{width:28px;height:28px;display:grid;place-items:center;background:#ffffff24;border:1px solid #ffffff35;border-radius:8px}.service-chart-chevron{margin-left:auto}.premium-service-chart[open] .service-chart-chevron{transform:rotate(180deg)}.service-chart-body{padding:16px}.service-chart-inner{padding:16px;border:1px solid color-mix(in srgb,var(--chart-service) 20%,var(--line));border-radius:11px;background:color-mix(in srgb,var(--chart-service) 3%,var(--card,#fff));overflow:auto}.premium-service-chart-pair{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.6fr);gap:18px}.premium-service-chart-pair>.premium-service-chart{margin:0 0 20px!important}.premium-service-chart .hub-bars i{background:var(--chart-service)!important}.service-total-bars{display:grid;gap:18px}.service-total-row{display:grid;grid-template-columns:minmax(135px,30%) 1fr 45px;gap:14px;align-items:center;font-size:12px}.service-total-row>span{display:flex;align-items:center;gap:8px}.service-total-row svg{color:var(--chart-service);flex:none}.service-total-row>div{height:14px;border-radius:5px;background:color-mix(in srgb,var(--chart-service) 10%,var(--card));overflow:hidden}.service-total-row i{height:100%;display:block;border-radius:5px;background:var(--chart-service)!important}.service-total-row>strong{text-align:right;font-size:12px}
html body #app #content .premium-operational-panel{border:1px solid color-mix(in srgb,var(--operational-tone) 40%,var(--line));border-top:4px solid var(--operational-tone);border-radius:16px;box-shadow:0 5px 18px #21365309;overflow:hidden}html body #app #content .premium-operational-heading{display:flex;align-items:center;gap:9px;background:var(--operational-tone)!important;background-image:none!important;color:#fff!important;border-radius:9px;padding:13px 16px;font-size:15px}html body #app #content .premium-operational-heading svg{color:#fff;flex:none}.premium-map-frame{border:2px solid #4a8baf!important;border-radius:16px!important;box-shadow:0 6px 22px #21365314!important;overflow:hidden}#route-form .premium-route-site{border:1px solid color-mix(in srgb,var(--route-site) 28%,var(--line));border-left:4px solid var(--route-site);border-radius:11px;background:var(--card);padding:13px;transition:background .15s}#route-form .premium-route-site:has(input:checked){background:color-mix(in srgb,var(--route-site) 10%,var(--card));border-color:var(--route-site)}#route-form .premium-route-site input{accent-color:var(--route-site)}#route-history-results .table-wrap{border:1px solid var(--line);border-radius:12px;overflow:auto}
:is(html.theme-dark,body.hub-dark) .premium-service-chart,:is(html.theme-dark,body.hub-dark) .service-chart-inner,:is(html.theme-dark,body.hub-dark) .premium-operational-panel,:is(html.theme-dark,body.hub-dark) .premium-route-site{background:#000!important;color:#f5f5f5!important}:is(html.theme-dark,body.hub-dark) .service-total-row>div{background:#1c1c1c}:is(html.theme-dark,body.hub-dark) #route-form .premium-route-site:has(input:checked){background:#000!important;box-shadow:inset 0 0 0 1px var(--route-site)}
@media(max-width:850px){.premium-service-chart-pair{grid-template-columns:1fr}.service-chart-body{padding:10px}.service-chart-inner{padding:12px}.service-total-row{grid-template-columns:minmax(110px,35%) 1fr 35px;gap:9px;font-size:11px}}
`;document.head.append(polishStyle);



function explicitPersonOptions(list,selected,query=''){const norm=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();return hubOption('','Selecciona un visitador o supervisor…',selected)+list.filter(e=>['visitador','supervisor'].includes(personRole(e))&&(!query||norm(hubLabel(e)).includes(norm(query))||String(e.Empleado_ID)===String(selected))).map(e=>hubOption(e.Empleado_ID,hubLabel(e),selected)).join('');}
function clearUnselectedMap(kind){
 if(kind==='hubMap'){if(hubMap){hubMap.remove();hubMap=null;hubLayer=null;}if(typeof selectedRouteRequest!=='undefined')selectedRouteRequest++;if(typeof selectedRouteMap!=='undefined')selectedRouteMap=null;if(typeof selectedRouteLayer!=='undefined')selectedRouteLayer=null;}
 else clearRouteMaps('hub-route-map');
 const map=document.getElementById(kind==='hubMap'?'hub-person-map':'hub-route-map');if(map){map.classList.add('premium-unselected-map');map.innerHTML='<div class="map-selection-empty">'+peopleTodayIcon(kind==='hubMap'?'person':'route')+'<p>Selecciona un visitador o supervisor para mostrar '+(kind==='hubMap'?'su ubicación.':'su recorrido y ruta asignada.')+'</p></div>';}
 const info=document.getElementById(kind==='hubMap'?'hub-map-info':'hub-track-info');if(info)info.textContent='';document.getElementById('hub-map-legend')?.remove();
}
function paintUnselectedMap(kind){
 const content=document.getElementById('hub-content');if(!content)return;
 if(kind==='hubMap'&&!document.getElementById('hub-map-person'))content.innerHTML='<div class="hub-map-toolbar"><label>Buscar personal<input id="hub-map-search" type="search" placeholder="ID o nombre"></label><label>Personal<select id="hub-map-person">'+explicitPersonOptions(state.employees||[],'')+'</select></label><p id="hub-map-info"></p></div><div id="hub-person-map" class="hub-map full"></div>';
 if(kind==='hubTrack'&&!document.getElementById('hub-track-person'))content.innerHTML='<form id="hub-track-filter" class="hub-filters"><label>Buscar personal<input id="hub-track-search" type="search" placeholder="ID o nombre"></label><label>Personal<select id="hub-track-person" name="employeeId" required>'+explicitPersonOptions(state.employees||[],'')+'</select></label><label>Fecha<input name="date" type="date" value="'+esc(state.today)+'" max="'+esc(state.today)+'" required></label><button>Ver recorrido</button></form><div id="hub-route-map" class="hub-map"></div><div id="hub-track-info"></div>';
 clearUnselectedMap(kind);decorateCompleteFrames();
}
let explicitMapLastView='';const explicitMapRenderBefore=render;
render=function(...args){if(view!==explicitMapLastView&&['hubMap','hubTrack'].includes(view)){hubSelected='';hubRequest++;}explicitMapLastView=view;return explicitMapRenderBefore(...args);};
const explicitMapLoadBefore=hubLoad;
hubLoad=async function(...args){
 if(view==='hubMap'&&!hubSelected){hubRequest++;paintUnselectedMap('hubMap');return;}
 if(view==='hubTrack'){
  const select=document.getElementById('hub-track-person');if(!select||!select.value){hubSelected='';hubRequest++;paintUnselectedMap('hubTrack');return;}
  hubSelected=select.value;const map=document.getElementById('hub-route-map');if(map?.classList.contains('premium-unselected-map')){map.innerHTML='';map.classList.remove('premium-unselected-map');}
 }
 return explicitMapLoadBefore(...args);
};
const explicitMapPaintBefore=hubPaintMap;
hubPaintMap=function(...args){if(!hubSelected){paintUnselectedMap('hubMap');return;}const map=document.getElementById('hub-person-map');if(map?.classList.contains('premium-unselected-map')){map.innerHTML='';map.classList.remove('premium-unselected-map');}const all=hubData?.people;if(!all)return;try{hubData.people=all.filter(p=>String(p.employee.Empleado_ID)===String(hubSelected));return explicitMapPaintBefore(...args);}finally{hubData.people=all;hubMapOptions();}};
const explicitMapOptionsBefore=hubMapOptions;
hubMapOptions=function(...args){if(!hubData?.people){const select=document.getElementById('hub-map-person');if(select)select.innerHTML=explicitPersonOptions(state.employees||[],hubSelected,document.getElementById('hub-map-search')?.value||'');return;}const result=explicitMapOptionsBefore(...args),select=document.getElementById('hub-map-person');if(select?.options[0])select.options[0].textContent='Selecciona un visitador o supervisor…';return result;};
const explicitMapSelectionBefore=hubMapSelection;
hubMapSelection=async function(...args){if(!hubSelected){clearUnselectedMap('hubMap');return;}if(!hubData?.people){await hubLoad();return explicitMapSelectionBefore(...args);}return explicitMapSelectionBefore(...args);};
document.addEventListener('change',event=>{if(event.target.id==='hub-map-person'&&view==='hubMap'){hubSelected=event.target.value;event.stopImmediatePropagation();void hubLoad().then(()=>hubMapSelection());}},true);
document.addEventListener('input',event=>{
 if(event.target.id==='hub-track-search'&&view==='hubTrack'){event.stopImmediatePropagation();const select=document.getElementById('hub-track-person');if(select)select.innerHTML=explicitPersonOptions(state.employees||[],hubSelected,event.target.value);}
 if(event.target.id==='hub-map-search'&&view==='hubMap'&&!hubData?.people){event.stopImmediatePropagation();const select=document.getElementById('hub-map-person');if(select)select.innerHTML=explicitPersonOptions(state.employees||[],hubSelected,event.target.value);}
},true);
function decorateCompleteFrames(){
 if(!state?.user||!['admin','monitoreo','gerencia','supervisor'].includes(state.user.accessRole||state.user.role))return;
 const content=document.getElementById('content');if(!content)return;
 const tone=['rutas','hubTrack'].includes(view)?'#168574':/permit|jornada|Marks/i.test(view)?'#8057a5':'#356da7';
 for(const panel of content.querySelectorAll('.card,.hub-card,.ax-panel')){panel.classList.add('complete-panel-frame');if(!panel.style.getPropertyValue('--operational-tone'))panel.style.setProperty('--frame-tone',panel.classList.contains('inc-follow')?'#a46c16':panel.classList.contains('inc-closed')?'#16816e':tone);const title=panel.querySelector(':scope>h2,:scope>h3,:scope>summary');if(title&&!title.classList.contains('premium-operational-heading'))title.classList.add('complete-panel-title');}
 for(const form of content.querySelectorAll('.hub-map-toolbar,#hub-track-filter,.hub-filters,#filter-form,#hours-query,#registry-report-filter')){
  form.classList.add('complete-filter-frame');form.style.setProperty('--frame-tone',tone);
  if(form.dataset.completeFrame)continue;form.dataset.completeFrame='1';const heading=document.createElement('div');heading.className='complete-filter-heading';heading.innerHTML=peopleTodayIcon(view==='hubMap'?'person':view==='hubTrack'?'route':'search')+'<strong>'+(['hubMap','hubTrack'].includes(view)?'Seleccionar personal y consultar':'Filtros de consulta')+'</strong>';form.prepend(heading);
 }
}
let completeFramesScheduled=false;new MutationObserver(()=>{if(completeFramesScheduled)return;completeFramesScheduled=true;requestAnimationFrame(()=>{completeFramesScheduled=false;decorateCompleteFrames();});}).observe(document.body,{childList:true,subtree:true});decorateCompleteFrames();
const completeFrameStyle=document.createElement('style');completeFrameStyle.textContent=`
html body #app #content .complete-filter-frame{border:1px solid color-mix(in srgb,var(--frame-tone,#356da7) 44%,var(--line,#dce5f0))!important;border-top:4px solid color-mix(in srgb,var(--frame-tone,#356da7) 60%,white)!important;border-radius:17px!important;padding:22px!important;background:linear-gradient(120deg,color-mix(in srgb,var(--frame-tone,#356da7) 4%,var(--card,#fff)),var(--card,#fff))!important;box-shadow:0 5px 20px #19344d08;margin:18px 0 22px!important;gap:16px}
.complete-filter-heading{display:flex;align-items:center;gap:9px;flex-basis:100%;grid-column:1/-1;background:var(--frame-tone,#356da7);color:#fff!important;border-radius:9px;padding:13px 16px;margin-bottom:4px}.complete-filter-heading strong{font-size:14px;color:#fff!important}.complete-filter-heading svg{color:#fff;flex:none}.complete-filter-frame>label{min-width:160px}.hub-map-toolbar.complete-filter-frame>p{margin:0}
html body #app #content .complete-panel-title{background:var(--operational-tone,var(--frame-tone,#356da7))!important;background-image:none!important;color:#fff!important;padding:13px 16px;border-radius:9px;font-size:14px}html body #app #content .complete-panel-title *{color:#fff!important}#hub-map-legend{border:1px solid var(--line);border-radius:12px;padding:12px 16px;background:var(--card);margin:12px 0}
html body #app #content .complete-panel-frame{border:1px solid color-mix(in srgb,var(--operational-tone,var(--frame-tone,#356da7)) 38%,var(--line,#dce5f0))!important;border-top:3px solid color-mix(in srgb,var(--operational-tone,var(--frame-tone,#356da7)) 65%,white)!important;border-radius:17px;box-shadow:0 5px 20px #19344d08}
html body #app #content .premium-unselected-map{background:var(--card,#fff)!important;border:1px solid var(--line,#dce5f0)!important;box-shadow:none!important;display:grid;place-items:center;min-height:350px}.map-selection-empty{text-align:center;padding:30px;max-width:420px;color:var(--muted);font-size:13px}.map-selection-empty>svg{width:34px;height:34px;margin-bottom:8px;opacity:.55}.map-selection-empty p{line-height:1.6}
:is(html.theme-dark,body.hub-dark) #app #content .complete-filter-frame,:is(html.theme-dark,body.hub-dark) #app #content .complete-panel-frame,:is(html.theme-dark,body.hub-dark) #app #content .premium-unselected-map{background:#000!important;background-image:none!important;color:#f5f5f5!important;border-color:#3a3a3a!important}
@media(max-width:700px){html body #app #content .complete-filter-frame{padding:15px!important}.complete-filter-heading{padding:12px}.complete-filter-frame>label{min-width:100%;flex-basis:100%}}
`;document.head.append(completeFrameStyle);



// Mapa general visible; Tracking conserva la selección explícita.
const trackingSelectionLoadBefore=hubLoad;
hubLoad=async function(...args){if(view==='hubMap')return explicitMapLoadBefore(...args);return trackingSelectionLoadBefore(...args);};
hubPaintMap=function(...args){const node=document.getElementById('hub-person-map');if(node?.classList.contains('premium-unselected-map')){node.innerHTML='';node.classList.remove('premium-unselected-map');}return explicitMapPaintBefore(...args);};
hubMapOptions=explicitMapOptionsBefore;
hubMapSelection=explicitMapSelectionBefore;
function fixFormsNavigation(){
 for(const button of document.querySelectorAll('#nav [data-view="formulariosAdmin"],#doctor-rail-nav [data-view="formulariosAdmin"]'))if(button.hasAttribute('data-registry-nav'))button.removeAttribute('data-registry-nav');
 if(!['formulariosAdmin','serviciosAdmin'].includes(view))return;
 for(const button of document.querySelectorAll('#nav [data-view],#doctor-rail-nav [data-view]')){
  const selected=button.dataset.view===view;button.classList.toggle('active',selected);
  if(selected)button.setAttribute('aria-current','page');else button.removeAttribute('aria-current');
 }
 for(const group of document.querySelectorAll('#nav details')){const selected=!!group.querySelector('[data-view="'+view+'"]');group.classList.toggle('module-current',selected);if(selected)group.open=true;}
 const crumb=document.querySelector('.topbar .desktop-title');if(crumb)crumb.textContent='Administración / '+(view==='formulariosAdmin'?'Formularios':'Servicios');
}
const correctFormsNavBefore=renderNav;renderNav=function(...args){const result=correctFormsNavBefore(...args);fixFormsNavigation();return result;};
const correctMapRenderBefore=render;render=function(...args){const result=correctMapRenderBefore(...args);fixFormsNavigation();if(view==='hubMap'){clearInterval(hubTimer);hubTimer=setInterval(()=>{if(state&&!document.hidden&&!document.getElementById('modal')?.open)void hubLoad(true);},60000);}return result;};
document.addEventListener('click',event=>{const button=event.target.closest('#nav [data-view="formulariosAdmin"],#doctor-rail-nav [data-view="formulariosAdmin"]');if(!button)return;event.preventDefault();event.stopImmediatePropagation();view='formulariosAdmin';renderNav();render();},true);
let formsNavigationScheduled=false;new MutationObserver(()=>{if(formsNavigationScheduled)return;formsNavigationScheduled=true;requestAnimationFrame(()=>{formsNavigationScheduled=false;fixFormsNavigation();});}).observe(document.body,{childList:true,subtree:true});
const teamFrameStyle=document.createElement('style');teamFrameStyle.textContent=`
html body #app #content .people-today-filters{border:1px solid #8ab9b0!important;border-top:4px solid #80b5a9!important;background:linear-gradient(120deg,#f4faf8,var(--card,#fff))!important;border-radius:17px!important;box-shadow:0 5px 20px #19344d08!important;padding:22px!important}
html body #app #content .people-today-filters .people-filter-title{background:#168574!important;color:#fff!important;border-radius:9px;padding:13px 16px;margin-bottom:18px;gap:10px}html body #app #content .people-today-filters .people-filter-title :is(h2,p){color:#fff!important}html body #app #content .people-today-filters .people-filter-title>svg{background:#ffffff20!important;color:#fff!important;border:1px solid #ffffff40;width:32px;height:32px;padding:7px}
html body #app #nav [data-view="formulariosAdmin"].active,html body #app #doctor-rail-nav [data-view="formulariosAdmin"].active{background:#e8e0f4!important;color:#62428a!important;border:1px solid #b69ace!important;box-shadow:inset 3px 0 #8057a5!important}html body #app #nav [data-view="formulariosAdmin"].active svg{color:#8057a5!important}
:is(html.theme-dark,body.hub-dark) #app #content .people-today-filters{background:#000!important;background-image:none!important;border-color:#527e73!important}:is(html.theme-dark,body.hub-dark) #app #nav [data-view="formulariosAdmin"].active,:is(html.theme-dark,body.hub-dark) #app #doctor-rail-nav [data-view="formulariosAdmin"].active{background:#000!important;color:#d3b9f1!important;border-color:#8057a5!important}
`;document.head.append(teamFrameStyle);fixFormsNavigation();


function routePeriodDates(start,mode,end,days=[]){
 const valid=d=>/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d+'T12:00:00Z'))&&new Date(d+'T12:00:00Z').toISOString().slice(0,10)===d;
 if(!valid(start))throw Error('Selecciona una fecha válida');
 if(mode==='days'){const selected=[...new Set(days)];if(!selected.length)throw Error('Agrega al menos un día');if(selected.length>31||selected.some(d=>!valid(d)))throw Error('Selecciona hasta 31 días válidos');return selected.sort();}
 if(mode==='day')return[start];
 const finish=mode==='week'?new Date(Date.parse(start+'T12:00:00Z')+6*86400000).toISOString().slice(0,10):end;
 if(!valid(finish)||finish<start)throw Error('Revisa el rango de fechas');
 const count=Math.round((Date.parse(finish+'T12:00:00Z')-Date.parse(start+'T12:00:00Z'))/86400000)+1;if(count>31)throw Error('El máximo es 31 días por carga');return Array.from({length:count},(_,i)=>new Date(Date.parse(start+'T12:00:00Z')+i*86400000).toISOString().slice(0,10));
}
function installRoutePeriod(){const form=document.getElementById('route-form');if(!form||form.querySelector('#route-period-controls'))return;const box=document.createElement('div');box.id='route-period-controls';box.className='route-period-controls';box.innerHTML='<label>Asignar ruta por<select name="periodMode"><option value="day">Un día</option><option value="days">Días específicos</option><option value="range">Rango de días</option><option value="week">Semana · 7 días desde la fecha elegida</option></select></label><label data-route-end hidden>Hasta<input name="periodEnd" type="date" min="'+esc(state.today)+'" value="'+esc(state.today)+'"></label><div data-route-days hidden><button type="button" class="outline small" data-route-add-date>Agregar la fecha elegida</button><div id="route-selected-days"></div></div><p class="tiny muted">Se creará una ruta independiente para cada fecha con los sitios seleccionados.</p>';const date=form.elements.date;date.closest('.grid')?.after(box);if(!box.isConnected)form.prepend(box);}
document.addEventListener('change',e=>{if(e.target.name!=='periodMode')return;const f=e.target.closest('#route-form');if(!f)return;f.querySelector('[data-route-end]').hidden=e.target.value!=='range';f.querySelector('[data-route-days]').hidden=e.target.value!=='days';});
document.addEventListener('click',e=>{const add=e.target.closest('[data-route-add-date]'),remove=e.target.closest('[data-route-remove-date]');if(!add&&!remove)return;const f=e.target.closest('#route-form');let days=JSON.parse(f.dataset.selectedDays||'[]');if(add){const day=f.elements.date.value;if(!day)return;days=[...new Set([...days,day])].sort();}else days=days.filter(d=>d!==remove.dataset.routeRemoveDate);f.dataset.selectedDays=JSON.stringify(days);f.querySelector('#route-selected-days').innerHTML=days.map(d=>'<button type="button" class="outline small" data-route-remove-date="'+esc(d)+'">'+esc(d)+' ×</button>').join('');});
window.addEventListener('submit',e=>{const form=e.target;if(form.id!=='route-form')return;e.preventDefault();e.stopImmediatePropagation();if(!form.reportValidity())return;const button=form.querySelector('[type=submit]');if(button.disabled)return;let dates,sites;try{dates=routePeriodDates(form.elements.date.value,form.elements.periodMode?.value||'day',form.elements.periodEnd?.value,JSON.parse(form.dataset.selectedDays||'[]'));if(dates.some(d=>d<state.today))throw Error('No se permiten fechas anteriores a hoy');sites=new FormData(form).getAll('sites');if(!sites.length)throw Error('Selecciona al menos un sitio');}catch(error){toast(error.message,true);return;}const payload={employeeId:form.elements.employeeId.value,dates,sites:sites.map(s=>s.split(':').at(-1))},signature=JSON.stringify(payload);if(form.dataset.batchSignature!==signature){form.dataset.batchSignature=signature;form.dataset.batchRequest=crypto.randomUUID();}button.disabled=true;button.textContent='Asignando rutas…';(async()=>{try{const result=await managementRequest('assignRoutesBatch',{...payload,requestId:form.dataset.batchRequest});if(typeof readCache!=='undefined')readCache.clear();if(typeof readGeneration!=='undefined')readGeneration++;toast(result.total+' rutas asignadas. Cada fecha conserva su propia ruta.');const history=document.getElementById('route-history-form');if(history){history.elements.from.value=dates[0];history.elements.to.value=dates.at(-1);}if(typeof loadRouteHistory==='function')await loadRouteHistory();}catch(error){toast(error.message,true);}finally{if(button.isConnected){button.disabled=false;button.textContent='Asignar ruta';}}})();},true);
function fixIncidentColorsAndAdminNotice(){
 if(state?.user?.role==='admin'&&state.user.accessRole!=='gerencia'){
  document.querySelectorAll('#content [data-inc="enable-push"]').forEach(button=>button.remove());
  const alerts=document.getElementById('inc-alerts');if(alerts){const panel=alerts.closest('.card,.hub-card');if(panel)panel.remove();}
 }
 for(const panel of document.querySelectorAll('#content .inc-new,#content .inc-board.inc-new')){panel.style.setProperty('--inc-head','#356da7','important');panel.style.setProperty('--inc-ink','#fff','important');panel.style.setProperty('--inc-edge','#356da7','important');panel.style.setProperty('--frame-tone','#356da7');panel.style.setProperty('--operational-tone','#356da7');const head=panel.querySelector(':scope>h2,:scope>summary,:scope>.panel-fold>summary');if(head){head.style.setProperty('background','#356da7','important');head.style.setProperty('background-image','none','important');head.style.setProperty('color','#fff','important');}}
 installRoutePeriod();
}
let periodScheduled=false;new MutationObserver(()=>{if(periodScheduled)return;periodScheduled=true;requestAnimationFrame(()=>{periodScheduled=false;fixIncidentColorsAndAdminNotice();});}).observe(document.body,{childList:true,subtree:true});fixIncidentColorsAndAdminNotice();
const routePeriodStyle=document.createElement('style');routePeriodStyle.textContent='.route-period-controls{margin:16px 0;padding:16px;border:1px solid #9dcbbf;border-radius:12px;background:var(--card)}.route-period-controls [hidden]{display:none!important}#route-selected-days{display:flex;gap:7px;flex-wrap:wrap;margin-top:10px}html body #app #content .inc-new{background:linear-gradient(120deg,#eff6ff,var(--card,#fff))!important;border-color:#9bb9df!important}html body #app #content .inc-follow{background:linear-gradient(120deg,#fff6e2,var(--card,#fff))!important}html body #app #content .inc-closed{background:linear-gradient(120deg,#e8f8f1,var(--card,#fff))!important}:is(html.theme-dark,body.hub-dark) #app #content :is(.inc-new,.inc-follow,.inc-closed){background:#000!important;background-image:none!important}';document.head.append(routePeriodStyle);


const stateMetricsStyle=document.createElement('style');stateMetricsStyle.textContent=`html body #app #content .hub-metric{background:#e6effc!important;border-color:#a9c1e5!important;color:#214e82!important}html body #app #content .hub-metric.amber{background:#fff0d1!important;border-color:#e7c27a!important;color:#805713!important}html body #app #content .hub-metric.green{background:#def3e9!important;border-color:#8ccab0!important;color:#14644c!important}html body #app #content .hub-metric.rose{background:#f8e4eb!important;border-color:#dba1b4!important;color:#923e59!important}html body #app #content .hub-metric :is(strong,small,span){color:inherit!important}:is(html.theme-dark,body.hub-dark) #app #content .hub-metric{background:#000!important;color:#9ac5ff!important}:is(html.theme-dark,body.hub-dark) #app #content .hub-metric.amber{color:#efc771!important}:is(html.theme-dark,body.hub-dark) #app #content .hub-metric.green{color:#77d8b0!important}`;document.head.append(stateMetricsStyle);

// Personnel controls are rows and links, not primary action buttons.
function refinePersonnelAndAdminPrompt(){
 const admin=state?.user?.role==='admin'&&(!state.user.accessRole||state.user.accessRole==='admin');
 if(admin)document.querySelectorAll('[data-inc-permission]').forEach(button=>{const panel=button.closest('section.card');if(panel)panel.remove();else button.remove();});
 document.querySelectorAll('button.people-person,button.person-link,button.staff-option').forEach(button=>{
  const properties={background:'var(--person-row-bg,transparent)','background-image':'none',color:'var(--ink,#25364b)','box-shadow':'none','text-align':'left','white-space':'normal','text-overflow':'clip',overflow:'visible',height:'auto','font-weight':'500'};
  for(const [key,value]of Object.entries(properties))if(button.style.getPropertyValue(key)!==value||button.style.getPropertyPriority(key)!=='important')button.style.setProperty(key,value,'important');
  button.querySelectorAll('b,strong').forEach(name=>{name.style.setProperty('color','var(--ink,#25364b)','important');name.style.setProperty('white-space','normal','important');name.style.setProperty('overflow-wrap','anywhere','important');});
 });
}
const neutralPeopleStyle=document.createElement('style');neutralPeopleStyle.textContent=`
html body #app button:is(.people-person,.person-link,.staff-option),html body dialog button:is(.people-person,.person-link,.staff-option){border-radius:9px!important;transition:background-color .16s ease,border-color .16s ease!important;line-height:1.5;min-width:0}
html body #app button:is(.people-person,.person-link){padding:7px 4px!important;border:0!important}
html body #app button.staff-option,html body dialog button.staff-option{padding:11px 13px!important;border:1px solid var(--line,#e2e7ee)!important;margin-bottom:4px}
html body #app button:is(.people-person,.person-link,.staff-option):hover,html body dialog button.staff-option:hover{--person-row-bg:#f0f3f7}
html body #app button.staff-option.selected,html body dialog button.staff-option.selected{--person-row-bg:#edf1f6;border-color:#a4b1c1!important}
html body #app button:is(.people-person,.person-link,.staff-option):focus-visible,html body dialog button.staff-option:focus-visible{outline:2px solid #71839a!important;outline-offset:2px}
html body #app .people-person>span:last-child{min-width:0;flex:1}
html body #app .people-person b{font-size:12px;font-weight:600}
html body #app button:is(.people-person,.person-link,.staff-option) :is(small,em),html body dialog button.staff-option small{color:var(--muted,#687589)!important}
html body #app .people-avatar{background:#eef0f4!important;color:#536174!important}
html body #app button:is(.person-link,.staff-option)>svg,html body dialog button.staff-option>svg{color:#718096!important;flex-shrink:0}
html body #app button.person-link>span{min-width:0!important}
:is(html.theme-dark,body.hub-dark) #app button:is(.people-person,.person-link,.staff-option),:is(html.theme-dark,body.hub-dark) dialog button.staff-option{color:#e8e8e8!important}
:is(html.theme-dark,body.hub-dark) #app button:is(.people-person,.person-link,.staff-option):hover,:is(html.theme-dark,body.hub-dark) dialog button.staff-option:hover{--person-row-bg:#181818}
:is(html.theme-dark,body.hub-dark) #app button.staff-option.selected,:is(html.theme-dark,body.hub-dark) dialog button.staff-option.selected{--person-row-bg:#202020;border-color:#707070!important}
:is(html.theme-dark,body.hub-dark) #app .people-avatar{background:#242424!important;color:#ccc!important}
`;document.head.append(neutralPeopleStyle);
let neutralPeopleScheduled=false;
new MutationObserver(()=>{if(neutralPeopleScheduled)return;neutralPeopleScheduled=true;requestAnimationFrame(()=>{neutralPeopleScheduled=false;refinePersonnelAndAdminPrompt();});}).observe(document.body,{childList:true,subtree:true});
refinePersonnelAndAdminPrompt();


let branchResultsPage=0,branchResultsSignature='';
hubBranchesList=function(query=''){
 mountBranchesDepartmentFilter();const box=document.getElementById('hub-branches-list');if(!box)return;
 const all=state.branches||[],rows=filterBranchesByDepartment(all,branchesDepartmentSelected,query,branchesServiceSelected),signature=JSON.stringify([branchesDepartmentSelected,branchesServiceSelected,query]);
 if(signature!==branchResultsSignature){branchResultsPage=0;branchResultsSignature=signature;}
 const pages=Math.max(1,Math.ceil(rows.length/50));branchResultsPage=Math.min(branchResultsPage,pages-1);const shown=rows.slice(branchResultsPage*50,(branchResultsPage+1)*50);
 box.classList.add('premium-branch-results');
 box.innerHTML='<h2>'+peopleTodayIcon('person')+' Catálogo de sucursales</h2><div class="branch-results-body"><p role="status">'+rows.length+' de '+all.length+' sucursales'+(branchesServiceSelected?' · '+esc(serviceRegistryName(branchesServiceSelected)):'')+(branchesDepartmentSelected?' · '+esc(branchesDepartmentSelected):'')+'</p><p class="muted tiny">Desliza horizontalmente para ver todas las columnas.</p>'+hubTable(['Sucursal','Cadena','Servicio','Departamento','Dirección','Teléfono','Coordenadas','Estado','Acciones'],shown.map(b=>'<tr><td>'+esc(b.Nombre)+'</td><td>'+esc(b.Cadena||'')+'</td><td>'+esc(serviceRegistryName(b.type))+'</td><td>'+esc(b.Departamento||'')+'</td><td>'+esc(b.Direccion||'')+'</td><td>'+esc(b.Telefono||'')+'</td><td>'+(b.Latitud!=null&&b.Longitud!=null?esc(b.Latitud+', '+b.Longitud):'Sin coordenadas')+'</td><td>'+badge(isActive(b.Activo)?'ACTIVA':'INACTIVA')+'</td><td><button class="outline small" data-hub="branch-edit" data-id="'+esc(b.key)+'">Editar</button></td></tr>'))+'<div class="row between branch-results-pager"><button class="outline small" data-branch-page="-1" '+(branchResultsPage===0?'disabled':'')+'>Anterior</button><span>Página '+(branchResultsPage+1)+' de '+pages+' · hasta 50 sitios por página</span><button class="outline small" data-branch-page="1" '+(branchResultsPage+1===pages?'disabled':'')+'>Siguiente</button></div></div>';
 const wrap=box.querySelector('.table-wrap');if(wrap){wrap.tabIndex=0;wrap.setAttribute('aria-label','Sucursales filtradas por servicio y departamento');}
};
function approvedDayPermissions(person,date){return(person.permissions||[]).filter(r=>r.Estado==='APROBADO'&&String(r.Fecha_Inicio||'').slice(0,10)<=date&&String(r.Fecha_Fin||r.Fecha_Inicio||'').slice(0,10)>=date);}
function permissionMarksDate(){return dailySnapshot?.date||state.today;}
const noMarkGroup=peopleTodayStates.find(g=>g.key==='sin');
if(noMarkGroup){const originalTest=noMarkGroup.test;noMarkGroup.test=p=>originalTest(p)&&!(view==='hubMarks'&&approvedDayPermissions(p,permissionMarksDate()).length);}
const dayPermissionBoardGroup={key:'permiso-vigente',title:'Sin marcar · con permiso aprobado',note:'Permiso vigente en la fecha consultada. Abre el nombre para ver el permiso.',color:'#168779',icon:'check',test:p=>p.progress.status==='SIN_INICIAR'&&approvedDayPermissions(p,permissionMarksDate()).length>0};
const permissionMarksPaintBefore=hubPaintPeople;
hubPaintPeople=function(...args){if(view!=='hubMarks')return permissionMarksPaintBefore(...args);peopleTodayStates.push(dayPermissionBoardGroup);try{return permissionMarksPaintBefore(...args);}finally{peopleTodayStates.splice(peopleTodayStates.indexOf(dayPermissionBoardGroup),1);}};
const marksPermissionTableBefore=peopleTodayTable;
peopleTodayTable=function(list,group){
 if(group.key!=='permiso-vigente')return marksPermissionTableBefore(list,group);
 if(!list.length)return '<div class="people-today-empty">'+peopleTodayIcon('check')+'<span>No hay personas sin marcar con permiso aprobado para '+esc(permissionMarksDate())+'.</span></div>';
 return '<div class="people-today-scroll permission-day-scroll"><table class="permission-day-table"><thead><tr><th>Personal</th><th>Permiso aprobado</th><th>Vigencia</th><th>Horario</th></tr></thead><tbody>'+list.flatMap(p=>approvedDayPermissions(p,permissionMarksDate()).map(r=>'<tr><td><button class="person-link" data-current-day-permit="'+esc(permitFolio(r))+'">'+peopleTodayIcon('person')+'<span><strong>'+esc(p.employee.Nombre||hubLabel(p.employee))+'</strong><small>'+esc(p.employee.Empleado_ID)+'</small></span></button></td><td><button class="outline small" data-current-day-permit="'+esc(permitFolio(r))+'">'+esc(r.Tipo_Permiso)+'<small>'+esc(permitFolio(r))+'</small></button></td><td>'+esc(String(r.Fecha_Inicio).slice(0,10))+' — '+esc(String(r.Fecha_Fin||r.Fecha_Inicio).slice(0,10))+'</td><td>'+esc(r.Hora_Inicio||'Día completo')+(r.Hora_Fin?' — '+esc(r.Hora_Fin):'')+'</td></tr>')).join('')+'</tbody></table></div>';
};
document.addEventListener('click',event=>{const page=event.target.closest('[data-branch-page]'),permit=event.target.closest('[data-current-day-permit]');if(page){event.preventDefault();branchResultsPage=Math.max(0,branchResultsPage+Number(page.dataset.branchPage));hubBranchesList(document.getElementById('hub-branch-search')?.value||'');}if(permit){event.preventDefault();event.stopImmediatePropagation();task(()=>detail('Permisos_RRHH',permit.dataset.currentDayPermit));}},true);
const branchPermissionStyles=document.createElement('style');branchPermissionStyles.textContent=`
html body #app #content .premium-branch-results{margin:22px 0;border:1px solid #adc4df;border-top:3px solid #4380b6;border-radius:16px;background:var(--card,#fff);overflow:hidden;box-shadow:0 5px 18px #18345308}
.premium-branch-results>h2{margin:0;padding:16px 20px;background:#356fa9!important;color:#fff!important;font-size:15px;display:flex;gap:10px;align-items:center}.branch-results-body{padding:16px 20px}.premium-branch-results .table-wrap{border:1px solid var(--line,#dce5ef);border-radius:11px;max-height:60vh;overflow:auto}.premium-branch-results table{min-width:1200px!important;table-layout:auto!important;width:100%}.premium-branch-results th{white-space:nowrap!important;position:sticky;top:0;background:var(--soft,#edf3fa);z-index:1}.branch-results-pager{padding-top:16px;gap:12px;flex-wrap:wrap;font-size:12px}.permission-day-table{width:100%;min-width:650px}.permission-day-table :is(th,td){padding:12px;border-bottom:1px solid var(--line,#e5eaf1);text-align:left}.permission-day-table th{background:var(--soft,#f1f5f8);position:sticky;top:0;z-index:1;font-size:11px}.permission-day-table td{font-size:12px}.permission-day-table small{display:block;color:var(--muted);margin-top:4px}.permission-day-table .person-link{font-size:12px!important}
:is(html.theme-dark,body.hub-dark) #app #content .premium-branch-results{background:#000!important;border-color:#384655}:is(html.theme-dark,body.hub-dark) .premium-branch-results th,:is(html.theme-dark,body.hub-dark) .permission-day-table th{background:#000!important;color:#eee!important}
`;document.head.append(branchPermissionStyles);
// Warm only the menu the user is about to open; the API already shares pending reads.
const warmedMenuReads=new Map();
function warmVisibleMenu(event){const nav=event.target.closest('#nav [data-view],#doctor-rail-nav [data-view]');if(!nav||!state?.user)return;const action=['hubPeople','hubMarks'].includes(nav.dataset.view)?'dailyWork':null;if(!action)return;const key=token+'|'+action,now=Date.now();if(now-(warmedMenuReads.get(key)||0)<10000)return;warmedMenuReads.set(key,now);void api(action,{}).catch(()=>{});}
document.addEventListener('pointerover',warmVisibleMenu);document.addEventListener('focusin',warmVisibleMenu);


function isFieldPermissionUser(){return ['visitador','supervisor'].includes(state?.user?.role);}
function cleanFieldPermissionBalances(){
 document.documentElement.classList.toggle('field-permission-limited',isFieldPermissionUser());
 if(isFieldPermissionUser())document.querySelectorAll('[data-leave="balances"]').forEach(b=>b.remove());
 if(window.doctorNative)document.querySelectorAll('[data-inc-permission],[data-field-permission],[data-field-notifications]').forEach(b=>{const section=b.closest('section.card');if(b.hasAttribute('data-inc-permission')&&section)section.remove();else b.remove();});
}
const restrictedBalanceStyle=document.createElement('style');restrictedBalanceStyle.textContent='html.field-permission-limited [data-leave="balances"],html.field-permission-limited #modal-body>.leave-period{display:none!important}';document.head.append(restrictedBalanceStyle);
const fieldBalanceModalBefore=leaveBalancesModal;leaveBalancesModal=async function(...args){if(isFieldPermissionUser()){toast('Consulta el saldo del tipo de permiso al crear tu solicitud.');return;}return fieldBalanceModalBefore(...args);};
document.addEventListener('click',event=>{if(isFieldPermissionUser()&&event.target.closest('[data-leave="balances"]')){event.preventDefault();event.stopImmediatePropagation();}},true);
let fieldBalanceScheduled=false;new MutationObserver(()=>{if(fieldBalanceScheduled)return;fieldBalanceScheduled=true;requestAnimationFrame(()=>{fieldBalanceScheduled=false;cleanFieldPermissionBalances();});}).observe(document.body,{childList:true,subtree:true});cleanFieldPermissionBalances();


// Each APK installation sends the native, persistent installation identifier.
if(location.origin==='https://appassets.androidplatform.net'&&window.DoctorAndroid?.deviceId){
 const deviceBoundFetchBefore=window.fetch.bind(window);
 window.fetch=function(input,options){
  const url=typeof input==='string'?input:input?.url;
  if(url?.startsWith('doctor-direct://')&&typeof options?.body==='string'){
   try{const packet=JSON.parse(options.body);packet.client='APK';packet.deviceId=String(window.DoctorAndroid.deviceId());options={...options,body:JSON.stringify(packet)};}catch(_){ }
  }
  return deviceBoundFetchBefore(input,options);
 };
}
let monitorLease=null,monitorOpening=false,monitorOpenGeneration=0,monitorLeaseBusy=false,monitorLeaseListBusy=false,monitorLeaseRows=[];
function monitorLeaseRequest(op,id){return managementRequest('incidentLease',{op,id});}
async function releaseMonitorLease(){const previous=monitorLease;monitorLease=null;if(previous&&previous.session===token)try{await monitorLeaseRequest('liberar',previous.id);}catch(_){/* The server lease expires if the browser loses its connection. */}void refreshMonitorLeaseList();}
const monitorOpenBefore=openIncident;
openIncident=async function(id){
 if(state?.user?.role!=='monitoreo')return monitorOpenBefore(id);
 const sequence=++monitorOpenGeneration,session=token;await releaseMonitorLease();
 let result;try{result=await monitorLeaseRequest('tomar',id);}catch(error){toast(error.message,true);return;}
 if(sequence!==monitorOpenGeneration||session!==token){if(session===token)void monitorLeaseRequest('liberar',id);return;}
 if(!result.adquirida){toast('Esta incidencia nueva está siendo atendida por '+result.nombre+'.',true);void refreshMonitorLeaseList();return;}
 if(result.requiereToma)monitorLease={id,session};
 if(typeof readCache!=='undefined')readCache.delete(token+'|incidentDetail|'+JSON.stringify({id}));
 monitorOpening=true;
 try{await monitorOpenBefore(id);}finally{monitorOpening=false;}
 if(sequence!==monitorOpenGeneration||session!==token)return;
 if(!document.getElementById('modal')?.open||incidentDetail?.incident?.ID!==id)await releaseMonitorLease();
 else if(monitorLease){const note=document.createElement('p');note.className='monitor-lease-note';note.textContent='Tienes la atención exclusiva de esta incidencia nueva. Los demás monitores la ven bloqueada mientras la gestionas. Se libera al cerrar el detalle o registrar su seguimiento.';document.getElementById('modal-body')?.prepend(note);}
 void refreshMonitorLeaseList();
};
let monitorOpenBusy=false;const serializedMonitorOpenBefore=openIncident;openIncident=function(id){if(state?.user?.role!=='monitoreo')return serializedMonitorOpenBefore(id);if(monitorOpenBusy)return Promise.resolve();monitorOpenBusy=true;return serializedMonitorOpenBefore(id).finally(()=>{monitorOpenBusy=false;});};
const monitorModalBefore=showModal;showModal=function(title,html,...args){if(monitorLease&&!monitorOpening&&!String(html).includes('id="inc-message"'))void releaseMonitorLease();return monitorModalBefore(title,html,...args);};
document.getElementById('modal')?.addEventListener('close',()=>{monitorOpenGeneration++;void releaseMonitorLease();});
async function renewMonitorLease(){
 if(monitorLeaseBusy||!monitorLease)return;
 if(token!==monitorLease.session||state?.user?.role!=='monitoreo'||!document.getElementById('modal')?.open){await releaseMonitorLease();return;}
 const current=monitorLease;monitorLeaseBusy=true;
 try{const result=await monitorLeaseRequest('renovar',current.id);if(monitorLease!==current)return;if(!result.adquirida){monitorLease=null;closeModal();toast('La toma de la incidencia venció o pertenece a otro monitor. Vuelve a abrirla.',true);}else if(!result.requiereToma){monitorLease=null;document.querySelector('.monitor-lease-note')?.remove();}}
 catch(error){if(monitorLease===current){monitorLease=null;closeModal();toast('No se pudo renovar la toma. Reabre la incidencia cuando vuelva la conexión.',true);}}
 finally{monitorLeaseBusy=false;}
}
function decorateMonitorLeaseRows(){
 if(state?.user?.role!=='monitoreo')return;const taken=new Map(monitorLeaseRows.filter(x=>!x.propia&&Date.parse(x.vence)>Date.now()).map(x=>[x.folio,x]));
 document.querySelectorAll('#content [data-inc="open"],#content [data-hub="incident"],#content [data-hub="incident-follow"],#content [data-hub="incident-finish"]').forEach(button=>{const row=taken.get(button.dataset.id);if(row){button.dataset.monitorTaken='1';button.setAttribute('aria-disabled','true');button.closest('tr')?.classList.add('monitor-locked-row');button.title='Bloqueada: en atención por '+row.nombre;let label=button.parentElement.querySelector('[data-monitor-lock-label]');if(!label){label=document.createElement('small');label.dataset.monitorLockLabel='1';label.className='monitor-lock-label';button.after(label);}const text='🔒 Bloqueada · '+row.nombre;if(label.textContent!==text)label.textContent=text;}else if(button.dataset.monitorTaken){delete button.dataset.monitorTaken;button.closest('tr')?.classList.remove('monitor-locked-row');button.removeAttribute('aria-disabled');button.removeAttribute('title');button.parentElement.querySelector('[data-monitor-lock-label]')?.remove();}});
}
async function refreshMonitorLeaseList(){if(monitorLeaseListBusy||document.hidden||state?.user?.role!=='monitoreo'||!['hubHome','incidencias'].includes(view))return;monitorLeaseListBusy=true;try{monitorLeaseRows=await monitorLeaseRequest('listar');decorateMonitorLeaseRows();}catch(_){/* Opening always rechecks ownership atomically on the server. */}finally{monitorLeaseListBusy=false;}}
document.addEventListener('click',event=>{const button=event.target.closest('[data-monitor-taken]');if(!button||state?.user?.role!=='monitoreo')return;event.preventDefault();event.stopImmediatePropagation();toast(button.title||'Esta incidencia ya está siendo atendida por otro monitor.',true);void refreshMonitorLeaseList();},true);
window.addEventListener('click',event=>{const button=event.target.closest('[data-hub="incident-follow"],[data-hub="incident-finish"]');if(!button||state?.user?.role!=='monitoreo')return;event.preventDefault();event.stopImmediatePropagation();void openIncident(button.dataset.id).then(()=>{if(incidentDetail?.incident?.ID!==button.dataset.id||!document.getElementById('modal')?.open)return;const form=document.getElementById('inc-message');if(form){form.elements.action.value=button.dataset.hub==='incident-finish'?'FINALIZAR':'ACTUALIZAR';form.elements.text.focus();}});},true);
let leaseDecorationScheduled=false;new MutationObserver(()=>{if(leaseDecorationScheduled)return;leaseDecorationScheduled=true;requestAnimationFrame(()=>{leaseDecorationScheduled=false;decorateMonitorLeaseRows();});}).observe(document.body,{childList:true,subtree:true});
setInterval(()=>{void renewMonitorLease();},60000);setInterval(()=>{void refreshMonitorLeaseList();},60000);void refreshMonitorLeaseList();
document.addEventListener('visibilitychange',()=>{if(!document.hidden){void renewMonitorLease();void refreshMonitorLeaseList();}});
const monitorLeaseStyle=document.createElement('style');monitorLeaseStyle.textContent='.monitor-lease-note{padding:10px 14px;border:1px solid #84b9b0;background:#eaf7f2;color:#21685b;border-radius:10px;font-size:12px}.monitor-locked-row{background:color-mix(in srgb,#d97706 7%,var(--card,#fff))!important}.monitor-lock-label{display:block;font-weight:700;color:#b45309;font-size:11px;line-height:1.5;margin-top:5px}[data-monitor-taken]{opacity:.6;cursor:not-allowed!important}:is(html.theme-dark,body.hub-dark) .monitor-lease-note{background:#000;color:#8ed7c5}';document.head.append(monitorLeaseStyle);


openPermitJustification=function(folio,decision){
 const role=permitManagementRole(),row=permitQueueRows.get(folio);
 if(role==='supervisor'&&!['PREAPROBAR','RECHAZAR'].includes(decision)){toast('El supervisor puede preaprobar o rechazar permisos de su equipo.',true);return;}
 const config={PREAPROBAR:{label:'Preaprobar',confirm:'Confirmar preaprobación',tone:'#7954a6',soft:'#f3edf9',path:'M12 3 4 6v6c0 5 8 9 8 9s8-4 8-9V6l-8-3Z M8 12l3 3 5-6'},APROBAR:{label:'Aprobar',confirm:'Confirmar aprobación',tone:'#147d68',soft:'#eaf6f1',path:'M20 6 9 17l-5-5'},RECHAZAR:{label:'Rechazar',confirm:'Confirmar rechazo',tone:'#ae435b',soft:'#fbedf0',path:'m6 6 12 12 M18 6 6 18'}}[decision];
 if(!config){toast('Selecciona una decisión válida.',true);return;}
 const symbol='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+config.path+'"/></svg>';
 showModal(config.label+' permiso','<form id="permit-justify-form" data-folio="'+esc(folio)+'" data-decision="'+esc(decision)+'"><div class="permit-decision-person"><span class="permit-decision-symbol">'+symbol+'</span><div><small>Solicitud '+esc(folio)+'</small><strong>'+esc(row?.nombre||'Revisión del permiso')+'</strong>'+(row?'<span>'+esc(row.personal_id)+'</span>':'')+'</div></div><label class="permit-decision-label" for="permit-decision-reason">Motivo de la decisión <span aria-hidden="true">*</span></label><textarea id="permit-decision-reason" name="motivo" required maxlength="2000" rows="4" placeholder="Explica el motivo de esta decisión." aria-describedby="permit-decision-help"></textarea><p id="permit-decision-help">Justificante obligatorio. La decisión quedará registrada con tu nombre, fecha y hora. No puedes resolver tu propia solicitud.</p><div class="permit-decision-footer"><button type="button" class="outline" data-cmd="close">Volver al permiso</button><button type="submit" class="permit-decision-confirm">'+symbol+'<span>'+config.confirm+'</span></button></div></form>');
 const modal=document.getElementById('modal');modal.classList.add('permit-decision-modal');modal.style.setProperty('--decision-tone',config.tone);modal.style.setProperty('--decision-soft',config.soft);
 document.getElementById('permit-justify-form').style.removeProperty('background');
 document.getElementById('permit-decision-reason')?.focus({preventScroll:true});
};
const decisionModalBefore=showModal;
showModal=function(...args){document.getElementById('modal')?.classList.remove('permit-decision-modal');return decisionModalBefore(...args);};
const elegantPermissionStyle=document.createElement('style');
elegantPermissionStyle.textContent=`
html body #modal.permit-decision-modal{max-width:660px!important;border:1px solid #d6dfeb!important;border-radius:20px!important;box-shadow:0 26px 80px #10243e38!important;background:#fff!important;color:#23364d!important}
html body #modal.permit-decision-modal .modal-head{padding:21px 25px!important;background:#fff!important;background-image:none!important;border-bottom:1px solid #e2e8ef!important;color:#20364d!important;border-top:4px solid var(--decision-tone)!important}
html body #modal.permit-decision-modal .modal-head h2{color:#20364d!important;font-size:19px!important;gap:10px}
html body #modal.permit-decision-modal .modal-head h2 svg{color:var(--decision-tone)!important;background:var(--decision-soft)!important;border:0!important}
html body #modal.permit-decision-modal .modal-head button{border:1px solid #d9e2ec!important;background:#f5f7fa!important;color:#516279!important;border-radius:10px!important;box-shadow:none!important}
html body #modal.permit-decision-modal #modal-body{padding:24px!important;background:#fff!important;color:#23364d!important}
html body #modal.permit-decision-modal #permit-justify-form{background:transparent!important;background-image:none!important;color:#23364d!important;border:0!important;padding:0!important;box-shadow:none!important}
html body #modal.permit-decision-modal .permit-decision-person{display:flex;align-items:center;gap:14px;padding:15px 17px;margin:0 0 24px;border:1px solid #dfe6ee;border-radius:13px;background:#f8fafc!important;color:#23364d!important}
.permit-decision-person small,.permit-decision-person strong,.permit-decision-person span{display:block}.permit-decision-person small{font-size:11px!important;color:#607086!important;letter-spacing:.04em}.permit-decision-person strong{font-size:15px!important;line-height:1.5;color:#20364d!important}.permit-decision-person div>span{font-size:12px!important;color:#607086!important;margin-top:2px}
html body #modal.permit-decision-modal .permit-decision-symbol{display:grid;place-items:center;flex:0 0 42px;width:42px;height:42px;border-radius:12px;background:var(--decision-soft)!important;color:var(--decision-tone)!important}.permit-decision-symbol svg{width:22px;height:22px}
html body #modal.permit-decision-modal .permit-decision-label{display:block;font-size:13px!important;font-weight:650!important;margin-bottom:9px;color:#263950!important}.permit-decision-label span{color:#ad425a}
html body #modal.permit-decision-modal textarea{width:100%;min-height:128px;padding:13px 15px!important;box-sizing:border-box;border:1px solid #cbd6e3!important;border-radius:12px!important;background:#fff!important;color:#24364b!important;font:inherit;font-size:14px!important;line-height:1.6;resize:vertical;box-shadow:none!important;transition:border-color .18s,box-shadow .18s}
html body #modal.permit-decision-modal textarea:focus{outline:0!important;border-color:var(--decision-tone)!important;box-shadow:0 0 0 3px var(--decision-soft)!important}html body #modal.permit-decision-modal textarea::placeholder{color:#718096!important;opacity:1}
html body #modal.permit-decision-modal #permit-decision-help{font-size:12px!important;line-height:1.6!important;color:#5e7085!important;margin:10px 0 23px}
.permit-decision-footer{display:flex;align-items:center;justify-content:flex-end;gap:10px;flex-wrap:wrap;padding-top:18px;border-top:1px solid #e2e8ef}
html body #modal.permit-decision-modal .permit-decision-footer button{min-height:43px;padding:10px 17px!important;border-radius:11px!important;font-size:13px!important;font-weight:650!important;display:inline-flex;justify-content:center;align-items:center;gap:8px;transition:transform .16s,box-shadow .16s;box-shadow:none!important}
html body #modal.permit-decision-modal .permit-decision-footer button.outline{color:#40556e!important;background:#fff!important;border:1px solid #cfd9e5!important}
html body #modal.permit-decision-modal .permit-decision-footer .permit-decision-confirm{background:var(--decision-tone)!important;color:#fff!important;border:1px solid var(--decision-tone)!important;box-shadow:0 3px 9px #193e3220!important}.permit-decision-confirm svg{width:17px;height:17px}
html body #modal.permit-decision-modal .permit-decision-footer button:hover{transform:translateY(-1px)}html body #modal.permit-decision-modal .permit-decision-footer button:active{transform:translateY(0)}html body #modal.permit-decision-modal button:disabled{opacity:.6;transform:none!important;cursor:wait}
:is(html.theme-dark,body.hub-dark) #modal.permit-decision-modal,:is(html.theme-dark,body.hub-dark) #modal.permit-decision-modal :is(.modal-head,#modal-body,#permit-justify-form){background:#000!important;color:#f2f5f8!important;border-color:#343b46!important}
:is(html.theme-dark,body.hub-dark) #modal.permit-decision-modal :is(.modal-head h2,.permit-decision-person strong,.permit-decision-label){color:#f2f5f8!important}
:is(html.theme-dark,body.hub-dark) #modal.permit-decision-modal .permit-decision-person{background:#000!important;border-color:#363e49!important;color:#f2f5f8!important}
:is(html.theme-dark,body.hub-dark) #modal.permit-decision-modal :is(.permit-decision-person small,.permit-decision-person div>span,#permit-decision-help){color:#bdc7d4!important}
:is(html.theme-dark,body.hub-dark) #modal.permit-decision-modal textarea{background:#000!important;color:#f2f5f8!important;border-color:#596474!important}
:is(html.theme-dark,body.hub-dark) #modal.permit-decision-modal .permit-decision-footer{border-color:#343b46}
:is(html.theme-dark,body.hub-dark) #modal.permit-decision-modal .permit-decision-footer button.outline{background:#000!important;color:#dce4ed!important;border-color:#596474!important}
@media(max-width:520px){html body #modal.permit-decision-modal #modal-body{padding:18px!important}.permit-decision-footer button{flex:1 1 100%}.permit-decision-footer .permit-decision-confirm{order:-1}}
@media(prefers-reduced-motion:reduce){html body #modal.permit-decision-modal *{transition:none!important;transform:none!important}}
`;
document.head.append(elegantPermissionStyle);


// Database broadcasts carry invalidation hints only; data is re-read with the user's session.
const uiLiveTopic='realtime:doctor-ui-v1';
const uiLiveScopes=new Set(['cierre','jornada','ubicacion','ruta','incidencia','permiso','catalogo','planificacion']);
const uiLivePending=new Set();
let uiLiveSocket=null,uiLiveSession='',uiLiveJoined=false,uiLiveRef=0,uiLiveHeartbeat=null,uiLiveJoinTimeout=null;
let uiLiveRetryAt=0,uiLiveFailures=0,uiLiveBusy=false,uiLiveTimer=null,uiLiveLastRefresh=0,uiLiveLastSafety=Date.now();
function uiLiveInvalidate(scope){
 if(!uiLiveScopes.has(scope))return;
 if(scope==='ubicacion'&&!['hubMap','hubTrack'].includes(view))return;
 if(['incidencia','catalogo'].includes(scope))window.DoctorDirect?.clearMonitorCache?.();
 if(typeof readCache!=='undefined')readCache.clear();
 if(typeof readGeneration!=='undefined')readGeneration++;
 if(state)delete state.initialOverview;
 uiLivePending.add(scope);uiLiveSchedule();
}
function uiLiveSchedule(){
 if(uiLiveTimer||!uiLivePending.size||!state?.user||!token||document.hidden)return;
 uiLiveTimer=setTimeout(()=>{uiLiveTimer=null;void uiLiveRefresh();},Math.max(120,5000-(Date.now()-uiLiveLastRefresh)));
}
function uiLiveCapture(){
 const root=document.getElementById('content'),active=document.activeElement;
 if(!root)return ()=>{};
 const identity=n=>n.id?'id:'+n.id:n.getAttribute('aria-controls')?'controls:'+n.getAttribute('aria-controls'):n.name?'name:'+n.name:null;
 const focused=root.contains(active)?{key:identity(active),start:active.selectionStart,end:active.selectionEnd}:null;
 const values=[...root.querySelectorAll('input,select,textarea')].filter(n=>identity(n)).map(n=>({key:identity(n),value:n.value,checked:n.checked}));
 const scrolls=[...root.querySelectorAll('.table-wrap,.people-today-scroll,.branch-results-body')].map((n,i)=>({id:n.id,index:i,top:n.scrollTop,left:n.scrollLeft}));
 return ()=>{
  const nodes=[...root.querySelectorAll('input,select,textarea')];
  for(const old of values){const n=nodes.find(n=>identity(n)===old.key);if(n){n.value=old.value;if(n.type==='checkbox'||n.type==='radio')n.checked=old.checked;}}
  for(const old of scrolls){const n=old.id?document.getElementById(old.id):root.querySelectorAll('.table-wrap,.people-today-scroll,.branch-results-body')[old.index];if(n){n.scrollTop=old.top;n.scrollLeft=old.left;}}
  const next=focused&&nodes.find(n=>identity(n)===focused.key);if(next){next.focus({preventScroll:true});if(focused.start!=null&&typeof next.setSelectionRange==='function')try{next.setSelectionRange(focused.start,focused.end);}catch(_){}}
 };
}
function uiLiveHasDraft(){
 // Read-only tables refresh behind an open modal; editors and report drafts are preserved.
 const root=document.getElementById('content');
 return !!root?.querySelector('#department-form,#new-permission,#form-editor,#service-editor,#question-editor')
  || !!document.activeElement?.closest('#content form:not(#hub-track-filter):not(#permit-management-search):not(#hours-query)');
}
// Capture at paint time, after the network reply, so typing during the request is retained.
const uiLivePeoplePaintBefore=hubPaintPeople;
hubPaintPeople=function(...args){const restore=uiLiveCapture();const result=uiLivePeoplePaintBefore(...args);requestAnimationFrame(restore);return result;};
async function uiLiveRefresh(){
 if(uiLiveBusy||!uiLivePending.size||!state?.user||!token||document.hidden||busy)return;
 const which=view,session=token,scopes=new Set(uiLivePending);
 const affected=(...kinds)=>scopes.has('catalogo')||kinds.some(s=>scopes.has(s));
 if(uiLiveHasDraft())return;
 uiLiveBusy=true;uiLivePending.clear();uiLiveLastRefresh=Date.now();
 try{
  if(typeof permitManagementView==='function'&&permitManagementView()&&document.getElementById('permit-management-result')&&!(typeof permitShowAnalytics!=='undefined'&&permitShowAnalytics)){
   if(affected('permiso'))await loadPermitManagement();
  }else if(['hubPeople','hubMarks','hubMap','hubTrack','hubHome','hubApprovals','hubHistory','hubAnalytics','hubPermits'].includes(which)){
   const relevant=['hubMap','hubTrack'].includes(which)?affected('jornada','ubicacion','ruta'):['hubPeople','hubMarks'].includes(which)?affected('jornada','ruta','permiso','incidencia'):which==='hubApprovals'?affected('permiso'):which==='hubHome'?affected('incidencia'):affected('incidencia','permiso','ruta','jornada');
   if(relevant)await hubLoad(true);
  }else if(which==='incidencias'&&affected('incidencia')){
   await loadIncidentList();
  }else if(which==='horasJornada'&&affected('jornada','permiso')){
   if(document.getElementById('hours-query'))await loadHoursReport();
  }else if(which==='ejecutivo'&&affected('incidencia','ruta','jornada','permiso')){
   await axLoad();
  }else if(which==='fieldReport'&&affected('incidencia','ruta','jornada','permiso')){
   await loadFieldReport();
  }else if(which==='rutas'&&affected('ruta')){
   if(document.getElementById('route-history-form'))await loadRouteHistory(typeof routeHistoryPage==='undefined'?0:routeHistoryPage);
  }
  // Refresh field users' home, journey and permission summaries without navigating away.
  if(session===token&&which===view&&['visitador','supervisor'].includes(state?.user?.role)&&['home','tracking','jornada','permisos','formularios'].includes(which)&&affected('jornada','ruta','permiso')){
   if(!document.getElementById('modal')?.open){if(['tracking','jornada'].includes(which)&&!affected('ruta','permiso','catalogo'))await refreshFieldStatus51(session,which);else{const next=await api('boot',{});if(session===token&&which===view&&next?.user){state={...state,...next};state.clockOffset=Date.parse(next.serverTime)-Date.now();render();}}}
   else for(const scope of scopes)uiLivePending.add(scope);
  }
  if(session===token&&which===view&&scopes.has('catalogo')){
   const next=await api('boot',{light:['admin','monitoreo'].includes(state.user.role)});
   if(session===token&&which===view&&next?.user){state={...state,...next};if(!document.getElementById('modal')?.open)render();else uiLivePending.add('catalogo');}
  }
 }catch(_){for(const scope of scopes)uiLivePending.add(scope);uiLiveRetryAt=Date.now()+5000;}
 finally{uiLiveBusy=false;}
}
function uiLiveDisconnect(){
 clearInterval(uiLiveHeartbeat);clearTimeout(uiLiveJoinTimeout);uiLiveHeartbeat=null;uiLiveJoinTimeout=null;
 const socket=uiLiveSocket;uiLiveSocket=null;uiLiveJoined=false;if(socket){socket.onclose=null;socket.close();}
}
function uiLiveConnect(){
 if(!token||!state?.user||document.hidden||navigator.onLine===false){uiLiveDisconnect();return;}
 if(uiLiveSession!==token){uiLiveDisconnect();uiLiveSession=token;uiLivePending.clear();uiLiveFailures=0;uiLiveRetryAt=0;}
 if(uiLiveSocket||Date.now()<uiLiveRetryAt)return;
 const key=window.doctorManagementHeaders?.apikey;if(!key)return;
 const socket=new WebSocket('wss://ypkfumskgcdfhofzjjbm.supabase.co/realtime/v1/websocket?apikey='+encodeURIComponent(key)+'&vsn=1.0.0');
 uiLiveSocket=socket;const session=token;
 const send=(event,payload={},topic=uiLiveTopic,ref=String(++uiLiveRef))=>{if(socket.readyState===1)socket.send(JSON.stringify({topic,event,payload,ref,join_ref:topic===uiLiveTopic?'1':null}));};
 socket.onopen=()=>{
  if(session!==token){uiLiveDisconnect();return;}
  send('phx_join',{config:{broadcast:{ack:false,self:false},presence:{enabled:false},postgres_changes:[],private:false}},uiLiveTopic,'1');
  uiLiveHeartbeat=setInterval(()=>send('heartbeat',{},'phoenix'),60000);
  uiLiveJoinTimeout=setTimeout(()=>{if(!uiLiveJoined)socket.close();},10000);
 };
 socket.onmessage=event=>{
  if(session!==token||socket!==uiLiveSocket)return;
  let message;try{message=JSON.parse(event.data);}catch(_){return;}
  if(message.topic!==uiLiveTopic)return;
  if(message.event==='phx_reply'&&message.ref==='1'){
   if(message.payload?.status!=='ok'){socket.close();return;}
   clearTimeout(uiLiveJoinTimeout);uiLiveJoined=true;uiLiveFailures=0;uiLiveLastSafety=Date.now();
   // Reconcile missed changes on initial connection or after going offline.
   for(const scope of ['jornada','ruta','incidencia','permiso','logs'])uiLiveInvalidate(scope);
  }else if(message.event==='broadcast'&&message.payload?.event==='invalidate'){const hint=message.payload.payload||{},own=String(state?.user?.employeeId||state?.user?.id||'');
   if(!(hint.scope==='jornada'&&hint.personal_id&&['visitador','supervisor'].includes(state?.user?.role)&&['home','tracking','jornada','permisos','formularios'].includes(view)&&String(hint.personal_id)!==own))uiLiveInvalidate(hint.scope);}
  else if(['phx_error','phx_close'].includes(message.event))socket.close();
 };
 socket.onerror=()=>socket.close();
 socket.onclose=()=>{if(socket!==uiLiveSocket)return;clearInterval(uiLiveHeartbeat);clearTimeout(uiLiveJoinTimeout);uiLiveSocket=null;uiLiveJoined=false;uiLiveRetryAt=Date.now()+Math.min(30000,1000*2**Math.min(uiLiveFailures++,5));};
}
const uiLiveRenderBefore=render;
render=function(...args){const result=uiLiveRenderBefore(...args);if(state?.user){clearInterval(hubTimer);hubTimer=null;uiLiveConnect();uiLiveSchedule();}return result;};
const uiLiveLogoutBefore=logoutUI;
logoutUI=function(...args){uiLiveDisconnect();uiLiveSession='';uiLivePending.clear();clearTimeout(uiLiveTimer);uiLiveTimer=null;return uiLiveLogoutBefore(...args);};
setInterval(()=>{
 uiLiveConnect();
 if(!state?.user||!token||document.hidden)return;
 if(Date.now()-uiLiveLastSafety>(uiLiveJoined?120000:45000)){
  uiLiveLastSafety=Date.now()+Math.floor(Math.random()*15000);const scopes=uiLiveJoined&&['visitador','supervisor'].includes(state.user.role)&&['tracking','jornada'].includes(view)?['jornada']:['jornada','ruta','incidencia','permiso'];for(const scope of scopes)uiLiveInvalidate(scope);
 }
 if(Date.now()>=uiLiveRetryAt)uiLiveSchedule();
},60000);
document.addEventListener('visibilitychange',()=>{if(document.hidden)uiLiveDisconnect();else{uiLiveRetryAt=0;uiLiveConnect();}});
window.addEventListener('online',()=>{uiLiveRetryAt=0;uiLiveConnect();});
document.getElementById('modal')?.addEventListener('close',uiLiveSchedule);
window.addEventListener('pagehide',uiLiveDisconnect);
uiLiveConnect();


let attendanceDay='',attendanceData=null,attendanceRequest=0,attendanceSession='',attendanceRows=new Map();
const attendanceNormalize=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
function attendanceDuration(mark){
 if(!mark.Salida)return 'En curso';
 const start=Date.parse(mark.Inicio_Jornada),end=Date.parse(mark.Salida),lunch=Date.parse(mark.Inicio_Almuerzo),back=Date.parse(mark.Fin_Almuerzo);
 if(!Number.isFinite(start)||!Number.isFinite(end)||end<start||!!mark.Inicio_Almuerzo!==!!mark.Fin_Almuerzo||(mark.Inicio_Almuerzo&&(!Number.isFinite(lunch)||!Number.isFinite(back)||back<lunch)))return 'Por revisar';
 const minutes=Math.max(0,Math.round((end-start-(Number.isFinite(lunch)&&Number.isFinite(back)?back-lunch:0))/60000));
 return Math.floor(minutes/60)+' h '+minutes%60+' min';
}
function attendanceControls(){
 if(document.getElementById('attendance-day'))return;
 document.getElementById('hub-content').innerHTML='<section class="attendance-filters"><h2>'+peopleTodayIcon('clock')+' Registro de marcaciones</h2><p>Consulta las horas de entrada, almuerzo y salida. Cada fila corresponde a una jornada registrada.</p><div class="attendance-filter-grid"><label>Fecha<input id="attendance-day" type="date" value="'+esc(attendanceDay)+'" max="'+esc(state.today)+'"></label><label>Buscar personal<input id="attendance-search" type="search" placeholder="ID o nombre"></label><label>Estado de la jornada<select id="attendance-state"><option value="">Todas las registradas</option><option value="FINALIZADA">Finalizadas</option><option value="ABIERTA">En curso</option></select></label></div></section><div id="attendance-results"></div>';
}
function attendancePaint(){
 const box=document.getElementById('attendance-results');if(!box||!attendanceData)return;
 const query=attendanceNormalize(document.getElementById('attendance-search')?.value.trim()),status=document.getElementById('attendance-state')?.value||'';
 const people=(attendanceData.people||[]).filter(p=>!query||attendanceNormalize(p.employee.Empleado_ID+' '+p.employee.Nombre).includes(query));
 const all=people.flatMap(p=>(p.marks||[]).filter(m=>m.Fecha===attendanceDay).map(m=>({...m,employee:p.employee}))),rows=all.filter(m=>!status||(status==='FINALIZADA'?!!m.Salida:!m.Salida));
 attendanceRows=new Map(rows.map(m=>[String(m.ID),m]));
 const time=v=>v?'<time datetime="'+esc(v)+'">'+esc(hour(v))+'</time>':'<span class="attendance-empty-time">Sin registro</span>';
 const counters=[['Entradas registradas',all.filter(m=>m.Inicio_Jornada).length,'#306da7','clock'],['Almuerzos iniciados',all.filter(m=>m.Inicio_Almuerzo).length,'#9b691a','cup'],['Salidas registradas',all.filter(m=>m.Salida).length,'#16816e','exit']];
 let html='<div class="attendance-counters">'+counters.map(([label,n,color,glyph])=>'<section style="--attendance-tone:'+color+'">'+peopleTodayIcon(glyph)+'<div><span>'+label+'</span><strong>'+n+'</strong></div></section>').join('')+'</div><section class="attendance-panel"><h2>'+peopleTodayIcon('clock')+' Horas registradas <span>'+rows.length+' jornadas · '+esc(attendanceDay)+'</span></h2><div class="attendance-scroll" tabindex="0"><table><thead><tr>'+['Personal','Jornada','Entrada','Inicio almuerzo','Regreso almuerzo','Salida','Tiempo neto','Estado'].map(x=>'<th scope="col">'+x+'</th>').join('')+'</tr></thead><tbody>'+rows.map(m=>'<tr><td><button class="attendance-person outline" data-attendance-record="'+esc(m.ID)+'"><strong>'+esc(m.employee.Nombre)+'</strong><small>'+esc(m.Empleado_ID)+'</small></button></td><td>'+esc(m.Numero_Jornada||1)+'</td><td>'+time(m.Inicio_Jornada)+'</td><td>'+time(m.Inicio_Almuerzo)+'</td><td>'+time(m.Fin_Almuerzo)+'</td><td>'+time(m.Salida)+'</td><td>'+esc(attendanceDuration(m))+'</td><td>'+badge(m.Salida?'FINALIZADA':m.Inicio_Almuerzo&&!m.Fin_Almuerzo?'EN ALMUERZO':'EN JORNADA')+'</td></tr>').join('')+(rows.length?'':'<tr><td colspan="8">No hay marcaciones con estos filtros para esta fecha.</td></tr>')+'</tbody></table></div></section>';
 const missing=people.filter(p=>!(p.marks||[]).some(m=>m.Fecha===attendanceDay&&m.Inicio_Jornada)),withPermission=missing.filter(p=>approvedDayPermissions(p,attendanceDay).length),without=missing.filter(p=>!approvedDayPermissions(p,attendanceDay).length);
 for(const [id,title,list,color]of [['permiso','Sin marcar · con permiso aprobado',withPermission,'#16816e'],['sin','Sin marcación registrada',without,'#795e9c']]){
  const old=document.getElementById('attendance-missing-'+id),open=old?old.open:id==='permiso'&&list.length>0;
  html+='<details id="attendance-missing-'+id+'" class="attendance-panel attendance-missing" style="--attendance-tone:'+color+'" '+(open?'open':'')+'><summary>'+peopleTodayIcon(id==='permiso'?'check':'person')+' '+title+' <b>'+list.length+'</b></summary><div class="attendance-scroll"><table><thead><tr><th>Personal</th><th>Situación en '+esc(attendanceDay)+'</th></tr></thead><tbody>'+list.map(p=>'<tr><td><strong>'+esc(p.employee.Nombre)+'</strong><small>'+esc(p.employee.Empleado_ID)+'</small></td><td>'+(id==='permiso'?approvedDayPermissions(p,attendanceDay).map(r=>'<button class="outline small" data-current-day-permit="'+esc(permitFolio(r))+'">'+esc(r.Tipo_Permiso)+' · '+esc(permitFolio(r))+'</button>').join(' '):'No hay entrada registrada; no implica ausencia.')+'</td></tr>').join('')+(list.length?'':'<tr><td colspan="2">Sin personal en esta situación con los filtros seleccionados.</td></tr>')+'</tbody></table></div></details>';
 }
 box.innerHTML=html;
}
const attendanceLoadBefore=hubLoad;
hubLoad=async function(quiet=false){
 if(view!=='hubMarks')return attendanceLoadBefore(quiet);
 if(attendanceSession!==token){attendanceSession=token;attendanceDay=state.today;attendanceData=null;}
 attendanceDay=attendanceDay||state.today;attendanceControls();
 const seq=++attendanceRequest,session=token,date=attendanceDay,status=document.getElementById('hub-status');
 if(!quiet&&status)status.textContent='Consultando marcaciones…';
 try{const result=await managementRequest('attendanceDay',{date});if(seq!==attendanceRequest||session!==token||view!=='hubMarks'||date!==attendanceDay)return;
 attendanceData=result;attendancePaint();if(status?.isConnected)status.textContent='Actualizado '+hour(new Date().toISOString());
 }catch(error){if(seq===attendanceRequest&&status?.isConnected)status.textContent=error.message;}
};
document.addEventListener('change',event=>{if(event.target.id==='attendance-day'){const date=event.target.value;if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||date>state.today){event.target.value=attendanceDay;return;}attendanceDay=date;void hubLoad();}if(event.target.id==='attendance-state')attendancePaint();});
document.addEventListener('input',event=>{if(event.target.id==='attendance-search')attendancePaint();});
document.addEventListener('click',event=>{
 const button=event.target.closest('[data-attendance-record]');if(!button)return;
 const mark=attendanceRows.get(button.dataset.attendanceRecord);if(!mark)return;
 event.preventDefault();
 const points=[['Inicio de jornada','Inicio_Jornada','GPS_Entrada','clock','#3975ac'],['Inicio de almuerzo','Inicio_Almuerzo','GPS_Ini_Almuerzo','cup','#ad783d'],['Regreso de almuerzo','Fin_Almuerzo','GPS_Fin_Almuerzo','cup','#8162a7'],['Salida','Salida','GPS_Salida','exit','#248374']];
 showModal('Marcaciones · '+mark.Empleado_ID,'<header class="attendance-detail-header"><h3>'+esc(mark.employee.Nombre)+'</h3><p>'+esc(attendanceDay.split('-').reverse().join('/'))+' · Jornada '+esc(mark.Numero_Jornada||1)+'</p></header><div class="info-grid attendance-mark-grid">'+points.map(([label,key,gps,glyph,color])=>'<section class="info-tile attendance-mark-card" style="--mark-tone:'+color+'"><h4>'+peopleTodayIcon(glyph)+'<span>'+label+'</span></h4><p class="attendance-mark-time '+(mark[key]?'':'attendance-mark-pending')+'">'+esc(mark[key]?hour(mark[key]):'Sin marcar')+'</p><div class="attendance-mark-location">'+(mark[gps]?gpsLink(mark[gps],'Ver ubicación'):'<small>Sin ubicación registrada</small>')+'</div></section>').join('')+'</div><p class="attendance-detail-net"><span>Tiempo neto</span><strong>'+esc(attendanceDuration(mark))+'</strong></p>');
});
// Compatibility with the original four status tabs, without changing their design.
if(typeof refreshPermitTotals==='function'){
 const totalsBefore=refreshPermitTotals;
 refreshPermitTotals=async function(queue,epoch,request){if(hubData?.counts){for(const [key,count]of Object.entries(hubData.counts)){const node=document.querySelector('[data-permit-count="'+key+'"]');if(node)node.textContent=String(count);}return;}return totalsBefore(queue,epoch,request);};
}
const attendanceStyle=document.createElement('style');attendanceStyle.textContent=`
.attendance-filters,.attendance-panel{background:var(--card,#fff);border:1px solid var(--line,#dce5ef);border-radius:15px;overflow:hidden;margin-bottom:20px;box-shadow:0 4px 16px #18345306}.attendance-filters{padding:21px;border-top:3px solid #3975ac}.attendance-filters h2{display:flex;align-items:center;gap:9px;margin:0;font-size:16px;color:var(--text,#20354c)}.attendance-filters p{font-size:12px;color:var(--muted,#64748b)}.attendance-filter-grid{display:grid;grid-template-columns:180px 1fr 230px;gap:15px}.attendance-counters{display:grid;grid-template-columns:repeat(3,1fr);gap:15px;margin-bottom:20px}.attendance-counters section{display:flex;align-items:center;gap:13px;padding:17px 20px;border:1px solid var(--line,#dce5ef);border-left:4px solid var(--attendance-tone);border-radius:13px;background:var(--card,#fff)}.attendance-counters svg{color:var(--attendance-tone);width:25px;height:25px}.attendance-counters span{display:block;font-size:12px;color:var(--muted,#64748b)}.attendance-counters strong{display:block;font-size:27px;color:var(--attendance-tone)}.attendance-panel>h2,.attendance-panel>summary{margin:0;padding:15px 19px;display:flex;align-items:center;gap:9px;font-size:14px;background:#346da5;color:#fff}.attendance-panel>h2 span{font-weight:400;margin-left:auto;font-size:12px}.attendance-panel>h2 svg,.attendance-panel>summary svg{width:19px;height:19px;flex-shrink:0}.attendance-panel>summary{cursor:pointer;background:var(--attendance-tone)}.attendance-panel summary b{margin-left:auto}.attendance-scroll{max-height:60vh;overflow:auto}.attendance-scroll table{width:100%;min-width:1020px;table-layout:auto!important}.attendance-scroll :is(th,td){padding:13px 15px;text-align:left;border-bottom:1px solid var(--line,#e5eaf1);font-size:12px;white-space:nowrap}.attendance-scroll th{position:sticky;top:0;background:var(--soft,#edf3f8);color:var(--text,#20354c);z-index:1;font-size:11px}.attendance-scroll td{color:var(--text,#20354c)}.attendance-scroll small{display:block;margin-top:4px;color:var(--muted,#64748b)}.attendance-empty-time{color:var(--muted,#64748b);font-size:11px}.attendance-person{padding:0!important;text-align:left!important;color:var(--text,#20354c)!important;background:transparent!important;border:0!important;box-shadow:none!important}.attendance-person:hover strong{text-decoration:underline}.attendance-person strong{color:inherit!important}.attendance-missing table{min-width:550px}
html body #app #content .permit-summary-card .permit-summary-body{background:var(--card,#fff)!important;color:var(--text,#20354c)!important}html body #app #content .permit-summary-card .permit-summary-body strong{color:var(--text,#20354c)!important}html body #app #content .permit-summary-card .permit-summary-body small{color:var(--muted,#64748b)!important}
:is(html.theme-dark,body.hub-dark) :is(.attendance-filters,.attendance-panel,.attendance-counters section){background:#000!important;color:#eee!important;border-color:#3b434e}:is(html.theme-dark,body.hub-dark) .attendance-scroll th{background:#000!important;color:#eee!important}:is(html.theme-dark,body.hub-dark) .attendance-scroll td{color:#eee!important}
@media(max-width:750px){.attendance-filter-grid{grid-template-columns:1fr}.attendance-counters{grid-template-columns:1fr}.attendance-panel>h2{flex-wrap:wrap}}
`;document.head.append(attendanceStyle);


const activePermissionOpenBefore=openPermission;let activePermissionOpening=false;
openPermission=async function(...args){
 if(!['visitador','supervisor'].includes(state?.user?.role))return activePermissionOpenBefore(...args);
 if(activePermissionOpening)return;activePermissionOpening=true;const session=token;
 try{const active=await managementRequest('permissionStatus',{});if(session!==token)return;
  if(active){showModal('Ya tienes un permiso sin vencer','<section class="active-permission-note"><h3>'+esc(active.folio)+'</h3><p>Estado: <strong>'+esc(pretty(active.estado))+'</strong></p><p>Vence el <strong>'+esc(fmt(active.vence_en))+'</strong>.</p><p>Podrás crear otra solicitud cuando termine este permiso. Los rechazados no bloquean nuevas solicitudes.</p></section><button type="button" class="outline" data-cmd="close">Entendido</button>');return;}
  return await activePermissionOpenBefore(...args);
 }catch(error){toast(error.message,true);}finally{activePermissionOpening=false;}
};

paintCatalogSitesOnMap=function(){
 if(!hubMap||!hubLayer||!window.L)return;
 const remove=[];hubLayer.eachLayer(layer=>{if(layer.options?.doctorSiteDot||String(layer.options?.icon?.options?.className||'').split(' ').includes('site-map-marker'))remove.push(layer);});remove.forEach(layer=>hubLayer.removeLayer(layer));
 const services=new Map(serviceRegistryList().map(s=>[s.id,s])),branches=hubData?.branches||state.branches||[];
 if(!hubMap._doctorSitesRenderer&&L.canvas)hubMap._doctorSitesRenderer=L.canvas({padding:.3});
 for(const b of branches){
  if(b.Latitud==null||b.Longitud==null||b.Latitud===''||b.Longitud==='')continue;
  const lat=Number(b.Latitud),lng=Number(b.Longitud);if(!Number.isFinite(lat)||!Number.isFinite(lng)||Math.abs(lat)>90||Math.abs(lng)>180)continue;
  const type=b.type||b.Tipo||b.tipo,service=services.get(type),color=/^#[a-f0-9]{6}$/i.test(service?.color)?service.color:'#64748b';
  const tooltip='<div class="site-dot-tip"><small>'+esc(service?.nombre||type)+'</small><strong>'+esc(b.Nombre||'Sitio')+'</strong><span>'+esc(b.Direccion||'Dirección no registrada')+'</span><span class="site-dot-coordinates">'+lat.toFixed(6)+', '+lng.toFixed(6)+'</span></div>';
  L.circleMarker([lat,lng],{doctorSiteDot:true,radius:4.5,color:'#fff',weight:1.2,fillColor:color,fillOpacity:.95,renderer:hubMap._doctorSitesRenderer,interactive:true})
   .addTo(hubLayer).bindTooltip(tooltip,{direction:'top',offset:[0,-5],opacity:1,sticky:false,className:'doctor-site-tooltip'}).bindPopup(tooltip,{maxWidth:300});
 }
 const legend=document.getElementById('hub-map-legend');if(legend)legend.innerHTML=serviceRegistryList().map(s=>'<span><i style="background:'+(/^#[a-f0-9]{6}$/i.test(s.color)?s.color:'#64748b')+'"></i>'+esc(s.nombre)+'</span>').join('')+'<span>● Sitios · pasa el puntero para ver sus datos</span><span>Personal: identificado por ID</span>';
};

let managementBellSession='',managementBellData={pendientes:0,rows:[]},managementBellBusy=false,managementBellDirty=false,managementBellBooted=false,managementBellTimer=null,managementBellSeen=new Set(),managementBellLast=0;
const managementBellAllowed=()=>!!state?.user&&!state.user.mustChangePassword&&['admin','monitoreo','gerencia','gerente_incidencias','visitador','supervisor'].includes(state?.user?.accessRole==='gerencia'?'gerencia':state?.user?.role);
const managementBellIcon='<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/></svg>';
function installManagementBell(){
 if(!managementBellAllowed()){document.getElementById('management-bell-wrap')?.remove();return;}
 const top=document.querySelector('.topbar');if(!top||document.getElementById('management-bell-wrap'))return;
 const wrap=document.createElement('div');wrap.id='management-bell-wrap';wrap.innerHTML='<button id="management-bell" type="button" class="outline" aria-label="Notificaciones" aria-expanded="false" aria-controls="management-bell-panel">'+managementBellIcon+'<span id="management-bell-count" hidden></span></button><section id="management-bell-panel" hidden aria-label="Notificaciones de gestión"><header><strong>Notificaciones</strong><button type="button" class="outline small" data-bell-all>Marcar todas leídas</button></header><div id="management-bell-list"></div></section>';
 const row=top.querySelector(':scope>.row');if(row)row.prepend(wrap);else top.append(wrap);paintManagementBell();
}
function paintManagementBell(){
 const badge=document.getElementById('management-bell-count'),button=document.getElementById('management-bell');if(!badge||!button)return;
 const unread=Number(managementBellData.pendientes)||0;badge.hidden=unread===0;badge.textContent=unread>99?'99+':String(unread);button.setAttribute('aria-label','Notificaciones: '+unread+' sin leer');
 const list=document.getElementById('management-bell-list');if(!list)return;
 list.innerHTML=managementBellData.rows.map(n=>'<button type="button" class="outline bell-item '+(n.leido_en?'':'bell-unread')+'" data-bell-type="'+esc(n.tipo)+'" data-bell-ref="'+esc(n.referencia)+'"><span class="bell-item-icon">'+(n.tipo!=='PERMISO'?peopleTodayIcon('alert'):peopleTodayIcon('clock'))+'</span><span><strong>'+esc(n.titulo)+'</strong><b>'+esc(n.referencia)+'</b><span>'+esc(n.detalle||'')+'</span><span>'+esc(n.nombre||'')+'</span>'+(n.ultimo_autor?'<span>'+esc(n.ultimo_autor)+'</span>':'')+(n.tipo==='ACTUALIZACION'?'<span>De '+esc(escalationRoleLabel(n.ultimo_rol))+'</span>':'')+'<small>'+esc(fmt(n.creado_en))+'</small></span>'+(n.leido_en?'':'<i aria-label="Sin leer"></i>')+'</button>').join('')||'<p class="bell-empty">No tienes notificaciones.</p>';
}
async function loadManagementBell(op='listar',notice=null){
 if(!managementBellAllowed()||!token||document.hidden)return;
 if(managementBellBusy&&op==='listar'){managementBellDirty=true;return;}
 if(op==='listar')managementBellBusy=true;const session=token;
 try{const result=await managementRequest('managementNotifications',{op,type:notice?.tipo,ref:notice?.referencia});if(session!==token||!managementBellAllowed())return;
  const fresh=(result.rows||[]).filter(n=>!n.leido_en&&!managementBellSeen.has(n.tipo+'|'+n.referencia+'|'+n.creado_en));
  if(managementBellBooted&&fresh.some(n=>!n.leido_en)){dsvNoticeAlert(fresh);}if(managementBellBooted&&fresh.some(n=>!n.leido_en))toast(fresh.length===1?fresh[0].titulo+' · '+fresh[0].referencia:fresh.length+' nuevas notificaciones.');
  managementBellBooted=true;(result.rows||[]).forEach(n=>managementBellSeen.add(n.tipo+'|'+n.referencia+'|'+n.creado_en));managementBellData=result;managementBellLast=Date.now();paintManagementBell();
 }catch(_){/* Retry from the next live event or safety poll. */}
 finally{if(op==='listar'){managementBellBusy=false;if(managementBellDirty){managementBellDirty=false;scheduleManagementBell();}}}
}
function scheduleManagementBell(){if(managementBellTimer||!managementBellAllowed())return;managementBellTimer=setTimeout(()=>{managementBellTimer=null;void loadManagementBell();},Math.max(150,3000-(Date.now()-managementBellLast)));}
const bellInvalidateBefore=uiLiveInvalidate;
uiLiveInvalidate=function(scope){const result=bellInvalidateBefore(scope);if(['incidencia','permiso','cierre'].includes(scope))scheduleManagementBell();return result;};
const bellRenderBefore=render;
render=function(...args){const result=bellRenderBefore(...args);installManagementBell();return result;};
setInterval(()=>{
 if(managementBellSession!==token){managementBellSession=token;managementBellData={pendientes:0,rows:[]};managementBellSeen.clear();managementBellBooted=false;managementBellLast=0;}
 installManagementBell();if(managementBellAllowed()&&!document.hidden&&Date.now()-managementBellLast>(uiLiveJoined?60000:30000))scheduleManagementBell();
},60000);
document.addEventListener('click',event=>{
 const toggle=event.target.closest('#management-bell'),notice=event.target.closest('[data-bell-ref]'),all=event.target.closest('[data-bell-all]'),wrap=document.getElementById('management-bell-wrap'),panel=document.getElementById('management-bell-panel');
 if(toggle){panel.hidden=!panel.hidden;toggle.setAttribute('aria-expanded',String(!panel.hidden));if(!panel.hidden)scheduleManagementBell();return;}
 if(all){void loadManagementBell('leerTodas');return;}
 if(notice){const item=managementBellData.rows.find(n=>n.tipo===notice.dataset.bellType&&n.referencia===notice.dataset.bellRef);if(!item)return;panel.hidden=true;document.getElementById('management-bell')?.setAttribute('aria-expanded','false');
  void openNotification46(item);return;
 }
 if(panel&&!panel.hidden&&wrap&&!wrap.contains(event.target)){panel.hidden=true;document.getElementById('management-bell')?.setAttribute('aria-expanded','false');}
});
document.addEventListener('keydown',event=>{if(event.key==='Escape'){const panel=document.getElementById('management-bell-panel');if(panel&&!panel.hidden){panel.hidden=true;document.getElementById('management-bell')?.setAttribute('aria-expanded','false');}}});
const bellMapStyle=document.createElement('style');bellMapStyle.textContent=`
html.doctor-pearl body #app #content :is(button.attendance-person,button.people-person,button.person-link){background:transparent!important;background-image:none!important;border:0!important;border-radius:0!important;color:var(--ink,#21354d)!important;box-shadow:none!important;text-shadow:none!important;padding:3px 0!important;white-space:normal!important;min-width:0!important;height:auto!important;text-align:left!important;max-width:none!important}
html.doctor-pearl body #app #content :is(button.attendance-person,button.people-person,button.person-link) :is(strong,b){color:var(--ink,#21354d)!important;font-size:13px!important;line-height:1.5;font-weight:600;white-space:normal!important;overflow:visible!important;text-overflow:clip!important}html.doctor-pearl body #app #content :is(button.attendance-person,button.people-person,button.person-link) small{color:var(--muted,#66788e)!important;font-size:11px!important}
.doctor-site-tooltip{padding:11px 14px!important;border:1px solid #d7e1ed!important;border-radius:10px!important;box-shadow:0 5px 18px #102b4524!important;color:#22384e!important;background:#fff!important;white-space:normal!important;max-width:290px}.site-dot-tip{display:grid;gap:5px;line-height:1.4}.site-dot-tip strong{font-size:13px;color:#22384e}.site-dot-tip small{font-size:10px;text-transform:uppercase;color:#67798d}.site-dot-tip span{font-size:12px}.site-dot-coordinates{font-family:monospace;color:#61748b}
#management-bell-wrap{position:relative;align-self:center}html body .topbar #management-bell{position:relative;display:inline-flex;align-items:center;justify-content:center;width:42px;height:42px;padding:9px!important;background:var(--card,#fff)!important;color:var(--text,#2d4b6d)!important;border:1px solid var(--line,#d7e1ec)!important;border-radius:12px!important;box-shadow:none!important}#management-bell-count{position:absolute;top:-5px;right:-5px;padding:2px 5px;min-width:17px;border-radius:20px;background:#b83d55;color:#fff;font-size:10px;font-weight:700;line-height:1.3;border:2px solid var(--card,#fff)}#management-bell-count[hidden],#management-bell-panel[hidden]{display:none!important}#management-bell-panel{position:absolute;top:calc(100% + 12px);right:0;width:min(390px,calc(100vw - 32px));max-height:min(70vh,570px);overflow:auto;background:var(--card,#fff);color:var(--text,#20354c);border:1px solid var(--line,#dce5ef);border-radius:15px;box-shadow:0 16px 50px #142f4930;z-index:2000}#management-bell-panel>header{display:flex;justify-content:space-between;gap:10px;align-items:center;padding:15px;border-bottom:1px solid var(--line,#dce5ef)}#management-bell-panel>header strong{font-size:14px}html body .topbar #management-bell-panel button.bell-item{display:flex;align-items:flex-start;gap:11px;width:100%;text-align:left!important;margin:0!important;border:0!important;border-bottom:1px solid var(--line,#e4eaf1)!important;border-radius:0!important;background:transparent!important;color:var(--text,#20354c)!important;padding:14px 15px!important;box-shadow:none!important;white-space:normal!important}html body .topbar #management-bell-panel button.bell-item:hover{background:var(--soft,#f2f6fa)!important}.bell-item>span:nth-child(2){display:grid;gap:3px;min-width:0}.bell-item :is(strong,b){font-size:12px;font-weight:600;color:inherit!important}.bell-item span span{font-size:12px}.bell-item small{font-size:10px;color:var(--muted,#687b90)!important}.bell-item-icon{color:#376da5;background:#edf3fa;display:grid;place-items:center;padding:8px;border-radius:9px}.bell-item-icon svg{width:17px;height:17px}.bell-item>i{width:7px;height:7px;flex:0 0 7px;border-radius:50%;background:#3478be;margin-left:auto;margin-top:5px}.bell-empty{padding:18px;font-size:12px;color:var(--muted,#687b90)}.active-permission-note{padding:16px;border:1px solid var(--line,#dce5ef);border-radius:12px;margin-bottom:15px}
:is(html.theme-dark,body.hub-dark) :is(#management-bell-panel,.doctor-site-tooltip){background:#000!important;border-color:#46505e!important;color:#f0f4f8!important}:is(html.theme-dark,body.hub-dark) .site-dot-tip strong{color:#f0f4f8}:is(html.theme-dark,body.hub-dark) #app #content :is(button.attendance-person,button.people-person,button.person-link){color:#f0f4f8!important}
`;document.head.append(bellMapStyle);
installManagementBell();


const pendingCancelIds=new Set();
function pendingCanCancel(entry,now=Date.now()){return entry.action==='permission'&&Number.isFinite(Number(entry.created))&&now-Number(entry.created)>=300000;}
const pendingStoreBefore=directStore;
directStore=function(op,value){if(op==='put'&&pendingCancelIds.has(value?.id))return Promise.resolve();return pendingStoreBefore(op,value);};
const pendingFlushBefore=directFlush;
window.removeEventListener('online',pendingFlushBefore);
directFlush=async function(){
 if(directSyncing||!navigator.onLine||!state?.user||!token)return;directSyncing=true;
 try{const items=await directPending();await directBanner();
  for(const entry of items){
   if(entry.owner!==state?.user?.id||!token)break;if(pendingCancelIds.has(entry.id))continue;
   if(entry.cancelRequested){try{await managementRequest('cancelPending',{requestId:entry.data.requestId});pendingCancelIds.add(entry.id);await directStore('delete',entry.id);}catch(error){entry.error=error.message;entry.status='Cancelación pendiente';await directStore('put',entry);}continue;}
   if(entry.blocked||entry.nextAttempt>Date.now())continue;
   entry.attemptedAt=Date.now();entry.status='Enviando a Supabase…';await directStore('put',entry);
   try{const result=await directApiConfirmed(entry.action,entry.data);if(pendingCancelIds.has(entry.id))continue;
    await directStore('delete',entry.id);readCache.clear();
    if(state?.user?.id===entry.owner){if(entry.action==='permission')state.permissions=[result,...(state.permissions||[]).filter(r=>r.Folio!==result.Folio)];if(departmentDraft?.payload?.requestId===entry.data.requestId)formNotice(departmentDraft,'Incidencia '+(result.Folio_Corto||result.Folio)+' guardada correctamente en Supabase.');toast((entry.action==='permission'?'Permiso '+result.Folio:'Incidencia '+(result.Folio_Corto||result.Folio))+' guardado en Supabase.');}
   }catch(error){if(pendingCancelIds.has(entry.id))continue;entry.error=error.message;entry.blocked=!/red|network|fetch|conexi|temporal|disponible|cambiaron|cambió|sesión|HTTP 5/i.test(error.message);entry.status=entry.blocked?'Requiere revisión':'Pendiente de reintento';entry.nextAttempt=Date.now()+60000;await directStore('put',entry);}
   await directBanner();
  }
 }finally{directSyncing=false;await directBanner().catch(()=>{});}
};
window.addEventListener('online',directFlush);
directViewOutbox=async function(){
 const items=await directPending();showModal('Envíos del dispositivo',items.length?'<p>El envío sólo está confirmado cuando el servidor lo recibe.</p><div class="pending-device-list">'+items.map((r,index)=>'<section class="pending-device-item"><strong>'+esc(r.action==='permission'?'Solicitud de permiso':'Incidencia')+'</strong><span>'+esc(r.status||'Pendiente de envío')+'</span>'+(r.error?'<p class="pending-device-error">'+esc(r.error)+'</p>':'')+'<small>'+esc(new Date(r.created).toLocaleString())+'</small>'+(r.action==='permission'?'<button type="button" class="outline pending-cancel" data-pending-cancel="'+index+'" '+(!pendingCanCancel(r)||directSyncing||r.cancelRequested?'disabled':'')+'>'+ (r.cancelRequested?'Cancelación pendiente':'Eliminar o revocar envío')+'</button><small class="pending-device-help">'+(pendingCanCancel(r)?'Se comprobará si fue recibido antes de retirarlo.':'Disponible cuando se cumplan 5 minutos sin confirmación.')+'</small>':'')+'</section>').join('')+'</div><button id="direct-retry" type="button">Reintentar pendientes</button>':empty('Todos los envíos fueron confirmados.'));
 const retry=document.getElementById('direct-retry');if(retry)retry.onclick=async()=>{for(const r of items){if(r.cancelRequested)continue;r.blocked=false;r.nextAttempt=0;await directStore('put',r);}void directFlush();};
 document.querySelectorAll('[data-pending-cancel]').forEach(button=>button.onclick=()=>{const entry=items[Number(button.dataset.pendingCancel)];if(!entry||!pendingCanCancel(entry)||directSyncing)return;
  showModal('Retirar solicitud sin confirmar','<p>Se retirará este envío del dispositivo. Si el servidor recibió el permiso y sigue pendiente, se revocará. Un permiso ya gestionado requiere revisión de Admin.</p><div class="modal-foot"><button type="button" class="outline" id="pending-cancel-back">Volver</button><button type="button" class="danger" id="pending-cancel-confirm">Eliminar o revocar</button></div>');
  document.getElementById('pending-cancel-back').onclick=directViewOutbox;
  document.getElementById('pending-cancel-confirm').onclick=async function(){
   if(entry.owner!==state?.user?.id||!pendingCanCancel(entry)||directSyncing)return;
   if(!navigator.onLine){toast('Conéctate para comprobar la recepción y cancelar el envío con seguridad.',true);return;}
   this.disabled=true;this.textContent='Comprobando envío…';
   try{const current=(await directPending()).find(r=>r.id===entry.id);if(!current){toast('El envío ya fue confirmado. Revisa tus permisos.');await directViewOutbox();return;}
    current.cancelRequested=true;current.blocked=true;current.status='Cancelación pendiente';await directStore('put',current);
    let status;if(/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(current.data.requestId))status=await managementRequest('cancelPending',{requestId:current.data.requestId});
    pendingCancelIds.add(current.id);await directStore('delete',current.id);readCache.clear();readGeneration++;toast(status?.confirmed?'El permiso '+status.folio+' ya fue recibido y gestionado. Se retiró el aviso local; el permiso conserva su estado.':'Envío retirado. No volverá a reintentarse.');await directBanner();await directViewOutbox();
   }catch(error){toast(error.message,true);await directViewOutbox();}
  };
 });
};
setInterval(()=>{if(document.getElementById('direct-retry')&&document.getElementById('modal')?.open)void directViewOutbox();},60000);

let adminTrashDraft=null,adminTrashSeq=0;
const adminTrashAllowed=()=>state?.user?.role==='admin'&&(!state?.user?.accessRole||state.user.accessRole==='admin');
function installAdminTrashNav(){
 if(!adminTrashAllowed()){document.querySelectorAll('[data-view="adminTrash"]').forEach(n=>n.remove());return;}
 const nav=document.getElementById('nav');if(!nav||nav.querySelector('[data-view="adminTrash"]'))return;
 const group=[...nav.querySelectorAll('details')].find(n=>/administraci/i.test(n.querySelector('summary')?.textContent||''));
 const button=document.createElement('button');button.dataset.cmd='nav';button.dataset.view='adminTrash';button.className=view==='adminTrash'?'active':'';button.innerHTML=peopleTodayIcon('alert')+'<span>Eliminar y recuperar registros</span>';(group||nav).append(button);
}
const trashNavBefore=renderNav;renderNav=function(...args){const result=trashNavBefore(...args);installAdminTrashNav();return result;};
const trashRenderBefore=render;
render=function(...args){
 if(view!=='adminTrash')return trashRenderBefore(...args);
 if(!adminTrashAllowed()){view='home';return trashRenderBefore(...args);}
 stopLive();clearInterval(hubTimer);clearInterval(ownMapTimer);clearRouteMaps();hubEpoch++;viewEpoch++;renderNav();
 document.getElementById('content').innerHTML=header('Eliminar y recuperar registros','Exclusivo de Admin. Se conserva un respaldo y el registro del responsable.')+'<section class="card trash-panel"><h2>Eliminar registros activos</h2><form id="admin-trash-select"><div class="grid"><label>Tipo de registro<select name="entidad"><option value="permisos">Permisos</option><option value="incidencias">Incidencias</option><option value="rutas">Rutas</option></select></label><label>Alcance<select name="scope"><option value="one">Un registro</option><option value="all">Todos los registros de este tipo</option></select></label><label>Folio o ID<input name="referencia" required placeholder="PER-V001-1, FAR123 o ID de ruta"></label></div><button type="submit" class="outline">Revisar antes de eliminar</button></form></section><section class="card trash-panel"><h2>Papelera recuperable</h2><div id="admin-trash-history" role="status">Consultando…</div></section>';void loadAdminTrashHistory();
};
async function loadAdminTrashHistory(){const seq=++adminTrashSeq,session=token;try{const rows=await managementRequest('adminTrash',{op:'listar'});if(seq!==adminTrashSeq||session!==token||view!=='adminTrash')return;document.getElementById('admin-trash-history').innerHTML=hubTable(['Fecha','Tipo','Cantidad','Responsable','Motivo','Acción'],rows.map(r=>'<tr><td>'+esc(fmt(r.eliminado_en))+'</td><td>'+esc(pretty(r.entidad))+'</td><td>'+r.total+'</td><td>'+esc(r.eliminado_por)+'</td><td>'+esc(r.motivo)+'</td><td>'+(r.restaurado_en?'Restaurado '+esc(fmt(r.restaurado_en)):'<button type="button" class="outline small" data-trash-restore="'+esc(r.id)+'">Restaurar</button>')+'</td></tr>'));}catch(error){const box=document.getElementById('admin-trash-history');if(box)box.textContent=error.message;}}
document.addEventListener('change',event=>{const form=event.target.closest('#admin-trash-select');if(form&&event.target.name==='scope'){const one=form.elements.scope.value==='one';form.elements.referencia.required=one;form.elements.referencia.disabled=!one;} });
document.addEventListener('submit',event=>{
 const form=event.target;if(!['admin-trash-select','admin-trash-confirm'].includes(form.id))return;event.preventDefault();event.stopImmediatePropagation();if(!adminTrashAllowed()||!form.reportValidity())return;
 const button=form.querySelector('[type=submit]');if(button.disabled)return;button.disabled=true;
 void(async()=>{try{
  if(form.id==='admin-trash-select'){
   const entidad=form.elements.entidad.value,referencia=form.elements.scope.value==='one'?form.elements.referencia.value.trim():null;
   const result=await managementRequest('adminTrash',{op:'prever',entidad,referencia});if(!result.total){toast('No hay registros con ese folio o alcance.');return;}
   adminTrashDraft={entidad,referencia,esperados:result.total,requestId:crypto.randomUUID()};
   showModal('Confirmar eliminación','<form id="admin-trash-confirm"><p>Vas a retirar <strong>'+result.total+' '+esc(entidad)+'</strong>'+(referencia?' · '+esc(referencia):' de todos los usuarios')+'.</p><p>Se retirarán también sus datos relacionados. Podrás recuperarlos desde la papelera.</p><label>Motivo obligatorio<textarea name="motivo" required minlength="5" maxlength="1500"></textarea></label><label>Escribe ELIMINAR '+esc(entidad.toUpperCase())+'<input name="confirmacion" required autocomplete="off"></label><div class="modal-foot"><button type="button" class="outline" data-cmd="close">Cancelar</button><button type="submit" class="danger">Eliminar '+result.total+' registros</button></div></form>');
  }else{
   const draft=adminTrashDraft;if(!draft)return;await managementRequest('adminTrash',{...draft,op:'eliminar',motivo:form.elements.motivo.value.trim(),confirmacion:form.elements.confirmacion.value});readCache.clear();readGeneration++;delete state.initialOverview;adminTrashDraft=null;closeModal();toast('Registros retirados y respaldados en la papelera.');await loadAdminTrashHistory();
  }
 }catch(error){toast(error.message,true);}finally{if(button.isConnected)button.disabled=false;}})();
},true);
document.addEventListener('click',event=>{const button=event.target.closest('[data-trash-restore]');if(!button||!adminTrashAllowed())return;
 showModal('Restaurar registros','<p>Se recuperarán los registros y sus datos relacionados desde el respaldo.</p><div class="modal-foot"><button type="button" class="outline" data-cmd="close">Cancelar</button><button type="button" id="trash-confirm-restore">Restaurar respaldo</button></div>');
 document.getElementById('trash-confirm-restore').onclick=async function(){this.disabled=true;try{await managementRequest('adminTrash',{op:'restaurar',id:button.dataset.trashRestore});readCache.clear();readGeneration++;closeModal();toast('Respaldo restaurado.');await loadAdminTrashHistory();}catch(error){toast(error.message,true);if(this.isConnected)this.disabled=false;}};
});
const trashUiStyle=document.createElement('style');trashUiStyle.textContent='.pending-device-list{display:grid;gap:12px;margin:18px 0}.pending-device-item{display:grid;gap:9px;padding:17px;border:1px solid var(--line,#dae4ee);border-radius:13px;background:var(--card,#fff);color:var(--ink,#23394f)}.pending-device-item small{color:var(--muted,#697d92);font-size:11px}.pending-device-error{margin:0;font-size:12px;overflow-wrap:anywhere}.pending-device-item .pending-cancel{justify-self:start;color:#aa3f55!important;background:transparent!important;border:1px solid #cc8b9a!important}.pending-cancel:disabled{opacity:.45;cursor:not-allowed}.trash-panel{padding:22px;margin:20px 0;border:1px solid var(--line,#dae4ee);border-top:3px solid #a14e65}.trash-panel h2{font-size:17px;margin:0 0 18px}.trash-panel .table-wrap{overflow:auto}.trash-panel td{max-width:300px;white-space:normal}';document.head.append(trashUiStyle);
installAdminTrashNav();


const recordTrashIcon='<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18M9 6V4h6v2M5 6l1 14h12l1-14M10 10v6M14 10v6"/></svg>';
function recordTrashEntity(table){return table==='Permisos_RRHH'?'permisos':String(table||'').startsWith('Formularios_')||table==='Incidencias_App'?'incidencias':table==='Rutas_Asignadas'?'rutas':null;}
function recordTrashButton(entity,reference,label=''){
 if(!adminTrashAllowed()||!entity||!reference)return '';
 return '<button type="button" class="outline small admin-delete-record" data-admin-delete-entity="'+esc(entity)+'" data-admin-delete-ref="'+esc(reference)+'" title="Eliminar '+esc(reference)+'" aria-label="Eliminar '+esc(reference)+'">'+recordTrashIcon+(label?'<span>'+esc(label)+'</span>':'')+'</button>';
}
const recordPermitActionsBefore=permitActionButtons;
permitActionButtons=function(row){return recordPermitActionsBefore(row)+recordTrashButton('permisos',row.folio);};
function recordTrashControl(control){
 if(control.dataset.permitDetail)return {entity:'permisos',reference:control.dataset.permitDetail};
 if(control.dataset.hub==='permit')return {entity:'permisos',reference:control.dataset.id};
 if(['incident','incident-follow','incident-finish'].includes(control.dataset.hub)||control.dataset.inc==='open')return {entity:'incidencias',reference:control.dataset.id};
 const entity=recordTrashEntity(control.dataset.table);return entity&&control.dataset.id?{entity,reference:control.dataset.id}:null;
}
function decorateRecordTrash(){
 if(!adminTrashAllowed()){document.querySelectorAll('[data-admin-delete-entity],.admin-record-delete-toolbar').forEach(n=>n.remove());return;}
 const controls=document.querySelectorAll('#content [data-permit-detail],#content [data-hub="permit"],#content [data-hub="incident"],#content [data-hub="incident-follow"],#content [data-hub="incident-finish"],#content [data-inc="open"],#content [data-cmd="detail"][data-table],#content [data-cmd="delete"][data-table]');
 for(const control of controls){
  const item=recordTrashControl(control),row=control.closest('tr');if(!item||!row)continue;
  if(item.entity==='incidencias'){row.querySelectorAll('[data-admin-delete-entity="incidencias"]').forEach(button=>button.remove());continue;}
  const old=[...row.querySelectorAll('[data-admin-delete-entity]')].find(n=>n.dataset.adminDeleteEntity===item.entity&&n.dataset.adminDeleteRef===item.reference);if(old)continue;
  const legacy=row.querySelector('[data-cmd="delete"]');if(legacy&&recordTrashEntity(legacy.dataset.table)){legacy.removeAttribute('data-cmd');legacy.dataset.adminDeleteEntity=item.entity;legacy.dataset.adminDeleteRef=item.reference;legacy.className='outline small admin-delete-record';legacy.type='button';legacy.innerHTML=recordTrashIcon;legacy.title='Eliminar '+item.reference;legacy.setAttribute('aria-label','Eliminar '+item.reference);continue;}
  const table=row.closest('table'),head=table?.querySelector('thead tr');if(!head)continue;
  if(!/^acci[oó]n(?:es)?$/i.test(head.lastElementChild?.textContent.trim()||'')){const th=document.createElement('th');th.scope='col';th.textContent='Acciones';head.append(th);}
  let cell=row.lastElementChild;if(row.children.length<head.children.length){cell=document.createElement('td');row.append(cell);}
  cell.querySelectorAll('.tiny.muted').forEach(n=>{if(n.textContent.trim()==='Sin acciones disponibles')n.remove();});
  const actions=cell.querySelector('.permit-queue-actions,.incident-quick-actions')||cell;actions.insertAdjacentHTML('beforeend',recordTrashButton(item.entity,item.reference));
 }
}
function addDetailTrash(entity,reference){
 const body=document.getElementById('modal-body');if(!adminTrashAllowed()||!body||!document.getElementById('modal')?.open)return;
 if(body.querySelector('.admin-record-delete-toolbar')||[...body.querySelectorAll('[data-admin-delete-entity]')].some(n=>n.dataset.adminDeleteEntity===entity&&n.dataset.adminDeleteRef===reference))return;
 const html=recordTrashButton(entity,reference,entity==='permisos'?'Eliminar este permiso':entity==='rutas'?'Eliminar esta ruta':'Eliminar este reporte');
 if(html)body.insertAdjacentHTML('afterbegin','<details class="admin-record-delete-toolbar qa-danger-actions"><summary>Otras acciones de administración</summary>'+html+'</details>');
}
const recordTrashDetailBefore=detail;
detail=async function(table,reference,...args){const session=token,result=await recordTrashDetailBefore(table,reference,...args);if(session===token){const entity=recordTrashEntity(table);if(entity)addDetailTrash(entity,reference);}return result;};
const recordTrashIncidentBefore=openIncident;
openIncident=async function(reference,...args){const session=token,result=await recordTrashIncidentBefore(reference,...args);if(session===token&&incidentDetail?.incident?.ID===reference)addDetailTrash('incidencias',reference);return result;};
const recordTrashModalBefore=showModal;
showModal=function(title,...args){const result=recordTrashModalBefore(title,...args);if(/^PER-[A-Z0-9-]+-\d+$/i.test(String(title)))addDetailTrash('permisos',String(title));return result;};
let inlineTrashOpening=false;
async function openRecordTrash(entity,reference){
 if(!adminTrashAllowed()||inlineTrashOpening||!['permisos','incidencias','rutas'].includes(entity)||!reference)return;
 inlineTrashOpening=true;const session=token;
 try{const result=await managementRequest('adminTrash',{op:'prever',entidad:entity,referencia:reference});if(session!==token||!adminTrashAllowed())return;if(result.total!==1){toast('Este registro ya no está disponible. Actualiza la tabla.',true);return;}
  adminTrashDraft={entidad:entity,referencia:reference,esperados:1,requestId:crypto.randomUUID()};
  showModal('Eliminar '+(entity==='permisos'?'permiso':entity==='incidencias'?'reporte de incidencia':'ruta'),'<form id="admin-trash-confirm"><div class="record-delete-summary">'+recordTrashIcon+'<div><strong>'+esc(reference)+'</strong><p>Se retirará el registro con sus datos relacionados. Podrás recuperarlo desde la papelera de Administración.</p></div></div><label>Motivo obligatorio<textarea name="motivo" required minlength="5" maxlength="1500" placeholder="Explica por qué vas a eliminar este registro."></textarea></label><label>Escribe ELIMINAR '+esc(entity.toUpperCase())+'<input name="confirmacion" required autocomplete="off" placeholder="ELIMINAR '+esc(entity.toUpperCase())+'"></label><div class="modal-foot"><button type="button" class="outline" data-cmd="close">Cancelar</button><button type="submit" class="danger">'+recordTrashIcon+' Eliminar registro</button></div></form>');
 }catch(error){toast(error.message,true);}finally{inlineTrashOpening=false;}
}
const inlineTrashHistoryBefore=loadAdminTrashHistory;
loadAdminTrashHistory=async function(...args){if(view==='adminTrash')return inlineTrashHistoryBefore(...args);if(adminTrashAllowed())render();};
window.addEventListener('click',event=>{
 const button=event.target.closest('[data-admin-delete-entity],[data-cmd="delete"][data-table]');if(!button)return;
 const entity=button.dataset.adminDeleteEntity||recordTrashEntity(button.dataset.table),reference=button.dataset.adminDeleteRef||button.dataset.id;if(!entity)return;
 event.preventDefault();event.stopImmediatePropagation();if(!adminTrashAllowed())return;void openRecordTrash(entity,reference);
},true);
let recordTrashScheduled=false;
new MutationObserver(()=>{if(recordTrashScheduled)return;recordTrashScheduled=true;requestAnimationFrame(()=>{recordTrashScheduled=false;decorateRecordTrash();});}).observe(document.body,{childList:true,subtree:true});
const recordTrashStyle=document.createElement('style');recordTrashStyle.textContent=`
html.doctor-pearl body #app #content button.admin-delete-record,html.doctor-pearl body #modal button.admin-delete-record{display:inline-flex!important;align-items:center;justify-content:center;gap:7px;min-width:35px;min-height:35px;margin:3px 0 3px 7px;padding:8px!important;border:1px solid #d5a5b0!important;border-radius:9px!important;background:#fff5f7!important;color:#a33d55!important;box-shadow:none!important;vertical-align:middle;transition:background .16s,border-color .16s}
html.doctor-pearl body :is(#app #content,#modal) button.admin-delete-record:hover{background:#f8e1e7!important;border-color:#b4566d!important;color:#842c41!important}button.admin-delete-record svg{flex-shrink:0}.admin-record-delete-toolbar{display:flex;justify-content:flex-end;margin:0 0 15px}.record-delete-summary{display:flex;gap:13px;padding:16px;background:var(--card,#fff);border:1px solid var(--line,#dce5ee);border-radius:12px;margin-bottom:18px}.record-delete-summary>svg{width:22px;height:22px;flex:0 0 22px;color:#aa4058}.record-delete-summary p{font-size:12px;line-height:1.6;color:var(--muted,#657a90);margin:5px 0 0}
:is(html.theme-dark,body.hub-dark) #app #content button.admin-delete-record,:is(html.theme-dark,body.hub-dark) #modal button.admin-delete-record{background:#000!important;border-color:#8b5061!important;color:#f0a3b5!important}
@media(prefers-reduced-motion:reduce){button.admin-delete-record{transition:none!important}}
`;document.head.append(recordTrashStyle);decorateRecordTrash();


function isRealAndroidTracking(){return !!window.DoctorAndroid&&typeof window.doctorNative==='function';}
const nativeTrackingViewBefore=trackingView;
trackingView=function(...args){
 if(!isRealAndroidTracking())return nativeTrackingViewBefore(...args);
 return header('Mi tracking','Ubicación durante tu jornada, también con la pantalla bloqueada.')+'<section class="card visitor-tracking"><div class="row between"><h2>Control de ubicación</h2>'+badge(state.track?'ACTIVO':'INACTIVO')+'</div><p id="tracking-status" role="status">Comprobando captura nativa…</p><p id="native-status" class="notice" role="status">Consultando el servicio de ubicación del teléfono…</p><div class="tracking-actions"><button data-cmd="startTrack" '+(state.track?'disabled':'')+'>▶ Iniciar tracking</button><button class="danger" data-cmd="stopTrack" '+(!state.track?'disabled':'')+'>■ Finalizar tracking</button><button class="secondary" data-cmd="resumeTrack" '+(!state.track?'disabled':'')+'>↻ Reanudar captura</button><button class="outline" data-cmd="sync">↑ Sincronizar pendientes</button></div><p class="native-background-explanation">Una vez iniciada la captura nativa, puedes bloquear la pantalla o usar otras aplicaciones. El servicio de Android sigue registrando durante el tracking activo y muestra una notificación permanente.</p><p class="tiny muted">Sin internet, los puntos se guardan en el teléfono y se envían al recuperar la conexión. Conserva la ubicación precisa y la batería sin restricciones.</p>'+(state.track?'<p class="tiny muted">Inicio: '+esc(fmt(state.track.Inicio))+'</p>':'')+'</section>';
};
function nativeTrackingMessage(status,health,track){
 if(!track)return 'Tracking inactivo. Inícialo desde esta pantalla para activar la captura nativa.';
 if(health&&(!health.locationPermission||!health.locationEnabled))return 'Ubicación desactivada o sin permiso preciso. Actívala para continuar el tracking.';
 if(status.pendingClose)return 'Captura detenida; sincronizando los puntos pendientes antes del cierre.';
 if(!status.capturing||status.sessionId!==track.ID)return 'El servicio nativo no está capturando esta sesión. Pulsa Reanudar captura antes de bloquear la pantalla.';
 if(status.error)return 'Captura nativa activa. '+status.error+' Los puntos no confirmados se conservan en el teléfono.';
 return 'GPS nativo activo: puedes bloquear la pantalla o cambiar de aplicación.'+(health&&!health.batteryExempt?' Revisa la batería: Android todavía aplica restricciones a esta app.':'');
}
let nativeTrackingCheckBusy=false;
async function checkNativeTrackingView(){
 if(!isRealAndroidTracking()||!state?.user||!token||view!=='tracking'||document.hidden||nativeTrackingCheckBusy)return;
 nativeTrackingCheckBusy=true;const session=token;
 try{const [status,health]=await Promise.all([window.doctorNative('status'),window.doctorNative('phoneHealth').catch(()=>null)]);
  if(session!==token||view!=='tracking')return;
  const node=document.getElementById('native-status');if(node)node.textContent=nativeTrackingMessage(status,health,state.track)+' '+(Number(status.pending)||0)+' puntos por enviar.'+(status.lastSync?' Último envío: '+hour(new Date(status.lastSync).toISOString())+'.':'');
  const live=document.getElementById('tracking-status');if(live)live.textContent=status.capturing&&status.sessionId===state.track?.ID?'Capturando con el servicio nativo de Android.':'Sin captura nativa confirmada.';
 }catch(error){const node=document.getElementById('native-status');if(node)node.textContent='No se pudo comprobar el servicio nativo: '+error.message;}
 finally{nativeTrackingCheckBusy=false;}
}
const nativeTrackingRenderBefore=render;
render=function(...args){const result=nativeTrackingRenderBefore(...args);if(view==='tracking')void checkNativeTrackingView();return result;};
setInterval(()=>{void checkNativeTrackingView();},60000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)void checkNativeTrackingView();});


managementViews.add('radioMarks');
const radioManager=()=>['admin','gerencia','monitoreo'].includes(state?.user?.accessRole==='gerencia'?'gerencia':state?.user?.role);
const radioSelf=()=>state?.user?.role==='radiologo';
let radioDate='',radioListData=null,radioListSequence=0,radioLoading=false,radioMarkBusy=false,radioRetry=null;
const radioSteps=[['Inicio de jornada','Inicio_Jornada','clock','#326da7'],['Inicio de almuerzo','Inicio_Almuerzo','cup','#a57220'],['Fin de almuerzo','Fin_Almuerzo','cup','#7955a3'],['Fin de jornada','Salida','exit','#16816e']];
function installRadioNav(){
 const nav=document.getElementById('nav');if(!nav||!state?.user)return;
 document.documentElement.classList.toggle('radio-session',radioSelf());
 if(radioSelf()){
  nav.innerHTML='<button type="button" data-cmd="nav" data-view="radioDay" class="active">'+peopleTodayIcon('clock')+'<span>Mi jornada</span></button><button type="button" data-cmd="logout">'+peopleTodayIcon('exit')+'<span>Cerrar sesión</span></button>';return;
 }
 if(!radioManager()||nav.querySelector('[data-view="radioMarks"]'))return;
 const group=document.createElement('details');group.className='nav-fold ordered-module';group.open=true;group.innerHTML='<summary>Radiólogos</summary><button type="button" data-cmd="nav" data-view="radioMarks" class="'+(view==='radioMarks'?'active':'')+'">'+peopleTodayIcon('clock')+'<span>Marcaciones de radiólogos</span></button>';const adminGroup=[...nav.querySelectorAll('details')].find(n=>/administraci/i.test(n.querySelector('summary')?.textContent||''));nav.insertBefore(group,adminGroup||null);
}
const radioNavBefore=renderNav;
renderNav=function(...args){if(radioSelf()){installRadioNav();return;}const result=radioNavBefore(...args);installRadioNav();return result;};
function paintRadioDay(){
 view='radioDay';renderNav();
 document.getElementById('content').innerHTML=header('Mi jornada','Registra tus marcaciones del día.')+'<section class="radio-day-card"><div class="radio-day-heading"><div><small>RADIÓLOGOS</small><h2>'+esc(state.user.name)+'</h2><p>'+esc(state.user.employeeId)+' · '+esc(state.today)+'</p></div>'+badge(state.step===4?'FINALIZADA':state.step===0?'SIN INICIAR':state.step===2?'EN ALMUERZO':'EN JORNADA')+'</div><div class="radio-step-grid">'+radioSteps.map(([label,key,glyph,color],i)=>'<section class="radio-step" style="--radio-tone:'+color+'">'+peopleTodayIcon(glyph)+'<h3>'+label+'</h3><time>'+(state.jornada?.[key]?esc(hour(state.jornada[key])):'Sin marcar')+'</time><button type="button" data-radio-step="'+i+'" '+(state.step!==i||radioMarkBusy?'disabled':'')+'>'+(state.jornada?.[key]?'Registrado':'Marcar '+label.toLowerCase())+'</button></section>').join('')+'</div><p id="radio-mark-status" role="status" class="tiny muted">'+(state.step===4?'Jornada finalizada. Todas las marcaciones quedaron guardadas.':'La fecha y la hora se registran en el servidor al confirmar cada marcación.')+'</p></section>';
}
function radioDuration(j){if(!j?.Salida)return '—';const start=Date.parse(j.Inicio_Jornada),end=Date.parse(j.Salida),a=Date.parse(j.Inicio_Almuerzo),b=Date.parse(j.Fin_Almuerzo);if(!Number.isFinite(start)||!Number.isFinite(end)||end<start||!!j.Inicio_Almuerzo!==!!j.Fin_Almuerzo||Number.isFinite(a)&&(!Number.isFinite(b)||b<a))return 'Por revisar';const n=Math.max(0,Math.round((end-start-(Number.isFinite(a)&&Number.isFinite(b)?b-a:0))/60000));return Math.floor(n/60)+' h '+n%60+' min';}
function paintRadioList(){
 const box=document.getElementById('radio-list-results');if(!box||!radioListData)return;
 const normalize=x=>String(x||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase(),q=normalize(document.getElementById('radio-search')?.value),all=radioListData.rows||[],rows=all.filter(r=>!q||normalize([r.id,r.nombre,...r.sucursales].join(' ')).includes(q));
 const states=[['Sin iniciar',r=>!r.jornada?.Inicio_Jornada,'#795e9c'],['En jornada',r=>r.jornada?.Inicio_Jornada&&!r.jornada?.Salida&&!(r.jornada.Inicio_Almuerzo&&!r.jornada.Fin_Almuerzo),'#326da7'],['En almuerzo',r=>r.jornada?.Inicio_Almuerzo&&!r.jornada?.Fin_Almuerzo&&!r.jornada?.Salida,'#a57220'],['Finalizados',r=>!!r.jornada?.Salida,'#16816e']];
 box.innerHTML='<div class="radio-counters">'+states.map(([label,test,color])=>'<section style="--radio-tone:'+color+'"><span>'+label+'</span><strong>'+rows.filter(test).length+'</strong></section>').join('')+'</div><section class="radio-list-card"><h2>'+peopleTodayIcon('clock')+' Marcaciones · '+esc(radioListData.date)+' <small>'+rows.length+' radiólogos</small></h2><div class="table-wrap radio-table-wrap"><table><thead><tr>'+['ID','Nombre','Sucursal asignada',...radioSteps.map(r=>r[0]),'Tiempo neto','Estado'].map(t=>'<th scope="col">'+esc(t)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr><td>'+esc(r.id)+'</td><td><strong>'+esc(r.nombre)+'</strong></td><td>'+r.sucursales.map(s=>'<span class="radio-site-name">'+esc(s)+'</span>').join('')+'</td>'+radioSteps.map(([,key])=>'<td>'+(r.jornada?.[key]?esc(hour(r.jornada[key])):'<span class="muted">Sin marcar</span>')+'</td>').join('')+'<td>'+esc(radioDuration(r.jornada))+'</td><td>'+badge(r.jornada?.Salida?'FINALIZADA':!r.jornada?.Inicio_Jornada?'SIN INICIAR':r.jornada.Inicio_Almuerzo&&!r.jornada.Fin_Almuerzo?'EN ALMUERZO':'EN JORNADA')+'</td></tr>').join('')+'</tbody></table></div></section>';
}
async function loadRadioList(){
 if(!radioManager()||view!=='radioMarks'||radioLoading||document.hidden)return;
 radioLoading=true;const seq=++radioListSequence,session=token,date=radioDate;
 try{const data=await managementRequest('radioList',{date});if(seq!==radioListSequence||session!==token||view!=='radioMarks'||date!==radioDate)return;radioListData=data;paintRadioList();const status=document.getElementById('radio-list-status');if(status)status.textContent='Actualizado '+hour(new Date().toISOString());}
 catch(error){const status=document.getElementById('radio-list-status');if(status)status.textContent=error.message;}
 finally{radioLoading=false;if(view==='radioMarks'&&date!==radioDate)void loadRadioList();}
}
const radioRenderBefore=render;
render=function(...args){
 if(!radioSelf()&&view!=='radioMarks')return radioRenderBefore(...args);
 if(view==='radioMarks'&&!radioManager()){view='home';return radioRenderBefore(...args);}
 stopLive();clearInterval(hubTimer);clearInterval(ownMapTimer);clearRouteMaps();hubEpoch++;viewEpoch++;
 if(radioSelf()){paintRadioDay();return;}
 renderNav();radioDate=radioDate||state.today;
 document.getElementById('content').innerHTML=header('Marcaciones de radiólogos','Consulta exclusiva de las jornadas del personal de radiología.')+'<section class="radio-list-filters"><label>Fecha<input id="radio-date" type="date" value="'+esc(radioDate)+'" max="'+esc(state.today)+'"></label><label>Buscar radiólogo o sucursal<input id="radio-search" type="search" placeholder="ID, nombre o sucursal"></label><button type="button" class="outline" data-radio-reload>Actualizar</button></section><p id="radio-list-status" class="tiny muted" role="status"></p><div id="radio-list-results"></div>';if(radioListData?.date===radioDate)paintRadioList();void loadRadioList();
};
document.addEventListener('click',event=>{
 const button=event.target.closest('[data-radio-step]');if(button){event.preventDefault();event.stopImmediatePropagation();if(!radioSelf()||radioMarkBusy)return;const step=Number(button.dataset.radioStep);if(step!==state.step)return;
  radioMarkBusy=true;if(!radioRetry||radioRetry.step!==step)radioRetry={step,requestId:crypto.randomUUID()};const session=token;paintRadioDay();
  void(async()=>{try{const next=await managementRequest('radioMark',radioRetry);if(session!==token)return;state={...state,...next};state.clockOffset=Date.parse(next.serverTime)-Date.now();radioRetry=null;toast('Marcación guardada.');}catch(error){toast(error.message,true);try{const next=await managementRequest('radioPanel',{});if(session===token){state={...state,...next};if(next.step!==step)radioRetry=null;}}catch(_){}}finally{radioMarkBusy=false;if(session===token&&radioSelf())paintRadioDay();}})();return;
 }
 if(event.target.closest('[data-radio-reload]'))void loadRadioList();
},true);
document.addEventListener('change',event=>{if(event.target.id==='radio-date'&&radioManager()){radioDate=event.target.value;radioListSequence++;void loadRadioList();}});
document.addEventListener('input',event=>{if(event.target.id==='radio-search')paintRadioList();});
const radioInvalidateBefore=uiLiveInvalidate;
uiLiveInvalidate=function(scope){const result=radioInvalidateBefore(scope);if(scope==='jornada'&&view==='radioMarks')void loadRadioList();return result;};
setInterval(()=>{if(view==='radioMarks'&&radioManager())void loadRadioList();},60000);
const radioOpenUserBefore=openUser;
openUser=function(...args){const result=radioOpenUserBefore(...args);const form=document.getElementById('user-form');if(!form||!adminTrashAllowed())return result;if(![...form.elements.role.options].some(o=>o.value==='radiologo'))form.elements.role.add(new Option('Radiólogo','radiologo'));const existing=(state.users||[]).find(u=>u.ID===form.dataset.id);if(existing?.Role==='radiologo')form.elements.role.value='radiologo';updatePersonalIdInput(form);return result;};
const radioPersonalIdBefore=updatePersonalIdInput;
updatePersonalIdInput=function(form){if(form?.elements.role?.value!=='radiologo')return radioPersonalIdBefore(form);const input=form.elements.personalId,code=input.value.trim().toUpperCase(),duplicate=(state.users||[]).some(u=>u.ID!==form.dataset.id&&String(u.Empleado_ID).toUpperCase()===code);input.setCustomValidity(!/^M\d{3}$/.test(code)||Number(code.slice(1))<1?'Usa el ID de radiología, por ejemplo M001.':duplicate?'Ese ID ya tiene una cuenta.':'');form.elements.username.value=code;const hint=document.getElementById('personal-id-help');if(hint)hint.textContent='Acceso web exclusivo a las cuatro marcaciones de jornada.';};
const radioLogoutBefore=logoutUI;
logoutUI=function(...args){radioListSequence++;radioListData=null;radioDate='';radioRetry=null;document.documentElement.classList.remove('radio-session');return radioLogoutBefore(...args);};
const radioStyle=document.createElement('style');radioStyle.textContent=`
.radio-day-card,.radio-list-card{border:1px solid var(--line,#dae4ef);border-radius:16px;background:var(--card,#fff);overflow:hidden;margin:20px 0}.radio-day-card{padding:24px}.radio-day-heading{display:flex;justify-content:space-between;gap:16px;align-items:center;margin-bottom:22px}.radio-day-heading small{letter-spacing:.14em;font-size:10px;color:var(--muted)}.radio-day-heading h2{font-size:21px;margin:8px 0}.radio-day-heading p{font-size:12px;color:var(--muted)}.radio-step-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:15px}.radio-step{padding:19px 16px;border:1px solid var(--line,#dce5ee);border-top:4px solid var(--radio-tone);border-radius:13px;background:var(--card,#fff)}.radio-step>svg{width:24px;height:24px;color:var(--radio-tone)}.radio-step h3{font-size:14px;margin:14px 0 10px}.radio-step time{display:block;color:var(--muted);font-size:13px;min-height:30px}.radio-step button{width:100%;font-size:12px;background:var(--radio-tone)!important;color:#fff!important}.radio-list-filters{display:flex;gap:15px;flex-wrap:wrap;align-items:end;padding:20px;border:1px solid var(--line);border-radius:14px;background:var(--card,#fff)}.radio-list-filters label{flex:1;min-width:180px}.radio-counters{display:grid;grid-template-columns:repeat(4,1fr);gap:14px;margin:20px 0}.radio-counters section{border:1px solid var(--line);border-left:4px solid var(--radio-tone);border-radius:12px;padding:17px;background:var(--card,#fff)}.radio-counters span{display:block;font-size:12px;color:var(--muted)}.radio-counters strong{display:block;color:var(--radio-tone);font-size:27px;margin-top:6px}.radio-list-card>h2{display:flex;align-items:center;gap:10px;padding:16px 20px;margin:0;background:#326da7;color:#fff;font-size:15px}.radio-list-card h2 svg{width:19px;height:19px}.radio-list-card h2 small{margin-left:auto;font-size:12px;font-weight:400}.radio-table-wrap{max-height:65vh;overflow:auto}.radio-table-wrap table{min-width:1250px;width:100%;table-layout:auto!important}.radio-table-wrap :is(td,th){padding:13px 16px}.radio-table-wrap th{position:sticky;top:0;z-index:1;background:var(--soft,#f0f4f9);font-size:10px}.radio-table-wrap td{font-size:12px;white-space:nowrap}.radio-site-name{display:block;white-space:normal;min-width:180px;max-width:270px;line-height:1.5}.radio-session .topbar [data-cmd=password]{display:none!important}.radio-session .sidebar-foot{display:none!important}:is(html.theme-dark,body.hub-dark) :is(.radio-day-card,.radio-step,.radio-list-card,.radio-list-filters,.radio-counters section,.radio-table-wrap th){background:#000!important;border-color:#414b58}
@media(max-width:900px){.radio-step-grid,.radio-counters{grid-template-columns:repeat(2,minmax(0,1fr))}}@media(max-width:480px){.radio-day-card{padding:17px}.radio-step-grid{grid-template-columns:1fr}.radio-day-heading{align-items:flex-start}.radio-counters{grid-template-columns:repeat(2,1fr)}}
`;document.head.append(radioStyle);
installRadioNav();


// The native bridge does not use window.fetch. Bind that transport too.
if(window.doctorNative&&window.DoctorAndroid?.deviceId){
 const nativeDeviceBefore=window.doctorNative;
 window.doctorNative=function(method,data){
  if(method==='rpc'&&data?.name==='api'&&data.args?.[1]==='doctorV2Pilot'){
   const args=data.args.slice(),pilot={...args[2]};
   pilot.data={...pilot.data,client:'APK',deviceId:String(window.DoctorAndroid.deviceId())};args[2]=pilot;data={...data,args};
  }
  return nativeDeviceBefore.call(this,method,data);
 };
}
// Share only identical in-flight reads. No stale cache and no mutation deduplication.
const fastManagementBefore=managementRequest,fastManagementPending=new Map();
const fastManagementReads=new Set(['radioList','permissionQueue','attendanceDay','resumenJornadas','hubMap','hubTrack','hubMonitor','hubOverview']);
managementRequest=function(action,data={}){
 if(!fastManagementReads.has(action))return fastManagementBefore(action,data);
 const key=token+'|'+action+'|'+JSON.stringify(data);if(fastManagementPending.has(key))return fastManagementPending.get(key);
 const promise=fastManagementBefore(action,data).finally(()=>fastManagementPending.delete(key));fastManagementPending.set(key,promise);return promise;
};
// Paint the latest real measurement; the previous anchor could mask a correction.
if(typeof gpsMapPaintBefore==='function'){
 let accuracyMap=null,accuracyLayer=null;
 hubPaintMap=function(...args){
  const result=gpsMapPaintBefore(...args);
  paintCatalogSitesOnMap();
  if(!hubMap||!window.L)return result;
  if(accuracyMap!==hubMap){accuracyMap=hubMap;accuracyLayer=L.layerGroup().addTo(hubMap);}
  accuracyLayer.clearLayers();
  for(const person of hubData?.people||[]){
   const p=person.point;if(!p||person.pointSource!=='gps')continue;
   const pos=[+p.Latitud,+p.Longitud],radius=+p.Precision_Mts;if(!pos.every(Number.isFinite)||!Number.isFinite(radius)||radius<=0)continue;
   L.circle(pos,{radius,color:'#3274bc',weight:1,fillColor:'#3274bc',fillOpacity:.09,interactive:false}).addTo(accuracyLayer);
  }
  return result;
 };
}
if(window.doctorNative&&typeof homeView==='function'){
 const nativeHomeBefore=homeView;
 homeView=function(...args){return nativeHomeBefore(...args).replace('Captura con la app abierta','Captura nativa del teléfono');};
}


const accountRolePrefixes={visitador:'V',supervisor:'S',monitoreo:'MON',admin:'A',gerencia:'G',radiologo:'M'};
uiNextPersonalId=function(role){const prefix=accountRolePrefixes[role];if(!prefix)return '';let n=0;for(const value of [...(state.employees||[]).map(e=>e.Empleado_ID),...(state.users||[]).map(u=>u.Empleado_ID)]){const m=String(value||'').match(new RegExp('^'+prefix+'([0-9]+)$'));if(m)n=Math.max(n,Number(m[1]));}return prefix+String(n+1).padStart(role==='supervisor'?2:3,'0');};
const manualIdRules45={visitador:{prefix:'V',digits:3},supervisor:{prefix:'S',digits:2},monitoreo:{prefix:'MON',digits:3},admin:{prefix:'A',digits:3},gerencia:{prefix:'G',digits:3},radiologo:{prefix:'M',digits:3},gerente_incidencias:{prefix:'GI',digits:3}};
updatePersonalIdInput=function(form){
 if(!form?.elements.personalId)return;
 const input=form.elements.personalId,editing=!!form.dataset.id,role=form.elements.role.value,rule=manualIdRules45[role];
 input.disabled=false;input.readOnly=editing;input.required=!editing;input.maxLength=32;input.setCustomValidity('');input.removeAttribute('pattern');
 let flag=form.elements.autoId;if(!flag){flag=document.createElement('input');flag.type='hidden';flag.name='autoId';form.append(flag);}flag.value='';
 if(editing){input.value=input.dataset.original||input.value;input.setAttribute('aria-invalid','false');}
 else{
  const changed=input.dataset.idRole45!==role,previous=input.dataset.idSuggested45;
  if(changed&&(!input.value.trim()||input.value===previous)){
   if(rule){accountRolePrefixes[role]=rule.prefix;input.value=uiNextPersonalId(role);}else input.value='';
   input.dataset.idSuggested45=input.value;
  }
  input.dataset.idRole45=role;input.value=input.value.trim().toUpperCase();
  const code=input.value,pattern=rule?new RegExp('^'+rule.prefix+'[0-9]{'+rule.digits+',}$'):null;
  const duplicate=[...(state.employees||[]).map(p=>p.Empleado_ID),...(state.users||[]).map(p=>p.Empleado_ID)].some(id=>String(id||'').trim().toUpperCase()===code);
  const error=!code?'Escribe el ID del nuevo usuario.':!pattern?.test(code)||Number(code.slice(rule.prefix.length))<1?'Usa un ID de '+(rule?.prefix||'este rol')+' seguido de al menos '+(rule?.digits||3)+' dígitos.':duplicate?'Ya existe un usuario con el ID '+code+'. Usa otro ID o abre su ficha.':'';
  input.setCustomValidity(error);input.setAttribute('aria-invalid',String(!!error));
  if(form.elements.username)form.elements.username.value=code;
 }
 const hint=document.getElementById('personal-id-help');if(hint){hint.classList.toggle('id-error',!!input.validationMessage);hint.textContent=editing?'ID permanente de la persona. Su historial se conserva.':input.validationMessage||'Puedes editar este ID para usar un número disponible. No se cambiará automáticamente al guardar.';}
};

const autoRoleOpenBefore=openUser;
openUser=function(...args){const result=autoRoleOpenBefore(...args);const form=document.getElementById('user-form');if(form)updatePersonalIdInput(form);return result;};
function incidentIdentityAudit(){
 const audit=incidentDetail?.audit,body=document.getElementById('modal-body');if(!audit||!body||!document.getElementById('modal')?.open)return;
 body.querySelector('[data-identity-audit]')?.remove();const box=document.createElement('section');box.dataset.identityAudit='1';box.className='card incident-identity-audit';
 const row=x=>'<div><strong>'+esc(x.id||'Sin ID')+' · '+esc(x.nombre||'Sin nombre')+'</strong><small>'+esc(fmt(x.fecha))+'</small></div>';
 box.innerHTML='<h3>'+peopleTodayIcon('user')+' Registro de atención</h3><h4>Visto por</h4>'+(audit.vistas||[]).map(row).join('')+'<h4>Finalizado por</h4>'+((audit.finalizaciones||[]).map(row).join('')||'<p class="muted">Aún no finalizada.</p>');
 const history=body.querySelector('.incident-conversation,.incident-right,.incident-workspace');(history||body).append(box);
}
const identityOpenBefore=openIncident;openIncident=async function(...args){const session=token,result=await identityOpenBefore(...args);if(session===token)incidentIdentityAudit();return result;};
const identityStyle=document.createElement('style');identityStyle.textContent='.incident-identity-audit{padding:17px;border:1px solid var(--line);border-radius:13px;margin-top:14px}.incident-identity-audit h3{display:flex;gap:9px;align-items:center;font-size:15px}.incident-identity-audit h3 svg{width:18px;height:18px;color:#326da7}.incident-identity-audit h4{font-size:12px;margin:16px 0 8px}.incident-identity-audit>div{padding:8px 0;border-bottom:1px solid var(--line);font-size:12px}.incident-identity-audit small{display:block;color:var(--muted);margin-top:4px}';document.head.append(identityStyle);


const completeMonitor=()=>state?.user?.role==='monitoreo';
const monitorModuleMenus=[
 ['Operaciones',[['ejecutivo','Tablero ejecutivo','chart'],['operaciones','Asistente IA y operaciones','file'],['planificador','Planificación IA','route']]],
 ['Monitoreo',[['hubHome','Tablero general','chart'],['incidencias','Mesa de incidencias','file'],['hubHistory','Historial de incidencias','clock'],['hubAnalytics','Analítica y reportes','chart']]],
 ['Personal en campo',[['hubPeople','Personal hoy','user'],['hubMap','Mapa del personal','pin'],['hubTrack','Tracking y ruta asignada','route'],['staffHistory','Historial del personal','clock'],['rutas','Cargar ruta','route'],['fieldReport','Reportes del personal','chart']]],
 ['Recursos humanos',[['hubMarks','Marcaciones','clock'],['hubPermits','Permisos','file'],['horasJornada','Horas por jornada','clock']]],
 ['Radiólogos',[['radioMarks','Marcaciones de radiólogos','clock']]]
];
const monitorNavBefore=renderNav;
renderNav=function(...args){const result=monitorNavBefore(...args);if(!completeMonitor())return result;const nav=document.getElementById('nav');if(!nav)return result;
 const foot=nav.querySelector('.ordered-footer')||orderedFooter(false);nav.replaceChildren();
 for(const [title,items]of monitorModuleMenus){const group=document.createElement('details');group.className='nav-fold ordered-module';group.open=true;group.innerHTML='<summary>'+esc(title)+'</summary>'+items.map(([id,label,glyph])=>'<button type="button" data-cmd="nav" data-view="'+id+'" class="'+(view===id?'active':'')+'" '+(view===id?'aria-current="page"':'')+'>'+peopleTodayIcon(glyph)+'<span>'+esc(label)+'</span></button>').join('');nav.append(group);}
 nav.append(foot);const rail=document.getElementById('doctor-rail-nav');if(rail){rail.replaceChildren();for(const b of nav.querySelectorAll('[data-view]')){const copy=b.cloneNode(true);copy.title=b.textContent.trim();copy.setAttribute('aria-label',copy.title);copy.querySelector('span')?.remove();rail.append(copy);}rail.append(orderedFooter(true));}return result;
};
// These globally declared legacy renderers contain presentation-only role gates.
function expandMonitorPresentation(fn){return new Function('return ('+fn.toString().replaceAll("state.user.role==='admin'","['admin','monitoreo'].includes(state.user.role)").replaceAll("state?.user.role!=='admin'","!['admin','monitoreo'].includes(state?.user.role)")+')')();}
opLoad=expandMonitorPresentation(opLoad);opPaint=expandMonitorPresentation(opPaint);axLoad=expandMonitorPresentation(axLoad);
let monitorPlanningLoad=null;
const monitorRenderBefore=render;
render=function(...args){
 if(!completeMonitor())return monitorRenderBefore(...args);
 const own=['hubPeople','hubMarks','hubMap','hubTrack','staffHistory','rutas','ejecutivo','operaciones','planificador'];if(!own.includes(view))return monitorRenderBefore(...args);
 stopLive();clearInterval(hubTimer);clearInterval(ownMapTimer);clearRouteMaps();hubEpoch++;viewEpoch++;renderNav();
 if(view==='planificador'){
  document.getElementById('content').innerHTML=header('Planificación IA','Preparando módulo…');
  if(!monitorPlanningLoad)monitorPlanningLoad=new Promise((resolve,reject)=>{const script=document.createElement('script');script.src='vendor/doctor/planner.js?v=p4';script.crossOrigin='anonymous';script.onload=resolve;script.onerror=()=>{monitorPlanningLoad=null;reject(Error('No se pudo cargar Planificación IA'));};document.head.append(script);});monitorPlanningLoad.then(()=>{if(view==='planificador')render();}).catch(e=>toast(e.message,true));return;
 }
 if(view==='staffHistory'){document.getElementById('content').innerHTML=staffHistoryView();renderHistoryOptions();void loadStaffHistory().catch(e=>toast(e.message,true));return;}
 if(view==='rutas'){document.getElementById('content').innerHTML=routesView();void loadRouteHistory().catch(e=>toast(e.message,true));return;}
 if(view==='ejecutivo'){document.getElementById('content').innerHTML=header('Inteligencia de gestión','Indicadores, producción y evidencia')+'<div id="ax-root"></div>';axFilters=axFilters||{from:state.today.slice(0,8)+'01',to:state.today,department:'ALL',area:'ALL',branchKey:'',employeeId:'',supervisorId:'',basis:'all',compareFrom:'',compareTo:'',intervention:''};axPaint();void axLoad().catch(e=>toast(e.message,true));return;}
 if(view==='operaciones'){opSeq++;document.getElementById('content').innerHTML=header('Asistente de Doctor SV Campo','Operaciones')+'<div id="op-root">Cargando…</div>';void opLoad().catch(e=>toast(e.message,true));return;}
 const titles={hubPeople:'Personal hoy',hubMarks:'Marcaciones',hubMap:'Mapa del personal',hubTrack:'Tracking y ruta asignada'};
 document.getElementById('content').innerHTML=header(titles[view],'Información del servidor · Doctor SV')+'<div id="hub-status" role="status"></div><div id="hub-content"></div>';void hubLoad();hubTimer=setInterval(()=>{if(state&&!document.hidden&&!document.getElementById('modal')?.open&&!document.activeElement?.matches('input,select,textarea'))hubLoad(true);},60000);
};


// Include current and inactive personnel without guessing links by name.
renderHistoryOptions=function(query=''){
 const box=document.getElementById('history-options');if(!box)return;
 const norm=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase(),q=norm(query);
 const rows=[...(state.employees||[])].filter(e=>norm([e.Empleado_ID,e.Nombre,e.Rol_App,e.Cargo].join(' ')).includes(q)).sort((a,b)=>String(a.Empleado_ID).localeCompare(String(b.Empleado_ID),undefined,{numeric:true}));
 box.innerHTML=rows.map(e=>'<button type="button" class="staff-option '+(historyPerson===String(e.Empleado_ID)?'selected':'')+'" data-cmd="selectHistory" data-employee="'+esc(e.Empleado_ID)+'">'+peopleTodayIcon('user')+'<span>'+esc(e.Empleado_ID+' · '+e.Nombre+' · '+(e.Rol_App||e.Cargo||'personal'))+'</span></button>').join('')||empty('No hay personal con esa búsqueda.');
};
let staffHistoryRequest=0;
loadStaffHistory=async function(page=0){
 if(!historyPerson)return;const seq=++staffHistoryRequest,session=token,person=historyPerson,epoch=viewEpoch,box=document.getElementById('history-results');if(!box)return;
 box.innerHTML='<section class="card" role="status">Consultando fechas de '+esc(personById(person))+'…</section>';
 try{const r=await api('staffHistory',{employeeId:person,page});if(seq!==staffHistoryRequest||session!==token||epoch!==viewEpoch||person!==historyPerson)return;
  historyPage=r.page;historyTotal=r.total;
  box.innerHTML='<section class="card"><h2>'+esc(personById(person))+'</h2><p>'+r.total+' fechas con actividad · página '+(r.page+1)+'</p><div class="history-dates">'+((r.dates||[]).map(d=>'<button class="history-date" data-cmd="historyDay" data-date="'+esc(d)+'">'+peopleTodayIcon('clock')+'<strong>'+esc(fmt(d))+'</strong><span>Abrir jornada →</span></button>').join('')||empty('Sin registros históricos para esta persona.'))+'</div><div class="row"><button class="outline" data-cmd="historyPrevious" '+(!r.page?'disabled':'')+'>Anterior</button><button class="outline" data-cmd="historyNext" '+((r.page+1)*40>=r.total?'disabled':'')+'>Siguiente</button></div></section>';
 }catch(error){if(seq!==staffHistoryRequest||session!==token||person!==historyPerson||epoch!==viewEpoch)return;box.innerHTML='<section class="card"><p role="alert">'+esc(error.message)+'</p><button class="outline" data-history-retry>Reintentar consulta</button></section>';}
};
document.addEventListener('click',event=>{if(event.target.closest('[data-history-retry]'))void loadStaffHistory(historyPage);});


// Escalations share the original incident and its server-side conversation.
managementViews.add('escalados');
const escalationRole=()=>state?.user?.accessRole==='gerencia'?'gerencia':state?.user?.role;
const escalationStaff=()=>['admin','monitoreo','gerencia','gerente_incidencias'].includes(escalationRole());
const escalationRequest=data=>managementRequest('incidentEscalation',data);
let escalationRows=new Map(),escalationFilters={query:'',estado:'',page:0},escalationSeq=0,escalationBusy=false,escalationSession='',escalationLast=0,escalationModalId='',escalationModalSeq=0;
function installEscalationNav(){
 if(!escalationStaff())return;const nav=document.getElementById('nav');if(!nav)return;
 let button=nav.querySelector('[data-view="escalados"]');
 if(!button){button=document.createElement('button');button.type='button';button.dataset.cmd='nav';button.dataset.view='escalados';button.innerHTML=peopleTodayIcon('alert')+'<span>Incidencias escaladas</span>';const group=[...nav.querySelectorAll('details')].find(g=>/monitoreo/i.test(g.querySelector('summary')?.textContent||''));if(group)group.append(button);else nav.insertBefore(button,nav.querySelector('.ordered-footer'));}
 button.classList.toggle('active',view==='escalados');if(view==='escalados')button.setAttribute('aria-current','page');else button.removeAttribute('aria-current');
 const rail=document.getElementById('doctor-rail-nav');if(rail&&!rail.querySelector('[data-view="escalados"]')){const copy=button.cloneNode(true);copy.title='Incidencias escaladas';copy.setAttribute('aria-label',copy.title);copy.querySelector('span')?.remove();rail.insertBefore(copy,rail.querySelector('.ordered-footer'));}
}
const escalationNavBefore=renderNav;renderNav=function(...args){const r=escalationNavBefore(...args);installEscalationNav();return r;};
function escalationService(id){return serviceRegistryList().find(s=>s.id===id)||{nombre:pretty(id),color:'#3472b6'};}
function escalationRoleLabel(role){return {admin:'Admin',monitoreo:'Monitoreo',gerencia:'Gerencia',visitador:'Visitador',supervisor:'Supervisor'}[role]||role||'Personal';}
function escalationBadge(r){return '<span class="escalation-update '+(r.sin_leer?'unread':'')+'">'+peopleTodayIcon(r.sin_leer?'alert':'check')+(r.sin_leer?esc(r.sin_leer)+' sin leer · ':'')+esc(escalationRoleLabel(r.ultimo_rol))+'</span>';}
function decorateEscalationRows(){
 for(const button of document.querySelectorAll('#content [data-inc="open"],#content [data-hub="incident"]')){
  const r=escalationRows.get(button.dataset.id);let label=button.parentElement.querySelector('[data-escalation-row]');
  let prepare=button.parentElement.querySelector('[data-escalation-prepare]');
  const canEscalate=['admin','monitoreo'].includes(escalationRole())&&!r&&!/\bFinalizado\b/i.test(button.closest('tr')?.textContent||'');
  if(!canEscalate)prepare?.remove();else if(!prepare){prepare=document.createElement('button');prepare.type='button';prepare.className='outline small escalation-prepare';prepare.dataset.escalationPrepare=button.dataset.id;prepare.textContent='Escalar a Gerencia';button.after(prepare);}
  if(!r){label?.remove();continue;}const html='<small>Escalada a Gerencia</small>'+escalationBadge(r);if(!label){label=document.createElement('span');label.dataset.escalationRow='1';label.className='escalation-row-label';button.after(label);}const signature=String(r.sin_leer)+'|'+r.ultimo_rol;if(label.dataset.signature!==signature){label.innerHTML=html;label.dataset.signature=signature;}
 }
}
function paintEscalations(data){
 const box=document.getElementById('escalation-results');if(!box)return;
 const counts=data.conteos||{};document.getElementById('escalation-counts').innerHTML=[['Total escaladas',counts.total,'blue'],['En seguimiento',counts.seguimiento,'amber'],['Con actualizaciones',counts.sinLeer,'violet'],['Finalizadas',counts.finalizados,'green']].map(([label,n,color])=>'<section class="escalation-stat '+color+'"><span>'+esc(label)+'</span><strong>'+Number(n||0)+'</strong></section>').join('');
 box.innerHTML='<div class="table-wrap"><table><thead><tr><th>Ticket / servicio</th><th>Sucursal y personal</th><th>Escalamiento</th><th>Estado</th><th>Actualizaciones</th><th>Seguimiento</th></tr></thead><tbody>'+((data.rows||[]).map(r=>{const s=escalationService(r.servicio),color=/^#[a-f0-9]{6}$/i.test(s.color)?s.color:'#3472b6';return '<tr><td><span class="escalation-service" style="--service:'+color+'">'+managerServiceIcon(r.servicio)+esc(s.nombre)+'</span><strong>'+esc(r.folio)+'</strong></td><td><strong>'+esc(r.sucursal)+'</strong><small>'+esc(r.reportado_por+' · '+r.visitador)+'</small></td><td><strong>'+esc(r.escalado_por+' · '+r.monitor)+'</strong><small>'+esc(fmt(r.escalado_en))+'</small><p>'+esc(r.motivo_escalamiento)+'</p></td><td>'+badge(r.estado==='FINALIZADO'?'Finalizado':'En Seguimiento')+'</td><td>'+escalationBadge(r)+'<small>'+esc(r.ultimo_autor||'')+'</small></td><td><button type="button" class="outline" data-escalation-open="'+esc(r.folio)+'">'+peopleTodayIcon('file')+' Abrir ticket</button></td></tr>';}).join('')||'<tr><td colspan="6" class="escalation-empty">No hay incidencias escaladas para estos filtros.</td></tr>')+'</tbody></table></div><div class="row between"><button class="outline" type="button" data-escalation-page="-1" '+(!data.page?'disabled':'')+'>Anterior</button><small>'+esc(data.total)+' tickets · página '+(data.page+1)+'</small><button class="outline" type="button" data-escalation-page="1" '+((data.page+1)*data.size>=data.total?'disabled':'')+'>Siguiente</button></div>';
 document.getElementById('escalation-status').textContent='Actualizado '+hour(new Date().toISOString());
}
async function loadEscalations(quiet=false){
 if(!token||!['admin','monitoreo','gerencia','gerente_incidencias','visitador','supervisor'].includes(escalationRole())||document.hidden||escalationBusy)return;
 if(escalationSession!==token){escalationSession=token;escalationRows.clear();escalationFilters={query:'',estado:'',page:0};}
 escalationBusy=true;const session=token,seq=++escalationSeq,board=view==='escalados',filters={...(board?escalationFilters:{})};
 const ids=[...new Set([...document.querySelectorAll('#content [data-inc="open"],#content [data-hub="incident"]')].map(b=>b.dataset.id).filter(Boolean))].slice(0,200);
 try{const data=await escalationRequest({op:board?'listar':'avisos',...filters,...(!board&&ids.length?{ids}:{})});if(session!==token||seq!==escalationSeq)return;
  escalationRows=new Map((data.rows||[]).map(r=>[r.folio,r]));escalationLast=Date.now();decorateEscalationRows();if(board&&view==='escalados')paintEscalations(data);
 }catch(error){if(!quiet&&view==='escalados'){const status=document.getElementById('escalation-status');if(status)status.textContent=error.message;}}
 finally{escalationBusy=false;}
}
const escalationRenderBefore=render;
render=function(...args){
 if(view!=='escalados'||!escalationStaff())return escalationRenderBefore(...args);
 stopLive();clearInterval(hubTimer);clearInterval(ownMapTimer);clearRouteMaps();hubEpoch++;viewEpoch++;renderNav();
 document.getElementById('content').innerHTML=header('Incidencias escaladas','Gestión interna de Gerencia y Monitoreo. El personal de campo recibe la resolución.')+'<div id="escalation-counts" class="escalation-counts"></div><section class="card escalation-board"><h2>'+peopleTodayIcon('alert')+' Seguimiento con Gerencia</h2><form id="escalation-filter" class="escalation-filters"><label>Buscar ticket, sucursal o personal<input type="search" name="query" maxlength="120" value="'+esc(escalationFilters.query)+'" placeholder="ID, nombre o ticket"></label><label>Estado<select name="estado"><option value="">Todos</option><option value="EN_SEGUIMIENTO" '+(escalationFilters.estado==='EN_SEGUIMIENTO'?'selected':'')+'>En seguimiento</option><option value="FINALIZADO" '+(escalationFilters.estado==='FINALIZADO'?'selected':'')+'>Finalizado</option></select></label><button type="submit">Buscar</button><button type="button" class="outline" data-escalation-refresh>Actualizar</button></form><p id="escalation-status" role="status">Consultando incidencias…</p><div id="escalation-results"></div></section>';
 void loadEscalations();
};
function escalationMessages(x){return (x.messages||[]).map(m=>'<article class="escalation-message role-'+esc(m.Rol)+'"><header><strong>'+esc(m.Autor||m.Nombre||'Personal')+'</strong><span>'+esc(escalationRoleLabel(m.Rol))+'</span><time>'+esc(fmt(m.Fecha))+'</time></header><small>'+esc(pretty(m.Accion))+'</small><p>'+esc(m.Texto||'')+'</p>'+incidentFileButton(x.incident,m.Archivo_ID,m.Archivo_Nombre)+'</article>').join('')||'<p class="muted">Todavía no hay mensajes.</p>';}
function escalationVisibleMessage(x){return (x.messages||[]).reduce((n,m)=>Math.max(n,Number(String(m.ID).match(/^MSG-(\d+)$/)?.[1]||0)),0);}
async function markEscalationVisible(x){await escalationRequest({op:'leer',id:x.incident.ID,messageId:escalationVisibleMessage(x)});scheduleManagementBell();}
function paintEscalationModal(meta,x){
 const t=x.incident,s=escalationService(t.Area),manager=['admin','monitoreo'].includes(escalationRole()),closed=t.Estado==='Finalizado';
 const fields=incAdminFields(x.form||{});
 showModal(t.ID+' · '+s.nombre,'<div class="escalation-modal-summary">'+badge(t.Estado)+'<h3>'+esc(t.Sucursal)+'</h3><p>'+esc(t.Empleado_ID||'')+' · '+esc(t.Empleado)+'</p><p><strong>Escalado a Gerencia</strong> · '+esc(fmt(meta.fecha))+'</p><p>'+esc(meta.motivo)+'</p></div><div class="escalation-columns"><section class="escalation-pane"><h3>'+peopleTodayIcon('file')+' Incidencia y evidencia</h3><p>'+esc(t.Motivo||'')+'</p><table class="inc-data"><tbody>'+fields.map(f=>'<tr><th>'+esc(f.label)+'</th><td>'+esc(f.value)+'</td></tr>').join('')+'</tbody></table>'+incidentFileButton(t,x.form?.Archivo_ID,x.form?.Archivo_Nombre)+'</section><section class="escalation-pane"><h3>'+peopleTodayIcon('user')+' Conversación y seguimiento</h3><div id="escalation-chat" tabindex="0" aria-label="Conversación compartida">'+escalationMessages(x)+'</div><div id="escalation-compose">'+(closed?'<p class="escalation-closed">Incidencia finalizada. El historial se conserva.</p>':'<form id="inc-message" data-id="'+esc(t.ID)+'"><label>Actualización<textarea name="text" required maxlength="6000" rows="3" placeholder="Escribe el seguimiento de este caso…"></textarea></label><div class="grid"><label>Acción<select name="action"><option value="ACTUALIZAR">Enviar actualización / seguimiento</option>'+(manager?'<option value="FINALIZAR">Finalizar: incidencia solventada</option>':escalationRole()==='gerencia'?'':'<option value="SOLVENTADA">Informar que está solventada</option>')+'</select></label><label>Evidencia<input type="file" name="attachment" accept="image/jpeg,image/png,application/pdf"></label></div><p class="muted">Máximo 20 MB. El monitor mantiene el cierre del caso.</p><button type="submit">Enviar actualización</button></form>')+'</div></section></div>');
 const modal=document.getElementById('modal');modal.classList.add('escalation-modal');modal.style.setProperty('--escalation-service',/^#[a-f0-9]{6}$/i.test(s.color)?s.color:'#3472b6');escalationModalId=t.ID;
 incidentIdentityAudit();
 if(x.form?.Archivo_ID){const pane=modal.querySelector('.escalation-pane');pane?.insertAdjacentHTML('beforeend','<div class="inc-native-preview" role="status">Preparando evidencia…</div>');void incAdminLoadPreview(t.ID,x.form.Archivo_ID,incAdminOpenSeq);}
}
const escalationOpenBefore=openIncident;
openIncident=async function(id,...args){
 if(escalationSession!==token){escalationSession=token;escalationRows.clear();escalationLast=0;}
 const session=token,seq=++escalationModalSeq;escalationModalId='';
 const metaTask=escalationRequest({op:'estado',id}).then(value=>({value}),error=>({error}));
 const result=await escalationOpenBefore(id,...args),outcome=await metaTask;
 if(outcome.error){if(session===token&&seq===escalationModalSeq)toast(outcome.error.message,true);return result;}const meta=outcome.value;
 if(session!==token||seq!==escalationModalSeq||incidentDetail?.incident?.ID!==id||!document.getElementById('modal')?.open)return result;
 if(meta.escalado){if(meta.soloResolucion){paintFieldResolution(incidentDetail);}else{paintEscalationModal(meta,incidentDetail);void markEscalationVisible(incidentDetail).catch(()=>{});}}
 else if(['admin','monitoreo'].includes(escalationRole())&&incidentDetail.incident.Estado!=='Finalizado'){
  const block=document.createElement('section');block.className='escalation-inline';block.innerHTML='<button type="button" class="outline" data-escalation-toggle>'+peopleTodayIcon('alert')+' Escalar a Gerencia</button><form data-escalation-form data-id="'+esc(id)+'" hidden><label>Motivo del escalamiento<textarea name="motivo" required minlength="10" maxlength="2000" rows="3" placeholder="Explica por qué necesita intervención de Gerencia"></textarea></label><button type="submit">Confirmar escalamiento</button></form>';document.getElementById('modal-body').prepend(block);
 }
 void loadEscalations(true);return result;
};
document.getElementById('modal')?.addEventListener('close',()=>{escalationModalId='';escalationModalSeq++;document.getElementById('modal').classList.remove('escalation-modal');});
const escalationShowBefore=showModal;showModal=function(...args){document.getElementById('modal')?.classList.remove('escalation-modal');escalationModalId='';return escalationShowBefore(...args);};
let escalationChatBusy=false;
async function refreshEscalationChat(){
 const id=escalationModalId,session=token,seq=escalationModalSeq;if(!id||document.hidden||escalationChatBusy||busy||!document.getElementById('modal')?.open)return;
 escalationChatBusy=true;
 try{if(typeof readCache!=='undefined')readCache.delete(token+'|incidentDetail|'+JSON.stringify({id}));const x=await api('incidentDetail',{id,conversationOnly:true});if(id!==escalationModalId||session!==token||seq!==escalationModalSeq)return;
  const chat=document.getElementById('escalation-chat');if(!chat)return;const signature=JSON.stringify(x.messages||[]);if(chat.dataset.signature!==signature){const nearBottom=chat.scrollHeight-chat.clientHeight-chat.scrollTop<60;chat.innerHTML=escalationMessages(x);chat.dataset.signature=signature;if(nearBottom)chat.scrollTop=chat.scrollHeight;}
  incidentDetail=x;
  if(x.incident.Estado==='Finalizado'){document.getElementById('escalation-compose').innerHTML='<p class="escalation-closed">Incidencia finalizada. El historial se conserva.</p>';}
  await markEscalationVisible(x);
 }catch(_){/* Retain the current conversation and draft; retry after reconnecting. */}finally{escalationChatBusy=false;}
}
document.addEventListener('click',event=>{
 const open=event.target.closest('[data-escalation-open]'),toggle=event.target.closest('[data-escalation-toggle]'),page=event.target.closest('[data-escalation-page]'),prepare=event.target.closest('[data-escalation-prepare]');
 if(prepare){event.preventDefault();void openIncident(prepare.dataset.escalationPrepare).then(()=>{const f=document.querySelector('[data-escalation-form]');if(f&&f.dataset.id===prepare.dataset.escalationPrepare){f.hidden=false;f.elements.motivo.focus();}});}
 if(open){event.preventDefault();void openIncident(open.dataset.escalationOpen);}
 if(toggle){const f=toggle.closest('section').querySelector('form');f.hidden=!f.hidden;if(!f.hidden)f.elements.motivo.focus();}
 if(page){escalationFilters.page=Math.max(0,escalationFilters.page+Number(page.dataset.escalationPage));void loadEscalations();}
 if(event.target.closest('[data-escalation-refresh]'))void loadEscalations();
});
document.addEventListener('submit',event=>{
 const form=event.target;if(form.id==='escalation-filter'){event.preventDefault();escalationFilters={...Object.fromEntries(new FormData(form)),page:0};void loadEscalations();return;}
 if(!form.matches('[data-escalation-form]'))return;event.preventDefault();event.stopImmediatePropagation();if(!form.reportValidity())return;
 const button=form.querySelector('button');if(button.disabled)return;button.disabled=true;const session=token;form.dataset.requestId||=crypto.randomUUID();
 void (async()=>{try{await escalationRequest({op:'escalar',id:form.dataset.id,motivo:form.elements.motivo.value,requestId:form.dataset.requestId});if(session!==token)return;toast('Incidencia escalada. Gerencia recibió el ticket.');await openIncident(form.dataset.id);await loadEscalations(true);scheduleManagementBell();}catch(error){toast(error.message,true);}finally{button.disabled=false;}})();
},true);
const escalationInvalidateBefore=uiLiveInvalidate;uiLiveInvalidate=function(scope){const r=escalationInvalidateBefore(scope);if(scope==='incidencia'){escalationLast=0;void loadEscalations(true);void refreshEscalationChat();}return r;};
let escalationDecoration=false;new MutationObserver(()=>{if(escalationDecoration)return;escalationDecoration=true;requestAnimationFrame(()=>{escalationDecoration=false;decorateEscalationRows();});}).observe(document.getElementById('content'),{childList:true,subtree:true});
setInterval(()=>{if(escalationSession!==token){escalationSession=token;escalationRows.clear();escalationLast=0;escalationModalId='';escalationFilters={query:'',estado:'',page:0};}if(!document.hidden&&Date.now()-escalationLast>=5000)void loadEscalations(true);void refreshEscalationChat();},60000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden){void loadEscalations(true);void refreshEscalationChat();scheduleManagementBell();}});
const escalationStyle=document.createElement('style');escalationStyle.textContent=`
.escalation-counts{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:14px;margin:20px 0}.escalation-stat{padding:17px 20px;background:#edf4fd;border:1px solid #bed4ed;border-radius:14px;color:#24598b}.escalation-stat strong{display:block;font-size:28px;margin-top:8px}.escalation-stat.amber{background:#fff4df;border-color:#edce99;color:#885d15}.escalation-stat.violet{background:#f0e8fa;border-color:#d7bfee;color:#7446a0}.escalation-stat.green{background:#e4f5ee;border-color:#9bcfbe;color:#15715e}.escalation-board{padding:22px;border-top:3px solid #7c61af}.escalation-board h2{display:flex;gap:10px;align-items:center;font-size:18px}.escalation-board h2 svg{width:21px;height:21px}.escalation-filters{display:grid;grid-template-columns:2fr 1fr auto auto;align-items:end;gap:12px}.escalation-board table{width:100%;min-width:850px}.escalation-board td{vertical-align:top;white-space:normal;font-size:12px}.escalation-board td small{display:block;margin:5px 0;color:var(--muted)}.escalation-board td p{max-width:290px;margin:7px 0;line-height:1.5}.escalation-board td strong{display:block}.escalation-service{display:flex;gap:6px;align-items:center;color:var(--service);font-weight:600;margin-bottom:7px}.escalation-update{display:inline-flex;align-items:center;gap:5px;font-size:11px;line-height:1.5;border-radius:20px;padding:4px 8px;color:#597087;background:#edf2f7}.escalation-update svg{width:13px;height:13px}.escalation-update.unread{background:#eee7fb;color:#7142a3;border:1px solid #d8c3ef}.escalation-row-label{display:grid;gap:4px;margin-top:5px;width:max-content;max-width:210px}.escalation-row-label>small{font-size:10px;color:var(--muted)}.escalation-empty{padding:30px;text-align:center}.escalation-inline{padding:14px;border:1px solid var(--line);border-radius:12px;margin-bottom:16px}.escalation-inline form{margin-top:14px}.escalation-inline form[hidden]{display:none}
#modal.escalation-modal{width:min(1160px,96vw);max-width:1160px}#modal.escalation-modal #modal-head,#modal.escalation-modal .modal-head{background:var(--escalation-service)!important;color:#fff!important}#modal.escalation-modal #modal-title{color:#fff!important}.escalation-modal-summary{padding:0 0 12px}.escalation-modal-summary p{font-size:12px;margin:7px 0}.escalation-columns{display:grid;grid-template-columns:1fr 1.1fr;gap:16px}.escalation-pane{padding:17px;border:1px solid var(--line);border-radius:13px;min-width:0;background:var(--card)}.escalation-pane>h3{display:flex;gap:8px;align-items:center;font-size:14px;margin-top:0}.escalation-pane>h3 svg{width:19px;height:19px}.escalation-pane:first-child{max-height:65vh;overflow:auto}.escalation-pane .inc-data{width:100%;font-size:12px}.escalation-pane .inc-data th{text-align:left;font-weight:600;width:43%}.escalation-pane .inc-data :is(th,td){padding:9px 7px;border-bottom:1px solid var(--line);overflow-wrap:anywhere}.escalation-pane #escalation-chat{max-height:35vh;overflow:auto;overscroll-behavior:contain}.escalation-message{border-left:3px solid #278878;background:var(--soft,#f4f7fb);padding:12px;margin-bottom:10px;border-radius:9px}.escalation-message.role-gerencia{border-color:#8954b5}.escalation-message.role-monitoreo{border-color:#367bbb}.escalation-message header{display:flex;flex-wrap:wrap;gap:6px;font-size:11px}.escalation-message header time{margin-left:auto;color:var(--muted)}.escalation-message>small{font-size:10px;color:var(--muted)}.escalation-message p{white-space:pre-wrap;overflow-wrap:anywhere;font-size:12px;line-height:1.5}.escalation-pane #escalation-compose{padding-top:15px;border-top:1px solid var(--line)}.escalation-pane #escalation-compose label{font-size:12px}.escalation-pane #escalation-compose .muted{font-size:11px}.escalation-closed{font-size:13px;color:#238372}#modal.escalation-modal button{min-height:36px}#modal.escalation-modal .inc-native-preview img{display:block;max-width:100%;max-height:350px;border-radius:10px;margin:10px auto}#modal.escalation-modal .inc-native-download{display:block;margin:10px 0;font-size:12px}
:is(html.theme-dark,body.hub-dark) :is(.escalation-stat,.escalation-pane,.escalation-board,.escalation-update,.escalation-message){background:#000!important;color:#f5f5f5!important;border-color:#454545!important}:is(html.theme-dark,body.hub-dark) .escalation-update.unread{color:#d5b3ff!important;border-color:#9974c0!important}
@media(max-width:800px){.escalation-counts{grid-template-columns:repeat(2,1fr)}.escalation-filters{grid-template-columns:1fr 1fr}.escalation-columns{grid-template-columns:1fr}.escalation-pane:first-child{max-height:35vh}.escalation-pane #escalation-chat{max-height:40vh}}
`;document.head.append(escalationStyle);installEscalationNav();installManagementBell();


// Replies remain visible in the shared ticket; they never create a second incident.
// Use HTTPS for large attachments: installed APK bridges cap JSON messages below 20 MB.
const incidentAttachmentApiBefore=api;
api=function(action,data={},...args){
 if(['incidentUpdate','incidentFile'].includes(action))return managementRequest(action,data).then(result=>{if(action==='incidentUpdate')uiLiveInvalidate('incidencia');return result;});
 return incidentAttachmentApiBefore(action,data,...args);
};
const incidentAttachmentDownloadBefore=incidentDownload;
incidentDownload=async function(id,fileId){
 if(!window.doctorNative)return incidentAttachmentDownloadBefore(id,fileId);
 const session=token,file=await managementRequest('incidentFileLink',{id,fileId});if(session!==token)return;
 showModal('Descargar adjunto','<section class="incident-download-card"><h3>'+esc(file.name)+'</h3><p>Abre el archivo para guardarlo en el teléfono.</p><a class="incident-download-link" target="_blank" rel="noopener noreferrer" href="'+esc(file.url)+'">Descargar archivo</a><button type="button" class="outline" data-attachment-return="'+esc(id)+'">Volver a la incidencia</button></section>');
};
function incidentReplyQuote(m){return m.Respuesta_A?'<blockquote class="incident-reply-quote"><strong>Respuesta a '+esc(escalationRoleLabel(m.Respuesta_Rol))+' · '+esc(m.Respuesta_Autor)+'</strong><p>'+esc(m.Respuesta_Texto)+'</p></blockquote>':'';}
function incidentReplyActions(m){
 if(!/^MSG-[0-9]+$/.test(m.ID)||incidentDetail?.incident?.Estado==='Finalizado')return '';
 return '<div class="incident-reply-actions"><button type="button" class="outline small" data-chat-reply="'+esc(m.ID)+'">↩ Responder a '+esc(escalationRoleLabel(m.Rol))+'</button>'+(['admin','monitoreo'].includes(escalationRole())?'<button type="button" class="outline small incident-resolve" data-chat-resolve="'+esc(m.ID)+'">✓ Responder y finalizar</button>':'')+'</div>';
}
escalationMessages=function(x){return (x.messages||[]).map(m=>'<article class="escalation-message role-'+esc(m.Rol)+'"><header><strong>'+esc(m.Autor||m.Nombre||'Personal')+'</strong><span>'+esc(escalationRoleLabel(m.Rol))+'</span><time>'+esc(fmt(m.Fecha))+'</time></header>'+incidentReplyQuote(m)+'<small>'+esc(pretty(m.Accion))+'</small><p>'+esc(m.Texto||'')+'</p>'+incidentFileButton(x.incident,m.Archivo_ID,m.Archivo_Nombre)+incidentReplyActions(m)+'</article>').join('')||'<p class="muted">Todavía no hay mensajes.</p>';};
function installIncidentReplies(){
 const body=document.getElementById('modal-body'),form=document.getElementById('inc-message');if(!body||!incidentDetail?.incident||!document.getElementById('modal')?.open)return;
 if(!body.querySelector('#escalation-chat')){const entries=[...body.querySelectorAll('.inc-entry,.incident-message')];for(let i=0;i<entries.length;i++){const m=incidentDetail.messages[i];if(!m||entries[i].querySelector('.incident-reply-actions'))continue;entries[i].insertAdjacentHTML('afterbegin',incidentReplyQuote(m));entries[i].insertAdjacentHTML('beforeend',incidentReplyActions(m));}}
 if(!form)return;
 if(!form.elements.replyTo){const field=document.createElement('input');field.type='hidden';field.name='replyTo';form.append(field);}
 if(!form.querySelector('[data-reply-banner]')){const banner=document.createElement('div');banner.className='incident-reply-banner';banner.dataset.replyBanner='1';banner.hidden=true;banner.innerHTML='<span></span><button type="button" class="outline small" data-chat-cancel>Cancelar respuesta</button>';form.prepend(banner);}
 const select=form.elements.action;if(escalationRole()==='gerencia')for(const option of [...select.options])if(option.value!=='ACTUALIZAR')option.remove();
 const last=body.querySelector('.escalation-modal-summary');if(last&&!last.querySelector('[data-live-incident-state]')){const status=document.createElement('span');status.dataset.liveIncidentState='1';status.innerHTML=badge(incidentDetail.incident.Estado);last.prepend(status);}
 updateIncidentSendLabel();
}
function updateIncidentSendLabel(){const form=document.getElementById('inc-message'),button=form?.querySelector('button[type="submit"]');if(button)button.textContent=form.elements.action.value==='FINALIZAR'?'Finalizar y notificar: solventada':form.elements.replyTo?.value?'Enviar respuesta':'Enviar actualización';}
const incidentReplyOpenBefore=openIncident;openIncident=async function(...args){const session=token,result=await incidentReplyOpenBefore(...args);if(session===token)installIncidentReplies();return result;};
document.addEventListener('click',event=>{
 const back=event.target.closest('[data-attachment-return]');if(back){event.preventDefault();void openIncident(back.dataset.attachmentReturn);return;}
 const answer=event.target.closest('[data-chat-reply],[data-chat-resolve]'),cancel=event.target.closest('[data-chat-cancel]');if(!answer&&!cancel)return;
 const form=document.getElementById('inc-message');if(!form)return;event.preventDefault();
 const banner=form.querySelector('[data-reply-banner]');if(cancel){form.elements.replyTo.value='';banner.hidden=true;updateIncidentSendLabel();return;}
 const message=incidentDetail.messages.find(m=>m.ID===(answer.dataset.chatReply||answer.dataset.chatResolve));if(!message)return;
 if(answer.dataset.chatResolve&&!['admin','monitoreo'].includes(escalationRole()))return;
 form.elements.replyTo.value=message.ID;form.elements.action.value=answer.dataset.chatResolve?'FINALIZAR':'ACTUALIZAR';banner.hidden=false;banner.querySelector('span').textContent='Respondiendo a '+escalationRoleLabel(message.Rol)+' · '+(message.Autor||message.Nombre||'Personal')+'. La respuesta se conserva en el chat compartido.';
 if(answer.dataset.chatResolve&&!form.elements.text.value.trim())form.elements.text.value='La incidencia fue solventada. ';
 updateIncidentSendLabel();form.elements.text.focus();form.scrollIntoView({block:'nearest',behavior:window.matchMedia?.('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
});
document.addEventListener('change',event=>{if(event.target.closest('#inc-message')&&event.target.name==='action')updateIncidentSendLabel();});
// The older bundled form reader imposed a 3 MB limit. Keep the server's 20 MB limit in the shared client too.
readFile=async function(form){
 const file=form.querySelector('[type="file"]')?.files[0];if(!file)return null;
 const ext=file.name.split('.').at(-1)?.toLowerCase(),mime=file.type||({pdf:'application/pdf',jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png'}[ext]);
 if(!['application/pdf','image/jpeg','image/png'].includes(mime))throw Error('Adjunta PDF, JPG o PNG.');
 if(file.size>20971520)throw Error('El archivo no debe superar 20 MB.');if(!file.size)throw Error('El archivo está vacío.');
 return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve({name:file.name,mime,base64:String(reader.result).split(',')[1]});reader.onerror=()=>reject(Error('No se pudo leer el archivo. Vuelve a seleccionarlo.'));reader.readAsDataURL(file);});
};
// Window capture runs before the legacy document submit handler, retaining its task/error handling.
window.addEventListener('submit',event=>{
 const form=event.target;if(form.id!=='inc-message')return;event.preventDefault();event.stopImmediatePropagation();if(busy||!form.reportValidity())return;
 void task(async()=>{
  const fields=Object.fromEntries(new FormData(form)),payload={id:form.dataset.id,text:fields.text,action:fields.action,replyTo:fields.replyTo||null,file:await readFile(form),revision:incidentDetail.incident.Revision,publicResolution:fields.publicResolution||null};
  const signature=JSON.stringify(payload);if(!incidentRetry||incidentRetry.signature!==signature)incidentRetry={signature,requestId:crypto.randomUUID()};
  await api('incidentUpdate',{...payload,requestId:incidentRetry.requestId});
  toast(payload.action==='FINALIZAR'?'Incidencia finalizada como solventada. Se notificó a los participantes.':isIncidentManager()?'Actualización enviada a Mesa de Monitoreo. Quedó guardada en el historial.':payload.file?'Actualización y adjunto guardados. Se notificó la actualización.':'Respuesta guardada. Se notificó la actualización.');
  await openIncident(payload.id);
  void Promise.allSettled([view==='hubHome'?hubLoad():Promise.resolve(),view==='incidencias'?loadIncidentList():Promise.resolve(),view==='escalados'?loadEscalations(true):Promise.resolve()]);scheduleManagementBell();
 });
},true);
const incidentReplyRefreshBefore=refreshEscalationChat;refreshEscalationChat=async function(...args){const r=await incidentReplyRefreshBefore(...args);const status=document.querySelector('[data-live-incident-state]');if(status&&incidentDetail?.incident)status.innerHTML=badge(incidentDetail.incident.Estado);if(incidentDetail?.incident?.Estado==='Finalizado')document.querySelectorAll('.incident-reply-actions').forEach(n=>n.remove());return r;};
const incidentReplyStyle=document.createElement('style');incidentReplyStyle.textContent=`
.incident-download-card{display:grid;gap:14px;padding:12px}.incident-download-card h3{overflow-wrap:anywhere}.incident-download-link{display:inline-flex;align-items:center;justify-content:center;padding:12px 18px;border-radius:10px;background:#316ca6;color:#fff!important;text-decoration:none;font-weight:600}
.incident-reply-actions{display:flex;flex-wrap:wrap;gap:7px;margin-top:10px}.incident-reply-actions button{font-size:11px!important;padding:6px 10px!important;min-height:32px!important;background:transparent!important;color:#326fa4!important;border:1px solid #bdd1e5!important;box-shadow:none!important}.incident-reply-actions button.incident-resolve{color:#147863!important;border-color:#96c6b9!important}.incident-reply-quote{margin:9px 0;padding:9px 11px;border:0;border-left:3px solid #9271b7;background:#eee8f744;border-radius:7px;font-size:11px}.incident-reply-quote p{font-size:11px!important;max-height:80px;overflow:auto;margin:4px 0!important}.incident-reply-banner{padding:10px 12px;background:#edf4fb;border:1px solid #c5d8eb;color:#284e76;border-radius:10px;margin-bottom:12px;display:flex;align-items:center;gap:10px;font-size:11px}.incident-reply-banner[hidden]{display:none!important}.incident-reply-banner>span{flex:1}.incident-reply-banner button{white-space:nowrap;font-size:10px!important;padding:5px!important}.incident-attachment-notice{font-size:11px}
:is(html.theme-dark,body.hub-dark) :is(.incident-reply-banner,.incident-reply-quote){background:#000!important;color:#e2e8f0!important;border-color:#52647b!important}:is(html.theme-dark,body.hub-dark) .incident-reply-actions button{color:#a6cfff!important;border-color:#476a8d!important}:is(html.theme-dark,body.hub-dark) .incident-reply-actions button.incident-resolve{color:#8fdbbf!important;border-color:#40836e!important}
`;document.head.append(incidentReplyStyle);


function paintFieldResolution(x){
 const t=x.incident,closed=t.Estado==='Finalizado';
 showModal(t.ID+' · Estado de la incidencia','<section class="field-resolution-card"><h3>'+esc(t.Sucursal)+'</h3><p>'+esc(t.Motivo||'')+'</p><div data-field-resolution="'+esc(t.ID)+'" data-closed="'+(closed?'1':'0')+'">'+badge(t.Estado)+'<h3>'+(closed?'La incidencia fue solventada':'Tu incidencia está en gestión')+'</h3><p>'+(closed?'Monitoreo finalizó el caso.':'Te notificaremos cuando se haya solventado.')+'</p></div>'+incidentFileButton(t,x.form?.Archivo_ID,x.form?.Archivo_Nombre)+'</section>');
 if(closed)void loadManagementBell('leer',{tipo:'ACTUALIZACION',referencia:t.ID});
}
let fieldResolutionBusy=false;
async function refreshFieldResolution(){
 const box=document.querySelector('[data-field-resolution]');if(!box||document.hidden||fieldResolutionBusy||!['visitador','supervisor'].includes(escalationRole()))return;
 fieldResolutionBusy=true;const session=token,id=box.dataset.fieldResolution;
 try{if(typeof readCache!=='undefined')readCache.delete(token+'|incidentDetail|'+JSON.stringify({id}));const x=await api('incidentDetail',{id});if(session!==token||!box.isConnected)return;
  const closed=x.incident.Estado==='Finalizado';paintPublicResolutionComment(box,x);if(box.dataset.closed!==(closed?'1':'0')){box.dataset.closed=closed?'1':'0';box.innerHTML=badge(x.incident.Estado)+'<h3>'+(closed?'La incidencia fue solventada':'Tu incidencia está en gestión')+'</h3><p>'+(closed?'Monitoreo finalizó el caso.':'Te notificaremos cuando se haya solventado.')+'</p>';if(closed){paintPublicResolutionComment(box,x);void loadManagementBell('leer',{tipo:'ACTUALIZACION',referencia:id});}}
 }catch(_){/* Keep the last confirmed state during a network interruption. */}finally{fieldResolutionBusy=false;}
}
setInterval(()=>{void refreshFieldResolution();},60000);
const analyticsRoles=[['','Todos los roles'],['visitador','Visitador'],['supervisor','Supervisor'],['monitoreo','Monitoreo'],['gerencia','Gerencia'],['admin','Administrador'],['radiologo','Radiólogo']];
function analyticsPeopleOptions(role,selected){return '<option value="">Todo el personal</option>'+[...(state.employees||[])].filter(e=>!role||(e.Rol_App||e.Role)===role).sort((a,b)=>String(a.Nombre||'').localeCompare(String(b.Nombre||''),'es')).map(e=>'<option value="'+esc(e.Empleado_ID)+'" '+(String(e.Empleado_ID)===String(selected)?'selected':'')+'>'+esc(e.Nombre+' · '+e.Empleado_ID)+'</option>').join('');}
const privacyFiltersBefore=hubFiltersHTML;
hubFiltersHTML=function(kind,...args){let html=privacyFiltersBefore(kind,...args);if(kind!=='incidents'||view!=='hubAnalytics')return html;
 const extra='<label>Rol del reportante<select name="role" data-analytics-role>'+analyticsRoles.map(([id,name])=>'<option value="'+id+'" '+(hubFilters.role===id?'selected':'')+'>'+name+'</option>').join('')+'</select></label><label>Nombre del personal<select name="employeeId" data-analytics-person>'+analyticsPeopleOptions(hubFilters.role,hubFilters.employeeId)+'</select></label>';
 return html.replace('<button',()=>extra+'<button');
};
document.addEventListener('change',event=>{if(!event.target.matches('[data-analytics-role]'))return;const select=event.target.form?.querySelector('[data-analytics-person]');if(!select)return;const current=select.value;select.innerHTML=analyticsPeopleOptions(event.target.value,current);});
function messageImagePreview(m,ticket){if(!m.Archivo_ID||!(m.Archivo_Mime?.startsWith('image/')||/\.(png|jpe?g)$/i.test(m.Archivo_Nombre||'')))return '';
 return '<figure class="message-image-preview" data-message-preview data-ticket="'+esc(ticket)+'" data-preview-file="'+esc(m.Archivo_ID)+'"><div role="status">Preparando imagen…</div></figure>';
}
let messagePreviewActive=0;const messagePreviewQueue=[],messagePreviewCache=new Map();
async function loadMessagePreview(box){
 if(box.dataset.previewLoading||!box.isConnected)return;box.dataset.previewLoading='1';messagePreviewActive++;const session=token,id=box.dataset.ticket,fileId=box.dataset.previewFile,key=session+'|'+id+'|'+fileId;
 try{let file=messagePreviewCache.get(key);if(!file||file.expires<Date.now()){file={...(await managementRequest('incidentFileLink',{id,fileId,preview:true})),expires:Date.now()+90000};messagePreviewCache.set(key,file);}if(session!==token||!box.isConnected)return;
  if(!['image/png','image/jpeg'].includes(file.mime))throw Error('El archivo no es una imagen');
  const a=document.createElement('a');a.href=file.url;a.target='_blank';a.rel='noopener noreferrer';a.setAttribute('aria-label','Abrir imagen '+file.name);const img=document.createElement('img');img.src=file.url;img.alt=file.name||'Evidencia adjunta';img.loading='lazy';img.addEventListener('error',()=>{box.replaceChildren();const b=document.createElement('button');b.type='button';b.className='outline small';b.textContent='Reintentar vista previa';b.onclick=()=>{delete box.dataset.previewLoading;messagePreviewCache.delete(key);queueMessagePreview(box);};box.append(b);},{once:true});a.append(img);const caption=document.createElement('figcaption');caption.textContent=file.name;box.replaceChildren(a,caption);
 }catch(_){if(box.isConnected&&session===token){box.innerHTML='<button type="button" class="outline small" data-preview-retry>Reintentar vista previa</button>';delete box.dataset.previewLoading;}}
 finally{messagePreviewActive--;drainMessagePreviews();}
}
function drainMessagePreviews(){while(messagePreviewActive<3&&messagePreviewQueue.length){const box=messagePreviewQueue.shift();if(box.isConnected&&!box.dataset.previewLoading)void loadMessagePreview(box);}}
function queueMessagePreview(box){messagePreviewQueue.push(box);drainMessagePreviews();}
const messagePreviewObserver=typeof IntersectionObserver==='function'?new IntersectionObserver(entries=>{for(const entry of entries)if(entry.isIntersecting){messagePreviewObserver.unobserve(entry.target);queueMessagePreview(entry.target);}},{rootMargin:'150px'}):null;
function installMessagePreviews(){
 const body=document.getElementById('modal-body');if(!body||!document.getElementById('modal')?.open||!incidentDetail?.messages)return;
 const cards=body.querySelectorAll('.escalation-message,.inc-entry,.incident-message');cards.forEach((card,index)=>{const m=incidentDetail.messages[index];if(m&&!card.querySelector('[data-message-preview]'))card.insertAdjacentHTML('beforeend',messageImagePreview(m,incidentDetail.incident.ID));});
 for(const box of body.querySelectorAll('[data-message-preview]'))if(!box.dataset.previewObserved){box.dataset.previewObserved='1';if(messagePreviewObserver)messagePreviewObserver.observe(box);else queueMessagePreview(box);}
}
document.addEventListener('click',event=>{const retry=event.target.closest('[data-preview-retry]');if(retry)queueMessagePreview(retry.closest('[data-message-preview]'));});
const privacyOpenBefore=openIncident;openIncident=async function(...args){const session=token,result=await privacyOpenBefore(...args);if(session===token){installMessagePreviews();const form=document.getElementById('inc-message');if(form&&escalationModalId){const note=document.createElement('p');note.className='internal-chat-notice';note.textContent='Conversación interna de Monitoreo y Gerencia. El visitador sólo recibe la resolución del caso.';form.prepend(note);}}return result;};
const privacyChatRefreshBefore=refreshEscalationChat;refreshEscalationChat=async function(...args){const result=await privacyChatRefreshBefore(...args);installMessagePreviews();return result;};
document.getElementById('modal')?.addEventListener('close',()=>{messagePreviewObserver?.disconnect();messagePreviewQueue.length=0;});
const privacyStyle=document.createElement('style');privacyStyle.textContent=`
html.doctor-pearl body #app #content .manager-service-board{min-width:0!important;max-width:100%!important}html.doctor-pearl body #app #content .manager-service-main{min-width:0!important}html.doctor-pearl body #app #content .manager-service-scroll{overflow:auto!important;max-width:100%!important;min-width:0!important}html.doctor-pearl body #app #content .manager-service-scroll table{width:100%!important;min-width:960px!important;table-layout:fixed!important;border-spacing:0 8px!important;font-size:12px!important}html.doctor-pearl body #app #content .manager-service-scroll :is(th,td){white-space:normal!important;overflow-wrap:anywhere!important;word-break:normal!important;line-height:1.5!important;vertical-align:top!important;padding:12px 13px!important;overflow:hidden!important;text-overflow:clip!important}html.doctor-pearl body #app #content .manager-service-scroll th:nth-child(1){width:160px!important}html.doctor-pearl body #app #content .manager-service-scroll th:nth-child(2){width:240px!important}html.doctor-pearl body #app #content .manager-service-scroll th:nth-child(3){width:240px!important}html.doctor-pearl body #app #content .manager-service-scroll th:nth-child(4){width:210px!important}html.doctor-pearl body #app #content .manager-service-scroll th:nth-child(5){width:110px!important}html.doctor-pearl body #app #content .manager-service-scroll button.manager-ticket{display:inline-block!important;max-width:100%!important;min-height:0!important;width:auto!important;background:transparent!important;background-image:none!important;color:var(--manager-service,#3b6ca3)!important;border:0!important;padding:0!important;box-shadow:none!important;white-space:normal!important;line-height:1.5!important;font-size:12px!important;text-align:left!important}html.doctor-pearl body #app #content .manager-service-scroll .badge{white-space:nowrap!important;font-size:10px!important}html.doctor-pearl body #app #content .manager-service-scroll .escalation-row-label{width:auto!important;max-width:100%!important}html.doctor-pearl body #app #content .manager-service-scroll .escalation-update{white-space:normal!important}
#hub-content #hub-filter{grid-template-columns:repeat(auto-fit,minmax(185px,1fr))!important;align-items:end}.message-image-preview{margin:10px 0;padding:8px;border:1px solid var(--line,#d9e3ef);border-radius:12px;min-height:70px;background:var(--card,#fff)}.message-image-preview img{display:block;max-width:100%;width:auto;max-height:290px;object-fit:contain;border-radius:9px;margin:auto}.message-image-preview figcaption{font-size:10px;color:var(--muted);margin-top:7px;overflow-wrap:anywhere}.message-image-preview [role=status]{font-size:11px;color:var(--muted);padding:15px}.internal-chat-notice{padding:10px 12px;border:1px solid #ceb8e8;border-radius:10px;color:#694295;background:#f2ecfa;font-size:11px;line-height:1.5}.field-resolution-card{padding:15px;display:grid;gap:12px}.field-resolution-card [data-field-resolution]{padding:20px;border:1px solid var(--line);border-radius:13px;background:var(--soft)}.field-resolution-card h3{line-height:1.5}
:is(html.theme-dark,body.hub-dark) :is(.message-image-preview,.internal-chat-notice,.field-resolution-card [data-field-resolution]){background:#000!important;border-color:#494949!important;color:#e5e7eb!important}
`;document.head.append(privacyStyle);

const incidentManagerRole='gerente_incidencias';
const isIncidentManager=()=>state?.user?.accessRole===incidentManagerRole||state?.user?.role===incidentManagerRole;
accountRolePrefixes[incidentManagerRole]='GI';
if(typeof analyticsRoles!=='undefined'&&!analyticsRoles.some(r=>r[0]===incidentManagerRole))analyticsRoles.push([incidentManagerRole,'Gerente de Incidencias']);
const incidentManagerRoleLabelBefore=escalationRoleLabel;escalationRoleLabel=function(role){return role===incidentManagerRole?'Gerente de Incidencias':incidentManagerRoleLabelBefore(role);};
const incidentManagerRegistryBefore=serviceRegistryList;serviceRegistryList=function(...args){return isIncidentManager()?(state.incidentManagerServices||state.services||[]):incidentManagerRegistryBefore(...args);};
let incidentManagerSession=isIncidentManager();
const incidentManagerRpcBefore=window.doctorManagementRpc;
window.doctorManagementRpc=async function(name,...args){
 if(name==='api'&&(incidentManagerSession||isIncidentManager())&&!['logout','changePassword'].includes(args[1]))return managementRequest(args[1],args[2]||{});
 const result=await incidentManagerRpcBefore(name,...args);if(name==='iniciarSesion'||name==='api'&&args[1]==='boot')incidentManagerSession=result?.user?.role===incidentManagerRole||result?.user?.accessRole===incidentManagerRole;if(name==='api'&&args[1]==='logout')incidentManagerSession=false;return result;
};
function incidentManagerNav(){
 const nav=document.getElementById('nav');if(!nav)return;
 const items=[['hubHome','Tablero de servicios','chart'],['hubAnalytics','Analítica y reportes','chart'],['escalados','Incidencias escaladas','alert']];
 nav.innerHTML='<details class="nav-fold ordered-module module-current" data-pearl-module="monitoreo" open><summary>Monitoreo</summary>'+items.map(([id,label,glyph])=>'<button type="button" data-cmd="nav" data-view="'+id+'" class="'+(view===id?'active':'')+'" '+(view===id?'aria-current="page"':'')+'>'+peopleTodayIcon(glyph)+'<span>'+label+'</span></button>').join('')+'</details>';
 nav.append(orderedFooter(false));const rail=document.getElementById('doctor-rail-nav');if(rail){rail.replaceChildren();for(const b of nav.querySelectorAll('[data-view]')){const copy=b.cloneNode(true);copy.title=b.textContent.trim();copy.querySelector('span')?.remove();rail.append(copy);}rail.append(orderedFooter(true));}
 const badge=document.getElementById('userrole');if(badge)badge.textContent='Gerente de Incidencias';
 const breadcrumb=document.querySelector('.topbar .desktop-title');if(breadcrumb)breadcrumb.textContent='Monitoreo / '+(items.find(item=>item[0]===view)?.[1]||'Tablero de servicios');
 document.querySelector('#sidebar > .doctor-side-footer')?.remove();
}
const incidentManagerNavBefore=renderNav;renderNav=function(...args){document.body?.classList?.toggle('incident-manager-session',isIncidentManager());if(isIncidentManager())return incidentManagerNav();return incidentManagerNavBefore(...args);};
let incidentManagerLoadSeq=0;
async function loadIncidentManagerBoard(quiet=false){
 if(!isIncidentManager()||!['hubHome','hubAnalytics'].includes(view))return;
 const seq=++incidentManagerLoadSeq,session=token,which=view,root=document.getElementById('hub-content');if(!root)return;
 try{const data=await managementRequest('hubMonitor',which==='hubHome'?{from:state.today,to:state.today,page:0}:{...hubFilters,from:hubFilters.from||state.today.slice(0,8)+'01',to:hubFilters.to||state.today});if(seq!==incidentManagerLoadSeq||session!==token||view!==which||!root.isConnected)return;hubData=data;
  if(which==='hubHome'){
   const rows=[...data.rows],pages=Math.ceil(data.total/data.size);for(let page=1;page<pages;page++){const next=await managementRequest('hubMonitor',{from:state.today,to:state.today,page});if(seq!==incidentManagerLoadSeq||session!==token||view!==which)return;rows.push(...next.rows);}
   root.innerHTML='<section class="manager-monitor-intro"><h2>Monitor de servicios · hoy</h2><p>'+data.total+' incidencias · '+esc(state.today)+'</p></section>'+serviceRegistryList().map(s=>managerServiceBoard(s,rows)).join('');
  }else root.innerHTML=hubFiltersHTML('incidents')+hubMonitoringCharts(data)+hubCard('Incidencias de mis servicios · '+data.total,hubIncidentTable(data.rows))+hubPager(data)+hubExportButtons();
  document.getElementById('hub-status').textContent='Actualizado '+hour(new Date().toISOString());installManagementBell();
 }catch(error){if(seq===incidentManagerLoadSeq&&session===token){document.getElementById('hub-status').textContent=error.message;}}
}
const incidentManagerLoadBefore=hubLoad;hubLoad=function(...args){if(isIncidentManager()&&['hubHome','hubAnalytics'].includes(view))return loadIncidentManagerBoard(...args);return incidentManagerLoadBefore(...args);};
const incidentManagerRenderBefore=render;render=function(...args){
 if(!isIncidentManager())return incidentManagerRenderBefore(...args);
 if(state.user.mustChangePassword)return incidentManagerRenderBefore(...args);
 if(!['hubHome','hubAnalytics','escalados'].includes(view))view='hubHome';
 if(view==='escalados')return incidentManagerRenderBefore(...args);
 stopLive();clearInterval(hubTimer);clearInterval(ownMapTimer);clearRouteMaps();hubEpoch++;viewEpoch++;renderNav();
 document.getElementById('content').innerHTML=header(view==='hubHome'?'Tablero de servicios':'Analítica y reportes','Gerente de Incidencias · '+serviceRegistryList().map(s=>s.nombre).join(', '))+'<div id="hub-status" role="status"></div><div id="hub-content">Cargando…</div>';void loadIncidentManagerBoard();hubTimer=setInterval(()=>{if(!document.hidden&&!busy&&!document.getElementById('modal')?.open)void loadIncidentManagerBoard(true);},60000);installManagementBell();
};
function configureIncidentManagerUser(){
 const form=document.getElementById('user-form');if(!form||state?.user?.role!=='admin'||state.user.accessRole==='gerencia')return;
 const role=form.elements.role;if(![...role.options].some(o=>o.value===incidentManagerRole))role.add(new Option('Gerente de Incidencias',incidentManagerRole));
 const user=(state.users||[]).find(u=>String(u.ID)===String(form.dataset.id));if(user?.Role===incidentManagerRole&&!form.dataset.managerRoleInitialized){role.value=incidentManagerRole;form.dataset.managerRoleInitialized='1';}
 if(!form.elements.alternateUsername){const label=document.createElement('label');label.innerHTML='Usuario alternativo de acceso<input name="alternateUsername" minlength="3" maxlength="80" pattern="[a-z0-9][a-z0-9._\\-]{2,79}" autocomplete="off" autocapitalize="none" placeholder="Usuario alternativo"><small>Podrá entrar con su ID o con este usuario, usando la misma contraseña.</small>';form.querySelector('.grid')?.append(label);form.elements.alternateUsername.value=user?.Usuario_Alterno||'';}
 const manager=role.value===incidentManagerRole,all=form.elements.allServices;if(all){all.disabled=manager;if(manager)all.checked=false;all.closest('label').hidden=manager;}
 const choices=[...form.querySelectorAll('[name=areas]')];for(const choice of choices){choice.type='checkbox';choice.required=false;choice.setCustomValidity('');}
 if(manager&&choices.length&&!choices.some(c=>c.checked))choices[0].setCustomValidity('Selecciona al menos un servicio.');
 const legend=form.querySelector('#registry-user-services legend');if(legend)legend.textContent=manager?'Servicios del Gerente de Incidencias · uno o varios':'Servicios asignados';
 updatePersonalIdInput(form);
}
const incidentManagerUserBefore=openUser;openUser=function(...args){const result=incidentManagerUserBefore(...args);configureIncidentManagerUser();return result;};
document.addEventListener('change',event=>{if(event.target.matches('#user-form [name=role],#user-form [name=areas]'))configureIncidentManagerUser();});

function installPublicResolutionField(){
 const form=document.getElementById('inc-message');if(!form)return;
 if(isIncidentManager()){
  for(const option of [...form.elements.action.options])if(option.value==='FINALIZAR')option.remove();
  const option=[...form.elements.action.options].find(o=>o.value==='SOLVENTADA');if(option)option.textContent='Solventar y enviar a Monitoreo';
 }
 if(!['admin','monitoreo'].includes(escalationRole()))return;
 let box=form.querySelector('[data-public-resolution]');if(!box){box=document.createElement('label');box.dataset.publicResolution='1';box.className='public-resolution-box';box.innerHTML='Comentario de resolución para el visitador<textarea name="publicResolution" minlength="10" maxlength="3000" rows="4" placeholder="Explica cómo se solventó la incidencia. Este comentario sí lo verá el visitador."></textarea><small>El chat interno permanece privado. Este texto se enviará al solicitante.</small>';form.querySelector('button[type=submit]')?.before(box);}
 const closing=form.elements.action.value==='FINALIZAR';box.hidden=!closing;form.elements.publicResolution.required=closing;
}
const incidentManagerSendLabelBefore=updateIncidentSendLabel;updateIncidentSendLabel=function(...args){const result=incidentManagerSendLabelBefore(...args);installPublicResolutionField();const form=document.getElementById('inc-message');if(isIncidentManager()&&form?.elements.action.value==='SOLVENTADA')form.querySelector('button[type=submit]').textContent='Enviar solución a Monitoreo';return result;};
const incidentManagerOpenBefore=openIncident;openIncident=async function(...args){const result=await incidentManagerOpenBefore(...args);installPublicResolutionField();return result;};
function paintPublicResolutionComment(box,x){
 if(x.incident.Estado!=='Finalizado')return;let comment=box.querySelector('[data-public-comment]');if(!comment){comment=document.createElement('section');comment.dataset.publicComment='1';comment.className='public-resolution-comment';box.append(comment);}
 const html='<h4>Comentario de resolución de Monitoreo</h4><p>'+esc(x.incident.Resolucion_Publica||'La incidencia fue solventada.')+'</p>'+(x.incident.Resuelto_Publico_En?'<small>'+esc(fmt(x.incident.Resuelto_Publico_En))+'</small>':'');if(comment.innerHTML!==html)comment.innerHTML=html;
}
const incidentManagerResolutionBefore=paintFieldResolution;paintFieldResolution=function(x){const result=incidentManagerResolutionBefore(x);const box=document.querySelector('[data-field-resolution]');if(box)paintPublicResolutionComment(box,x);return result;};
const incidentManagerEscalationBadgeBefore=escalationBadge;escalationBadge=function(row){return incidentManagerEscalationBadgeBefore(row)+(row.solucion_gerente?'<small class="manager-solution-sent">Solución enviada por '+esc(row.solucion_gerente)+' · pendiente de confirmación de Monitoreo</small>':'');};
const loginId=document.getElementById('login-username');if(loginId)loginId.placeholder='Ingresa tu ID o usuario';
const incidentResolutionTapBefore=window.doctorConsumeIncident;
window.doctorConsumeIncident=async function(){
 if(!state||!token||state.user.mustChangePassword)return;let pending;try{pending=JSON.parse(window.DoctorAndroid?.pendingIncident?.()||'{}');}catch(_){return;}
 const match=String(pending.id||'').match(/^INC-([A-Z]{2,6}[0-9]{2,16})$/);if(!match)return incidentResolutionTapBefore?.();
 if(pending.recipient!==state.user.id){window.DoctorAndroid.clearIncident();return;}
 const reference=match[1];view='incidencias';render();await openIncident(reference);if(incidentDetail?.incident?.ID===reference)window.DoctorAndroid.clearIncident();
};
const incidentManagerStyle=document.createElement('style');incidentManagerStyle.textContent=`.public-resolution-box{display:block;padding:13px;border:1px solid #9bc8b9;background:#edf8f3;color:#205d4c;border-radius:12px;margin:12px 0;font-size:12px}.public-resolution-box[hidden]{display:none!important}.public-resolution-box small{display:block;font-size:11px;margin:7px 0}.public-resolution-comment{padding:15px;border:1px solid #99c7b9;background:#edf8f3;border-radius:12px;margin-top:12px}.public-resolution-comment p{white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.5}.manager-solution-sent{display:block;margin-top:7px;color:#17755e;font-size:11px;max-width:260px}.incident-manager-session :is(.sidebar-foot,.topbar [data-cmd=password]){display:none!important}:is(html.theme-dark,body.hub-dark) :is(.public-resolution-box,.public-resolution-comment){background:#000!important;color:#e5f3ed!important;border-color:#53836f!important}html.theme-dark body.incident-manager-session,body.incident-manager-session.hub-dark{--bg:#000;--card:#000;--soft:#000;--ink:#f5f5f5;--text:#f5f5f5;--muted:#b9c3cf;--line:#363636;background:#000!important;color:#f5f5f5!important}html.theme-dark body.incident-manager-session :is(.main,.content,.topbar,.sidebar,.card,.manager-service-board,.manager-distribution),body.incident-manager-session.hub-dark :is(.main,.content,.topbar,.sidebar,.card,.manager-service-board,.manager-distribution){background:#000!important;color:#f5f5f5!important;border-color:#363636!important}`;document.head.append(incidentManagerStyle);

// One authenticated preview path for original evidence and conversation attachments.
let incidentMediaActive=0;const incidentMediaQueue=[],incidentMediaLinks=new Map();
function incidentMediaBox(id,fileId,name){const box=document.createElement('figure');box.className='incident-media-preview';box.dataset.incidentMedia='1';box.dataset.ticket=id;box.dataset.file=fileId;box.dataset.name=name||'Evidencia adjunta';box.setAttribute('aria-live','polite');box.textContent='Cargando imagen…';return box;}
function scheduleIncidentMedia(box){if(!box?.isConnected||box.dataset.loading==='1'||box.dataset.ready==='1'||incidentMediaQueue.includes(box))return;incidentMediaQueue.push(box);drainIncidentMedia();}
function drainIncidentMedia(){while(incidentMediaActive<3&&incidentMediaQueue.length){const box=incidentMediaQueue.shift();if(box.isConnected)void loadIncidentMedia(box);}}
async function loadIncidentMedia(box){
 const session=token,key=session+'|'+box.dataset.ticket+'|'+box.dataset.file;box.dataset.loading='1';incidentMediaActive++;
 try{let file=incidentMediaLinks.get(key);if(!file||file.expires<Date.now()){file={...await managementRequest('incidentFileLink',{id:box.dataset.ticket,fileId:box.dataset.file,preview:true}),expires:Date.now()+90000};incidentMediaLinks.set(key,file);}if(session!==token||!box.isConnected)return;
  const mime=String(file.mime||'').toLowerCase(),name=file.name||box.dataset.name;box.replaceChildren();
  if(mime.startsWith('image/')){const link=document.createElement('a');link.href=file.url;link.target='_blank';link.rel='noopener noreferrer';link.setAttribute('aria-label','Abrir imagen '+name);const img=document.createElement('img');img.alt=name;img.decoding='async';img.addEventListener('error',()=>{delete box.dataset.ready;incidentMediaLinks.delete(key);incidentMediaError(box);},{once:true});img.src=file.url;link.append(img);box.append(link);}
  else {const link=document.createElement('a');link.href=file.url;link.target='_blank';link.rel='noopener noreferrer';link.textContent='Abrir documento · '+name;box.append(link);}
  const caption=document.createElement('figcaption');caption.textContent=name;box.append(caption);box.dataset.ready='1';
 }catch(error){if(session===token&&box.isConnected)incidentMediaError(box,error.message);}
 finally{delete box.dataset.loading;incidentMediaActive--;drainIncidentMedia();}
}
function incidentMediaError(box,message){const label=document.createElement('p');label.textContent=message||'No se pudo abrir la imagen. Puedes reintentar.';const retry=document.createElement('button');retry.type='button';retry.className='outline small';retry.dataset.incidentMediaRetry='1';retry.textContent='Reintentar vista previa';box.replaceChildren(label,retry);}
function installIncidentMedia(){
 const modal=document.getElementById('modal'),body=document.getElementById('modal-body');if(!modal?.open||!body||!incidentDetail?.incident)return;
 for(const actions of body.querySelectorAll('.attachment-actions')){const button=actions.querySelector('[data-inc-preview]');if(!button)continue;const name=actions.textContent||'',fileId=button.dataset.file,id=button.dataset.id;if(!fileId)continue;let box=actions.querySelector('[data-incident-media]');if(!box&&!/\.pdf\b/i.test(name)){box=incidentMediaBox(id,fileId,button.textContent.replace(/^.*Vista previa\s*·?\s*/,''));actions.append(box);}if(box)scheduleIncidentMedia(box);}
 for(const old of body.querySelectorAll('[data-message-preview]')){if(old.dataset.mediaReplaced)continue;old.dataset.mediaReplaced='1';const box=incidentMediaBox(old.dataset.ticket,old.dataset.previewFile,'Imagen de seguimiento');old.replaceWith(box);scheduleIncidentMedia(box);}
 const original=incidentDetail.form;if(original?.Archivo_ID){for(const placeholder of body.querySelectorAll('.inc-native-preview')){if(placeholder.querySelector('[data-incident-media]'))continue;const box=incidentMediaBox(incidentDetail.incident.ID,original.Archivo_ID,original.Archivo_Nombre);placeholder.replaceChildren(box);scheduleIncidentMedia(box);}}
}
incAdminLoadPreview=async function(id,fileId){const old=document.querySelector('#modal .inc-native-preview');if(!old)return;const box=incidentMediaBox(id,fileId,incidentDetail?.form?.Archivo_Nombre);old.replaceChildren(box);scheduleIncidentMedia(box);};
// Avoid a second base64 download when the generic preview installer runs.
installMessagePreviews=installIncidentMedia;
document.addEventListener('click',event=>{
 const retry=event.target.closest('[data-incident-media-retry]');if(retry){event.preventDefault();const box=retry.closest('[data-incident-media]');delete box.dataset.ready;scheduleIncidentMedia(box);return;}
 const button=event.target.closest('[data-inc-preview]');if(!button)return;event.preventDefault();event.stopImmediatePropagation();const actions=button.closest('.attachment-actions')||button.parentElement;let box=actions.querySelector('[data-incident-media]');if(!box){box=incidentMediaBox(button.dataset.id,button.dataset.file,button.textContent);actions.append(box);}scheduleIncidentMedia(box);
},true);
const incidentMediaOpenBefore=openIncident;openIncident=async function(...args){const result=await incidentMediaOpenBefore(...args);installIncidentMedia();return result;};
const incidentMediaRefreshBefore=refreshEscalationChat;refreshEscalationChat=async function(...args){const result=await incidentMediaRefreshBefore(...args);installIncidentMedia();return result;};
const incidentUploadUrls=new Map();
document.addEventListener('change',event=>{const input=event.target;if(!input.matches('#modal input[type=file]'))return;const old=incidentUploadUrls.get(input);if(old){URL.revokeObjectURL(old);incidentUploadUrls.delete(input);}input.parentElement.querySelector('[data-upload-preview]')?.remove();const file=input.files?.[0];if(!file||file.size>20971520||!(file.type.startsWith('image/')||/\.(png|jpe?g|webp|gif)$/i.test(file.name)))return;const url=URL.createObjectURL(file);incidentUploadUrls.set(input,url);const box=document.createElement('figure');box.className='incident-media-preview';box.dataset.uploadPreview='1';const img=document.createElement('img');img.src=url;img.alt='Imagen seleccionada: '+file.name;const caption=document.createElement('figcaption');caption.textContent=file.name;box.append(img,caption);input.after(box);});
document.getElementById('modal')?.addEventListener('close',()=>{incidentMediaQueue.length=0;for(const url of incidentUploadUrls.values())URL.revokeObjectURL(url);incidentUploadUrls.clear();});
const incidentExperienceStyle=document.createElement('style');incidentExperienceStyle.textContent=`
#modal .attachment-actions{display:flex;flex-wrap:wrap;gap:9px;min-width:0;max-width:100%}#modal .attachment-actions button{min-width:0;max-width:100%;white-space:normal;overflow-wrap:anywhere;text-align:left}
#modal .incident-media-preview{flex:1 0 100%;min-width:0;max-width:100%;margin:10px 0;padding:10px;border:1px solid var(--line,#d6e2ef);border-radius:13px;background:var(--card,#fff);overflow:hidden}#modal .incident-media-preview img{display:block;max-width:100%;width:auto;height:auto;max-height:360px;object-fit:contain;border-radius:9px;margin:auto}#modal .incident-media-preview figcaption{font-size:11px;line-height:1.5;overflow-wrap:anywhere;margin-top:9px;color:var(--muted,#60718a)}#modal .incident-media-preview p{white-space:normal;overflow-wrap:anywhere}
#modal :is(.inc-columns,.escalation-columns,.inc-pane,.escalation-pane,.detail-fields,.detail-field,.incident-message,.escalation-message,.inc-entry,.incident-reply-quote,.inc-update-row,.inc-update,.card){min-width:0;max-width:100%;box-sizing:border-box}#modal :is(p,strong,small,span,td,th,a,h3,h4,time){overflow-wrap:anywhere}#modal :is(.incident-message p,.escalation-message p,.inc-entry p,.incident-reply-quote p){white-space:pre-wrap;word-break:normal}#modal .inc-data{width:100%;table-layout:fixed;min-width:0}#modal :is(input,select,textarea){min-width:0;max-width:100%;box-sizing:border-box}#modal :is(.inc-pane-scroll,#escalation-chat){overflow-x:hidden}#modal .escalation-message header{display:flex;flex-wrap:wrap;gap:7px}#modal .incident-reply-actions{flex-wrap:wrap}#modal .incident-reply-actions button{white-space:normal;max-width:100%}
@media(max-width:700px){#modal,#modal.inc-admin,#modal.escalation-modal{width:calc(100vw - 16px)!important;max-width:calc(100vw - 16px)!important;margin:auto;border-radius:16px!important}#modal #modal-body{padding:12px!important;overflow-x:hidden!important}#modal .detail-fields,#modal .inc-update-row,#modal .escalation-columns,#modal .inc-columns,#modal #inc-message .grid{display:grid!important;grid-template-columns:minmax(0,1fr)!important;gap:12px!important}#modal .inc-data th{width:38%;white-space:normal}#modal :is(.inc-pane,.escalation-pane){padding:12px!important;max-height:none!important}#modal.inc-admin #modal-body{height:auto!important;max-height:calc(92dvh - 70px)!important;overflow-y:auto!important}#modal .inc-pane-scroll{max-height:none!important;overflow:visible!important}#modal .incident-media-preview img{max-height:280px}#modal .escalation-pane #escalation-chat{max-height:45dvh;overflow-y:auto}#modal :is(.incident-reply-actions,.inc-send){display:flex;flex-direction:column;align-items:stretch}#modal .incident-reply-actions button{width:100%}}
@media(max-width:700px){html.doctor-pearl body #modal :is(.detail-field,.incident-message,.escalation-message,.inc-entry,.incident-reply-quote,.attachment-actions) :is(p,strong,small,span,a,button,time){white-space:normal!important;overflow-wrap:anywhere!important;min-width:0!important;max-width:100%!important}html.doctor-pearl body #modal .inc-data{width:100%!important;min-width:0!important;table-layout:fixed!important}html.doctor-pearl body #modal .inc-data :is(th,td){white-space:normal!important;overflow-wrap:anywhere!important}#modal .modal-head h2{min-width:0;overflow-wrap:anywhere;white-space:normal}#modal input[type=file]{width:100%}}
:is(html.theme-dark,body.hub-dark) #modal .incident-media-preview{background:#000!important;color:#eee!important;border-color:#444!important}
`;document.head.append(incidentExperienceStyle);

const attendanceCardsStyle=document.createElement('style');attendanceCardsStyle.textContent="/* Cards with a heading, value and location must stack their content. */\nhtml.doctor-pearl body :is(#modal,#content) .info-tile:has(>h4){display:flex!important;flex-direction:column!important;align-items:stretch!important;gap:10px!important;min-width:0!important;box-sizing:border-box}\nhtml.doctor-pearl body :is(#modal,#content) .info-tile:has(>h4)>h4{margin:0;font-size:14px;line-height:1.5;white-space:normal;overflow-wrap:anywhere}\nhtml.doctor-pearl body :is(#modal,#content) .info-tile:has(>h4)>p{margin:0;line-height:1.5;white-space:normal;overflow-wrap:anywhere}\nhtml.doctor-pearl body :is(#modal,#content) :is(.info-grid,.hub-metrics,.hub-two,.hub-three,.metric,.hub-metric,.info-tile){min-width:0;box-sizing:border-box}\nhtml.doctor-pearl body :is(#modal,#content) .info-tile>div{min-width:0;max-width:100%;overflow-wrap:anywhere}\nhtml.doctor-pearl body #modal .attendance-detail-header{margin-bottom:20px;padding-bottom:16px;border-bottom:1px solid var(--line,#dce5ef)}\nhtml.doctor-pearl body #modal .attendance-detail-header h3{font-size:19px;line-height:1.5;margin:0 0 6px;overflow-wrap:anywhere}\nhtml.doctor-pearl body #modal .attendance-detail-header p{margin:0;font-size:13px;color:var(--muted,#60718a)}\nhtml.doctor-pearl body #modal .attendance-mark-grid{display:grid!important;grid-template-columns:repeat(2,minmax(0,1fr))!important;gap:14px!important;margin:16px 0!important;max-width:100%!important}\nhtml.doctor-pearl body #modal .attendance-mark-card{display:flex!important;flex-direction:column!important;align-items:stretch!important;gap:12px!important;padding:18px!important;min-width:0!important;max-width:100%!important;min-height:164px;overflow:hidden;border-top:3px solid var(--mark-tone)!important}\nhtml.doctor-pearl body #modal .attendance-mark-card h4{display:flex;align-items:center;gap:10px;margin:0!important;font-size:13px!important;line-height:1.5!important;white-space:normal!important;overflow-wrap:normal!important}\nhtml.doctor-pearl body #modal .attendance-mark-card h4 svg{width:29px;height:29px;flex:0 0 29px;padding:6px;box-sizing:border-box;border-radius:9px;background:color-mix(in srgb,var(--mark-tone) 13%,transparent);color:var(--mark-tone)}\nhtml.doctor-pearl body #modal .attendance-mark-card .attendance-mark-time{font-size:25px!important;font-weight:700;line-height:1.35!important;margin:0!important;letter-spacing:-.4px;font-variant-numeric:tabular-nums;white-space:normal!important;overflow-wrap:anywhere!important}\nhtml.doctor-pearl body #modal .attendance-mark-card .attendance-mark-pending{font-size:19px!important;font-weight:600;color:var(--muted,#62728b)}\nhtml.doctor-pearl body #modal .attendance-mark-location{display:block;margin-top:auto;font-size:12px;line-height:1.6;white-space:normal!important;overflow-wrap:anywhere!important}\nhtml.doctor-pearl body #modal .attendance-mark-location :is(a,small){display:inline;font-size:12px;white-space:normal!important;overflow-wrap:anywhere!important}\nhtml.doctor-pearl body #modal .attendance-detail-net{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;padding:14px 16px;background:var(--soft,#f0f5fa);border:1px solid var(--line,#dce5ef);border-radius:12px;font-size:14px;margin:18px 0 0}\nhtml.doctor-pearl body #modal .attendance-detail-net strong{font-size:17px}\n@media(max-width:600px){html.doctor-pearl body #modal .attendance-mark-grid{grid-template-columns:minmax(0,1fr)!important;gap:11px!important}html.doctor-pearl body #modal .attendance-mark-card{padding:15px!important;min-height:144px}html.doctor-pearl body #modal .attendance-detail-header h3{font-size:17px}html.doctor-pearl body #modal .attendance-mark-card .attendance-mark-time{font-size:23px!important}}\n:is(html.theme-dark,body.hub-dark) #modal :is(.attendance-mark-card,.attendance-detail-net){background:#000!important;background-image:none!important;color:#f5f5f5!important;border-color:#444!important}";document.head.append(attendanceCardsStyle);

// Keep neutral personnel rows styled from their first frame, including loading.
const stablePersonnelStyle=document.createElement('style');stablePersonnelStyle.textContent=`
html.doctor-pearl body #app #content button:is(.staff-option,.people-person,.person-link),html.doctor-pearl body #modal button:is(.staff-option,.people-person,.person-link){background:var(--person-row-bg,transparent)!important;background-image:none!important;color:var(--ink,#25364b)!important;filter:none!important;box-shadow:none!important;transform:none!important;animation:none!important;min-width:0;transition:border-color .12s ease!important}
html.doctor-pearl body #app #content button.staff-option:hover,html.doctor-pearl body #modal button.staff-option:hover{--person-row-bg:#f1f4f8;border-color:#bccbdc!important}
html.doctor-pearl body #app #content button.staff-option.selected,html.doctor-pearl body #modal button.staff-option.selected{--person-row-bg:#eaf1f8;border-color:#9eb7d1!important;box-shadow:inset 3px 0 #4776a5!important}
html.doctor-pearl body #app #content button:is(.staff-option,.people-person,.person-link):disabled,html.doctor-pearl body #modal button:is(.staff-option,.people-person,.person-link):disabled{background:var(--person-row-bg,transparent)!important;background-image:none!important;color:var(--ink,#25364b)!important;opacity:.78!important}
html.doctor-pearl body #app #content button:is(.staff-option,.people-person,.person-link) :is(span,b,strong){color:inherit!important;white-space:normal!important;overflow-wrap:anywhere!important}
html.doctor-pearl body #app #content button.staff-option:focus-visible{outline:2px solid #7894b3!important;outline-offset:2px}
:is(html.theme-dark,body.hub-dark) #app #content button.staff-option:hover{--person-row-bg:#161616}:is(html.theme-dark,body.hub-dark) #app #content button.staff-option.selected{--person-row-bg:#202020;border-color:#607991!important}
@media(prefers-reduced-motion:reduce){html.doctor-pearl body #app #content button.staff-option{transition:none!important}}
`;document.head.append(stablePersonnelStyle);

// QA 30/11: explicit authentication and a stable, accessible navigation shell.
let qaExplicitLogin=false,qaLoginSending=false;
managementRequest=async function(action,data={}){let response;try{response=await fetch('doctor-direct://doctor-gestion',{method:'POST',headers:{'Content-Type':'application/json',...window.doctorManagementHeaders},body:JSON.stringify({token,action,data,...(window.doctorNative?{client:'APK',deviceId:String(window.DoctorAndroid?.deviceId?.()||device||'')}:{})}),signal:AbortSignal.timeout(action==='operaciones'&&data.action==='analytics'?30000:60000)});}catch(error){if(error.name==='TimeoutError'||error.name==='AbortError')throw Error('La consulta está tardando demasiado. Vuelve a intentar o reduce el período.');throw Error('No se pudo conectar. Revisa tu conexión e intenta nuevamente.');}let body;try{body=await response.json();}catch(_){throw Error('El servidor no devolvió una respuesta válida. Intenta nuevamente.');}if(response.status===546||body?.code==='WORKER_RESOURCE_LIMIT')throw Error('El informe superó el límite de procesamiento. Reduce el período y vuelve a consultar.');if(!response.ok||!body.ok)throw Error(typeof body.error==='string'?body.error:'No se pudo completar la consulta. Intenta nuevamente.');const result=body.result;if(result?.routeAccessPacked){const {groups,members}=result.routeAccessPacked;result.routeAccess=Object.fromEntries(Object.entries(members).map(([person,index])=>[person,groups[index].slice()]));delete result.routeAccessPacked;}return result;};
const qaLoginRpcBefore=window.doctorManagementRpc;
window.doctorManagementRpc=async function(name,...args){if(name==='qaPrepare')return {ready:true};if(name==='iniciarSesion'&&!qaExplicitLogin)throw Error('Pulsa Iniciar sesión para validar tu acceso.');if(name==='api'&&args[1]==='operaciones'&&['analytics','analyticsAsk'].includes(args[2]?.action))return managementRequest('operaciones',args[2]);return qaLoginRpcBefore(name,...args);};
function qaInstallLogin(){
 const old=document.getElementById('login-form');if(!old||document.getElementById('qa-login-form'))return;
 const oldUser=old.querySelector('[name=username]'),oldPass=old.querySelector('[name=password]'),username=oldUser?.value||'';
 window.doctorPearlLogin=null;
 const form=document.createElement('form');form.id='qa-login-form';form.noValidate=true;form.innerHTML='<label for="login-username">ID o usuario alternativo</label><input id="login-username" name="username" required minlength="3" maxlength="80" autocomplete="username" autocapitalize="none" spellcheck="false" placeholder="Ingresa tu ID o usuario"><small class="qa-login-hint">Usa tu ID o el usuario alternativo asignado por Admin. Sin espacios ni acentos.</small><label for="login-password">Contraseña</label><div class="qa-password"><input id="login-password" name="password" type="password" required maxlength="128" autocomplete="current-password"><button type="button" class="outline" data-qa-password aria-label="Mostrar contraseña" aria-pressed="false">Mostrar</button></div><button id="login-submit" type="submit">Iniciar sesión</button>';
 form.elements.password.value=oldPass?.value||'';if(oldPass){oldPass.value='';oldPass.dispatchEvent(new Event('input',{bubbles:true}));}
 old.replaceWith(form);form.elements.username.value=username;const title=document.querySelector('.login-box h2');if(title)title.textContent='Te damos la bienvenida';const status=document.getElementById('login-message');if(status){status.textContent='';status.classList.remove('qa-login-error');status.setAttribute('aria-live','polite');}document.getElementById('native-build')?.remove();
 form.querySelector('[data-qa-password]').addEventListener('click',()=>{const pass=form.elements.password,show=pass.type==='password';pass.type=show?'text':'password';const button=form.querySelector('[data-qa-password]');button.textContent=show?'Ocultar':'Mostrar';button.setAttribute('aria-label',show?'Ocultar contraseña':'Mostrar contraseña');button.setAttribute('aria-pressed',String(show));});
 form.addEventListener('submit',async event=>{event.preventDefault();event.stopImmediatePropagation();if(qaLoginSending)return;const user=form.elements.username,pass=form.elements.password,button=form.querySelector('[type=submit]');const message=text=>{if(status){status.textContent=text;status.classList.add('qa-login-error');status.setAttribute('role','alert');}};user.value=user.value.trim().toLowerCase();if(!/^[a-z0-9][a-z0-9._-]{2,79}$/.test(user.value)){message('Escribe tu ID o usuario alternativo de 3 a 80 caracteres. Se permiten letras sin acentos, números, punto, guion y guion bajo.');user.focus?.();return;}if(!pass.value){message('Escribe tu contraseña.');pass.focus?.();return;}
  qaLoginSending=true;qaExplicitLogin=true;button.disabled=true;button.textContent='Verificando…';if(status){status.textContent='Verificando acceso…';status.classList.remove('qa-login-error');status.setAttribute('role','status');}
  try{const result=await rpc('iniciarSesion',user.value,pass.value);if(!result?.token)throw Error('No se pudo iniciar sesión. Revisa tu ID o usuario y contraseña.');pass.value='';pass.type='password';token=result.token;try{(window.doctorSessionStore||sessionStorage).setItem('doctor.token',token);}catch(_){}view='home';await refresh();}
  catch(error){message(error.message||'No se pudo iniciar sesión. Intenta nuevamente.');}
  finally{qaExplicitLogin=false;qaLoginSending=false;button.disabled=false;button.textContent='Iniciar sesión';}
 },true);
}
qaInstallLogin();

const qaViewMetadata={escalados:['Monitoreo','Incidencias escaladas'],horasJornada:['Recursos humanos','Horas por jornada'],radioMarks:['Radiólogos','Marcaciones'],adminTrash:['Administración','Eliminar y recuperar registros'],hubHome:['Monitoreo','Tablero general'],hubAnalytics:['Monitoreo','Analítica y reportes'],hubHistory:['Monitoreo','Historial de incidencias'],formularios:['Personal en campo','Formularios'],formulariosAdmin:['Administración','Formularios']};
function qaBreadcrumb(){const data=qaViewMetadata[view],target=document.querySelector('.topbar .desktop-title');if(data&&target)target.textContent=data.join(' / ');}
function qaMobileMenu(){if(window.innerWidth>900)return;for(const group of document.querySelectorAll('#nav details.ordered-module'))group.open=true;}
const qaNavBefore=renderNav;renderNav=function(...args){const result=qaNavBefore(...args);qaMobileMenu();qaBreadcrumb();qaIncidentNav();document.getElementById('version')?.setAttribute('hidden','');return result;};
document.addEventListener('click',event=>{if(window.innerWidth<=900&&event.target.closest('#nav [data-view],#doctor-rail-nav [data-view]'))Promise.resolve().then(()=>{setMenu(false);document.getElementById('management-bell-panel')?.setAttribute('hidden','');});},true);
const qaMenuBefore=setMenu;setMenu=function(open){const result=qaMenuBefore(open);if(open&&window.innerWidth<=900){qaMobileMenu();document.getElementById('management-bell-panel')?.setAttribute('hidden','');}return result;};

// Navigation labels are not notification counters. The bell counts unread notices.
function qaIncidentNav(){for(const button of document.querySelectorAll('#nav [data-view="incidencias"],#doctor-rail-nav [data-view="incidencias"]')){const manager=['admin','monitoreo','gerencia'].includes(state?.user?.accessRole||state?.user?.role),label=manager?'Mesa de incidencias':'Mis incidencias';if(!button.querySelector('svg'))button.insertAdjacentHTML('afterbegin',peopleTodayIcon('alert'));let span=button.querySelector(':scope>span');if(!span){for(const node of [...button.childNodes])if(node.nodeType===3)node.remove();span=document.createElement('span');button.append(span);}if(span.textContent!==label)span.textContent=label;button.title=label;}}
paintIncidentAlerts=function(){const count=document.getElementById('inc-count');if(count){count.textContent=incidentAlertsData.total;count.title='Avisos sin leer, no cantidad de incidencias';}const box=document.getElementById('inc-alerts');if(box)box.innerHTML=incidentAlertsData.rows.map(n=>'<button class="outline qa-incident-notice" data-inc="open" data-id="'+esc(n.Incidencia_ID)+'">'+esc(n.Texto)+'<small>'+esc(n.Incidencia_ID)+' · '+esc(fmt(n.Fecha))+'</small></button>').join('')||'<p class="muted">Sin avisos pendientes.</p>';qaIncidentNav();};

function qaLoadingHTML(label){return '<section class="card qa-query-state" role="status"><span class="action-status-spinner" aria-hidden="true"></span><p>'+esc(label)+'</p></section>';}
function qaQueryError(root,error,retry){const box=document.getElementById(root);if(!box)return;box.innerHTML='<section class="card qa-query-error" role="alert"><h3>No se pudo cargar la información</h3><p>'+esc(error.message||'La consulta no se completó. Intenta nuevamente.')+'</p><button type="button" class="outline" data-qa-retry="'+retry+'">Reintentar</button></section>';}
axLoad=async function(){const seq=++axSequence,session=token,query=JSON.parse(JSON.stringify(axFilters));axNarrative='';const root=document.getElementById('ax-root');if(root&&!axReport)root.innerHTML=qaLoadingHTML('Consultando el tablero ejecutivo…');try{const report=await axCall('analytics',query);if(seq!==axSequence||session!==token||view!=='ejecutivo')return;axReport=report;axDirty=JSON.stringify(query)!==JSON.stringify(axFilters);axPaint();qaDecorate();}catch(error){if(seq===axSequence&&session===token&&view==='ejecutivo')qaQueryError('ax-root',error,'executive');}};
const qaHubLoadBefore=hubLoad;hubLoad=async function(...args){const session=token,which=view,root=document.getElementById('hub-content');if(root&&!root.children.length)root.innerHTML=qaLoadingHTML('Consultando información…');try{const result=await qaHubLoadBefore(...args);if(session===token&&which===view){const status=document.getElementById('hub-status');const message=status?.textContent?.trim();if(root?.querySelector('.qa-query-state')&&status?.getAttribute('aria-busy')!=='true'&&message&&!/^(Actualizado|Consultando|Cargando)/i.test(message))qaQueryError('hub-content',Error(message),'hub');qaDecorate();}return result;}catch(error){if(session===token&&which===view)qaQueryError('hub-content',error,'hub');}};
document.addEventListener('click',event=>{const b=event.target.closest('[data-qa-retry]');if(!b)return;if(b.dataset.qaRetry==='executive')void axLoad();else void hubLoad();});

const qaUsersViewBefore=usersView;usersView=function(...args){let html=qaUsersViewBefore(...args).replace('Usuario de acceso = ID de personal. Claves temporales con cambio obligatorio.','Accede con el ID de personal o con el usuario alternativo. Ambos usan la misma contraseña.');for(const user of state.users||[]){const id=String(user.Empleado_ID||user.Username||'').toUpperCase();html=html.replace('<td><strong>'+esc(user.Username)+'</strong></td>','<td><strong>'+esc(id)+'</strong><small>Usuario: '+esc(user.Username||id)+(user.Usuario_Alterno?' · '+esc(user.Usuario_Alterno):'')+'</small></td>');}return html;};

const qaDateTimeFormatter=new Intl.DateTimeFormat('es-SV',{timeZone:'America/El_Salvador',day:'2-digit',month:'2-digit',year:'numeric',hour:'numeric',minute:'2-digit',hour12:true});
function qaDisplayDates(root){if(!root)return;const walker=document.createTreeWalker(root,4);let node;while((node=walker.nextNode())){if(node.parentElement?.closest('script,style,pre,code,input,textarea,select,svg,[data-qa-no-date]'))continue;const text=node.textContent;if(!/\b\d{4}-\d{2}-\d{2}\b/.test(text))continue;const next=text.replace(/\b\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})\b/g,value=>qaDateTimeFormatter.format(new Date(value))).replace(/\b(\d{4})-(\d{2})-(\d{2})(?:(?:T| )(\d{2}:\d{2}(?::\d{2})?))?/g,(_,y,m,d,time)=>d+'/'+m+'/'+y+(time?' '+time:''));if(next!==text)node.textContent=next;}}
const qaDateFields=new WeakMap();
function qaDates(){for(const native of document.querySelectorAll('input[type=date]')){native.lang='es-SV';let face=qaDateFields.get(native);if(!face){const wrap=document.createElement('span');wrap.className='qa-date-control';face=document.createElement('input');face.type='text';face.inputMode='numeric';face.placeholder='dd/mm/aaaa';face.maxLength=10;face.pattern='[0-9]{2}/[0-9]{2}/[0-9]{4}';face.autocomplete='off';face.setAttribute('aria-label',native.getAttribute('aria-label')||native.closest('label')?.firstChild?.textContent?.trim()||'Fecha, día mes y año');const calendar=document.createElement('button');calendar.type='button';calendar.className='outline qa-calendar';calendar.setAttribute('aria-label','Abrir calendario');calendar.innerHTML=peopleTodayIcon('clock');native.before(wrap);wrap.append(face,calendar,native);native.classList.add('qa-native-date');native.tabIndex=-1;calendar.addEventListener('click',()=>{if(native.disabled)return;try{if(native.showPicker)native.showPicker();else native.click();}catch(_){face.focus();}});native.addEventListener('change',()=>{face.value=native.value?native.value.split('-').reverse().join('/'):'';face.setCustomValidity('');});const commit=()=>{const text=face.value.trim();let iso='';if(text){const match=text.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);if(!match){face.setCustomValidity('Escribe la fecha como dd/mm/aaaa.');return;}iso=match[3]+'-'+match[2]+'-'+match[1];const date=new Date(iso+'T12:00:00Z');if(!Number.isFinite(date.getTime())||date.toISOString().slice(0,10)!==iso){face.setCustomValidity('Escribe una fecha válida.');return;}if(native.min&&iso<native.min||native.max&&iso>native.max){face.setCustomValidity('La fecha está fuera del período permitido.');return;}}face.setCustomValidity('');if(native.value!==iso){native.value=iso;native.dispatchEvent(new Event('input',{bubbles:true}));native.dispatchEvent(new Event('change',{bubbles:true}));}};face.addEventListener('change',commit);face.addEventListener('input',()=>{face.setCustomValidity('');if(face.value.length===10||!face.value)commit();});face.addEventListener('blur',commit);face.addEventListener('invalid',()=>{face.setCustomValidity(!face.value?'Selecciona una fecha.':'Escribe una fecha válida como dd/mm/aaaa.');});qaDateFields.set(native,face);}face.disabled=native.disabled;face.readOnly=native.readOnly;face.required=native.required;if(document.activeElement!==face)face.value=native.value?native.value.split('-').reverse().join('/'):'';}}
function qaDecorate(){qaBreadcrumb();qaIncidentNav();const content=document.getElementById('content');if(content){for(const wrap of content.querySelectorAll('.table-wrap,.manager-service-scroll')){if(wrap.dataset.qaScrollHint)continue;wrap.dataset.qaScrollHint='1';wrap.setAttribute('tabindex','0');wrap.setAttribute('aria-label','Tabla. Desplázate horizontalmente para ver todas las columnas.');const hint=document.createElement('small');hint.className='qa-table-hint';hint.textContent='Desliza la tabla para ver todas las columnas ↔';wrap.before(hint);}if(['formularios','formulariosAdmin'].includes(view)){for(const logo of content.querySelectorAll('.logo,.brand'))logo.hidden=true;if(!content.querySelector('.page-head'))content.insertAdjacentHTML('afterbegin',header('Formularios',view==='formulariosAdmin'?'Configura los servicios, preguntas y destinatarios.':'Selecciona el servicio que vas a reportar.'));}for(const select of content.querySelectorAll('select'))select.title=select.selectedOptions?.[0]?.textContent||select.value;}qaDates();qaDisplayDates(content);qaDisplayDates(document.getElementById('modal-body'));document.getElementById('version')?.setAttribute('hidden','');const bell=document.getElementById('management-bell');if(bell)bell.title='Avisos sin leer de solicitudes y actualizaciones; no es el total de incidencias';}
const qaRefineBefore=refinePersonnelAndAdminPrompt;refinePersonnelAndAdminPrompt=function(...args){const result=qaRefineBefore(...args);qaDecorate();return result;};
const qaRenderBefore=render;render=function(...args){const result=qaRenderBefore(...args);qaDecorate();return result;};
const qaModalBefore=showModal;showModal=function(...args){const result=qaModalBefore(...args);qaDecorate();return result;};
qaDecorate();
const qaRequestCore=managementRequest,qaInFlight=new Map();managementRequest=function(action,data={}){if(!['hubOverview','hubMonitor','hubMap','hubTrack','incidentEscalation','managementNotifications','attendanceDay','resumenJornadas'].includes(action)&&!(action==='operaciones'&&data.action==='analytics'))return qaRequestCore(action,data);const key=token+'|'+action+'|'+JSON.stringify(data);if(qaInFlight.has(key))return qaInFlight.get(key);const request=qaRequestCore(action,data).finally(()=>qaInFlight.delete(key));qaInFlight.set(key,request);return request;};

// Web uses the browser location API; native capability remains Android-only.
// Android usa su proveedor nativo. Safari y demás navegadores solicitan GPS real.
async function deviceGpsRead30(){
 const valid=point=>point&&Number.isFinite(point.lat)&&Math.abs(point.lat)<=90&&Number.isFinite(point.lng)&&Math.abs(point.lng)<=180&&Number.isFinite(point.accuracy)&&point.accuracy>=0&&point.accuracy<=250&&point.mock!==true&&Number.isFinite(Date.parse(point.at))&&Date.now()-Date.parse(point.at)>=-5000&&Date.now()-Date.parse(point.at)<=30000;
 if(window.DoctorAndroid&&typeof window.doctorNative==='function'){
  const point=await window.doctorNative('gps');
  if(!valid(point))throw Error('No llegó una ubicación GPS reciente y precisa. Vuelve a comprobar tu ubicación.');
  return point;
 }
 if(window.DoctorIOSDirectRequired)throw Error('Abre Doctor SV con el enlace directo de Safari para permitir la ubicación.');
 if(window.isSecureContext===false)throw Error('La ubicación requiere abrir el enlace seguro HTTPS en Safari o Chrome.');
 if(!navigator.geolocation)throw Error('Este navegador no permite obtener ubicación. Abre el enlace directamente en Safari o Chrome.');
 return new Promise((resolve,reject)=>{
  let watchId=null,done=false,best=null,settleTimer=null,timeoutTimer=null;
  const finish=(error,point)=>{if(done)return;done=true;clearTimeout(settleTimer);clearTimeout(timeoutTimer);if(watchId!==null)navigator.geolocation.clearWatch(watchId);if(error)reject(error);else resolve(point);};
  const errorText=error=>error?.code===1?'Autoriza Ubicación para este sitio en Safari o Chrome y activa Ubicación precisa. Si el enlace está dentro de otra app, ábrelo directamente en el navegador.':error?.code===2?'No se pudo determinar tu ubicación. Activa Localización y busca un lugar con mejor señal.':'El GPS tardó demasiado. Comprueba Localización y vuelve a intentar.';
  const onError=error=>{if(error?.code!==1&&best&&valid(best))finish(null,best);else finish(Error(errorText(error)));};
  const onPosition=p=>{
   if(done)return;
   if(!p?.coords||!Number.isFinite(p.timestamp))return;
   const point={lat:p.coords.latitude,lng:p.coords.longitude,accuracy:p.coords.accuracy,at:new Date(p.timestamp).toISOString(),speed:Number.isFinite(p.coords.speed)?p.coords.speed*3.6:null,mock:false};
   if(!valid(point))return;
   if(!best||point.accuracy<best.accuracy)best=point;
   if(best.accuracy<=50){finish(null,best);return;}
   if(!settleTimer)settleTimer=setTimeout(()=>{if(best&&valid(best))finish(null,best);else finish(Error('No llegó una ubicación reciente de 250 m de precisión o mejor. Vuelve a intentar.'));},4000);
  };
  timeoutTimer=setTimeout(()=>{if(best&&valid(best))finish(null,best);else finish(Error('No se obtuvo una ubicación reciente de 250 m de precisión o mejor. Activa Ubicación precisa y vuelve a intentar.'));},45000);
  try{
   watchId=navigator.geolocation.watchPosition(onPosition,onError,{enableHighAccuracy:true,timeout:45000,maximumAge:0});
   if(done&&watchId!==null)navigator.geolocation.clearWatch(watchId);
  }catch(error){finish(Error(errorText(error)));}
 });
}

getGPS=deviceGpsRead30;
let qaNativeHealthAt=0,qaNativeHealth=null,qaNativeHealthPending=null;
async function qaPhoneHealth(){if(!qaNativeHealthPending&&Date.now()-qaNativeHealthAt>=60000)qaNativeHealthPending=window.doctorNative('phoneHealth').then(value=>{qaNativeHealth=value;qaNativeHealthAt=Date.now();return value;}).catch(()=>null).finally(()=>{qaNativeHealthPending=null;});return qaNativeHealthPending||qaNativeHealth;}
checkNativeTrackingView=async function(){if(!isRealAndroidTracking()||!state?.user||!token||view!=='tracking'||document.hidden||nativeTrackingCheckBusy)return;nativeTrackingCheckBusy=true;const session=token;try{const [status,health]=await Promise.all([window.doctorNative('status'),qaPhoneHealth()]);if(session!==token||view!=='tracking')return;const node=document.getElementById('native-status');if(node)node.textContent=nativeTrackingMessage(status,health,state.track)+' '+(Number(status.pending)||0)+' puntos por enviar.';const live=document.getElementById('tracking-status');if(live)live.textContent=status.capturing&&status.sessionId===state.track?.ID?'Capturando con el servicio nativo de Android.':'Sin captura nativa confirmada.';}catch(error){const node=document.getElementById('native-status');if(node)node.textContent='No se pudo comprobar la captura. Revisa los permisos de ubicación.';}finally{nativeTrackingCheckBusy=false;}};
document.addEventListener('visibilitychange',()=>{if(!document.hidden)qaNativeHealthAt=0;});

// Validate date ranges before any loader can replace the page.
document.addEventListener('submit',event=>{const form=event.target;if(!(form instanceof HTMLFormElement))return;const entries=[...form.querySelectorAll('input[type=date][name]')],from=entries.find(x=>/^(from|desde|start|dateFrom|startDate)$/i.test(x.name)),to=entries.find(x=>/^(to|hasta|end|dateTo|endDate)$/i.test(x.name));if(!from||!to||!from.value||!to.value||from.value<=to.value)return;event.preventDefault();event.stopImmediatePropagation();let message=form.querySelector('[data-qa-range-error]');if(!message){message=document.createElement('p');message.dataset.qaRangeError='1';message.className='qa-login-error';message.setAttribute('role','alert');form.append(message);}message.textContent='La fecha Desde debe ser anterior o igual a Hasta. Corrige el período para consultar.';},true);
const qaApiGpsBefore=api;api=async function(action,data={}){const result=await qaApiGpsBefore(action,data);if(action==='visit'&&result?.visitado_en)toast('Visita registrada a las '+hour(result.visitado_en)+(result.distancia_m!=null?' · a '+Math.round(result.distancia_m)+' m de la sucursal.':'.'));return result;};
const qaNativeRecoverBefore=nativeRecover;nativeRecover=async function(...args){if(typeof window.doctorNative!=='function'){await flushQueue();toast('Sincronización completada. Los puntos del teléfono se sincronizan desde la app Android.');return;}return qaNativeRecoverBefore(...args);};
const qaNativeWatchBefore=startWatch;startWatch=async function(...args){if(typeof window.doctorNative!=='function')throw Error('El tracking en segundo plano solo está disponible en la app Android.');return qaNativeWatchBefore(...args);};

async function qaGeoRequest(action,data={}){
 const native=typeof window.doctorNative==='function';
 const response=await fetch('doctor-direct://doctor-campo',{method:'POST',headers:{'Content-Type':'application/json',...window.doctorManagementHeaders},body:JSON.stringify({method:'campoDoctorV2',args:[action,{token,...data,...(native?{client:'APK',deviceId:String(window.DoctorAndroid?.deviceId?.()||device||'')}:{})}],...(native?{client:'APK',deviceId:String(window.DoctorAndroid?.deviceId?.()||device||'')}:{})}),signal:AbortSignal.timeout(15000)});
 const body=await response.json();if(!response.ok||!body.ok)throw Error(body.error||'No se pudo comprobar la ubicación. Intenta nuevamente.');return body.result;
}
let qaGeoStatus=null;
function qaGeoPaint(status){qaGeoStatus=status;const box=document.getElementById('qa-geo-state');if(!box)return;box.dataset.inside=String(!!status.dentro);box.querySelector('[data-qa-geo-label]').textContent=status.dentro?'Estás en '+status.nombre+' · a '+Math.round(status.distancia_m)+' m':'El más cercano: '+status.nombre+' · a '+Math.round(status.distancia_m)+' m. Acércate o solicita una excepción a Admin.';for(const b of document.querySelectorAll('[data-cmd=startTrack],[data-cmd=mark]')){const action=b.dataset.cmd==='startTrack'?'startTrack':'mark';const sequenceBlocked=action==='mark'&&(Number(b.dataset.step)!==Number(state.step)||Number(b.dataset.step)===0&&!state.track);b.disabled=sequenceBlocked||!status.dentro&&!status.excepciones?.includes(action);b.title=b.disabled?'Debes estar en un sitio registrado o tener una excepción autorizada.':'';}}
function qaGeoDecorate(){if(!state?.user)return;const role=state.user.accessRole||state.user.role,content=document.getElementById('content');if(!content)return;
 if(['visitador','supervisor'].includes(role)&&view==='tracking'&&!document.getElementById('qa-geo-state')){const box=document.createElement('section');box.id='qa-geo-state';box.className='card qa-geo-panel';box.innerHTML='<div><strong>Ubicación para marcar</strong><p data-qa-geo-label>Comprueba que estás dentro de un sitio registrado. Se requiere precisión de 250 m o mejor.</p></div><button type="button" class="outline" data-qa-geo-check>Comprobar ubicación</button>';content.querySelector('.tracking-actions')?.after(box);if(!box.isConnected)content.append(box);}
 if(role==='admin'&&['usuarios','equipo','adminTracking','hubTrack','hubPeople'].includes(view)&&!content.querySelector('[data-qa-geo-authorize]')){const button=document.createElement('button');button.type='button';button.className='outline qa-geo-authorize';button.dataset.qaGeoAuthorize='1';button.textContent='Autorizar marcación fuera de sitio';content.querySelector('.page-head')?.after(button);if(!button.isConnected)content.prepend(button);}
}
document.addEventListener('click',event=>{const check=event.target.closest('[data-qa-geo-check]');if(check){check.disabled=true;check.textContent='Comprobando…';void getGPS({fresh:true}).then(gps=>qaGeoRequest('ubicacion',{gps})).then(qaGeoPaint).catch(error=>toast(error.message,true)).finally(()=>{check.disabled=false;check.textContent='Comprobar ubicación';});return;}
 if(!event.target.closest('[data-qa-geo-authorize]'))return;
 if((state?.user?.accessRole||state?.user?.role)!=='admin'){toast('Solo Admin puede autorizar fuera de sitio.',true);return;}
 const people=(state.routeEmployees||state.employees||[]).filter(e=>['visitador','supervisor'].includes(personRole(e)));
 showModal('Autorizar excepción de ubicación','<form id="qa-geo-authorize-form"><p>La excepción para iniciar tracking y jornada no caduca a los 20 minutos: se consume al completar el inicio de jornada. Las demás marcaciones y el cierre mantienen sus reglas. La excepción de visita permite un uso durante 20 minutos si no hay jornada abierta; siempre exige estar en la sucursal seleccionada. La precisión GPS y la detección de ubicación simulada siguen siendo obligatorias.</p><label>Persona<select name="personal" required><option value="">Selecciona una persona</option>'+people.map(e=>'<option value="'+esc(e.Empleado_ID)+'">'+esc(e.Empleado_ID+' · '+e.Nombre)+'</option>').join('')+'</select></label><label>Operación<select name="accion"><option value="startShift">Iniciar tracking y jornada</option><option value="mark">Solo inicio de jornada</option><option value="startTrack">Iniciar tracking</option><option value="visit">Registrar una visita</option></select></label><label>Motivo obligatorio<textarea name="motivo" required minlength="10" maxlength="1000" placeholder="Explica por qué se autoriza la excepción"></textarea></label><p data-qa-geo-error role="alert"></p><div class="modal-foot"><button type="button" class="outline" data-cmd="close">Cancelar</button><button type="submit">Autorizar excepción</button></div></form>');
});
document.addEventListener('submit',event=>{if(event.target.id!=='qa-geo-authorize-form')return;event.preventDefault();event.stopImmediatePropagation();const form=event.target,data=Object.fromEntries(new FormData(form)),error=form.querySelector('[data-qa-geo-error]'),button=form.querySelector('[type=submit]');if(!data.personal||String(data.motivo||'').trim().length<10){error.textContent='Selecciona una persona e indica un motivo de al menos 10 caracteres.';return;}button.disabled=true;void qaGeoRequest('autorizarUbicacion',data).then(()=>{closeModal();toast(data.accion==='visit'?'Visita autorizada por 20 minutos.':'Excepción autorizada para el inicio, sin límite de 20 minutos. Se consume al iniciar jornada.');}).catch(e=>{error.textContent=e.message;}).finally(()=>{button.disabled=false;});},true);
const qaGeoDecorateBefore=qaDecorate;qaDecorate=function(...args){const result=qaGeoDecorateBefore(...args);qaGeoDecorate();return result;};
qaGeoDecorate();

// Use the same local time even when the computer itself is configured in UTC.
if(typeof opCountsUI==='function'){
 const qaCountsBefore=opCountsUI,qaVisitTime=new Intl.DateTimeFormat('es-SV',{timeZone:'America/El_Salvador',hour:'numeric',minute:'2-digit',second:'2-digit',hour12:true});
 opCountsUI=function(...args){let html=qaCountsBefore(...args);for(const visit of opCatalog?.visits||[]){const date=new Date(visit.date);if(!Number.isFinite(date.getTime()))continue;const old=visit.name+' · '+visit.type+' · '+date.toLocaleTimeString('es-SV'),next=visit.name+' · '+visit.type+' · '+qaVisitTime.format(date);html=html.replace(esc(old),()=>esc(next));}return html;};
}
function qaReadableDetails(){const modal=document.getElementById('modal-body');if(!modal)return;for(const input of modal.querySelectorAll('input[type=password][autocomplete=new-password]')){if(input.nextElementSibling?.classList.contains('qa-password-help'))continue;const help=document.createElement('small');help.className='qa-password-help';help.textContent='Mínimo 10 caracteres. Usa una contraseña que no utilices en otras cuentas.';input.after(help);}}
const qaDetailsBefore=qaDecorate;qaDecorate=function(...args){const result=qaDetailsBefore(...args);qaReadableDetails();return result;};
qaReadableDetails();

let qa2PermitPreviewURL=null;
function qa2MedicalForm(form){
 if(!form)return;const type=form.querySelector('[name=type]'),file=form.querySelector('[type=file]');if(!type||!file)return;
 const medical=type.value==='ENFERMEDAD'||/^licencia por enfermedad \(certificaci[oó]n m[eé]dica\)$/i.test(type.selectedOptions?.[0]?.textContent||'');
 file.required=medical;file.accept='.pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png';
 let label=file.closest('label'),title=label?.querySelector('[data-qa2-document-label]');
 if(!title&&label){for(const node of [...label.childNodes])if(node.nodeType===3)node.remove();title=document.createElement('span');title.dataset.qa2DocumentLabel='1';label.prepend(title);}
 if(title)title.textContent=medical?'Certificación médica *':'Documento de respaldo (opcional)';
 if(label){let help=label.querySelector('[data-qa2-document-help]');if(!help){help=document.createElement('small');help.dataset.qa2DocumentHelp='1';label.append(help);}label.querySelectorAll('.tiny.muted').forEach(n=>n.remove());help.textContent=medical?'Obligatorio para este tipo de permiso. PDF, JPG o PNG, máximo 20 MB.':'PDF, JPG o PNG, máximo 20 MB.';}
 if(file.files?.length)file.setCustomValidity('');
}
function qa2GroupPermitTypes(form){const select=form?.querySelector('[name=type]');if(!select||select.dataset.qa2Grouped)return;select.dataset.qa2Grouped='1';const selected=select.value,groups=new Map();for(const option of [...select.options]){const name=/ENFERMEDAD|PARIENTE|MATERNIDAD|PATERNIDAD|LACTANCIA/.test(option.value)?'Salud y cuidados':/VACACION|DESCANSO/.test(option.value)?'Descanso y vacaciones':'Personales y otros permisos';if(!groups.has(name)){const group=document.createElement('optgroup');group.label=name;groups.set(name,group);}groups.get(name).append(option);}select.replaceChildren(...groups.values());select.value=selected;decorateSearches();}
const qa2PermissionOpenBefore=openPermission;openPermission=async function(...args){const result=await qa2PermissionOpenBefore(...args),form=document.getElementById('permission-form');qa2MedicalForm(form);qa2GroupPermitTypes(form);return result;};
const qa2LeavePreviewBefore=leaveUpdatePreview;leaveUpdatePreview=async function(form,...args){try{return await qa2LeavePreviewBefore(form,...args);}finally{qa2MedicalForm(form);}};
document.addEventListener('change',event=>{const form=event.target.closest('#permission-form');if(!form)return;qa2MedicalForm(form);if(event.target.type!=='file')return;let box=form.querySelector('[data-qa2-permit-preview]');if(!box){box=document.createElement('section');box.className='qa2-permit-document';box.dataset.qa2PermitPreview='1';(event.target.closest('label,.field')||event.target).after(box);}if(qa2PermitPreviewURL){URL.revokeObjectURL(qa2PermitPreviewURL);qa2PermitPreviewURL=null;}box.replaceChildren();const file=event.target.files?.[0];if(!file)return;if(!file.size||file.size>20971520){event.target.setCustomValidity('Adjunta un archivo no vacío de hasta 20 MB.');box.textContent='El documento no cumple el límite de 20 MB.';return;}event.target.setCustomValidity('');qa2PermitPreviewURL=URL.createObjectURL(file);const caption=document.createElement('p');caption.textContent=file.name;box.append(caption);if(file.type.startsWith('image/')||/\.(jpe?g|png)$/i.test(file.name)){const img=document.createElement('img');img.src=qa2PermitPreviewURL;img.alt='Vista previa de la certificación o documento seleccionado';box.append(img);}else{const link=document.createElement('a');link.href=qa2PermitPreviewURL;link.target='_blank';link.rel='noopener';link.textContent='Abrir PDF seleccionado';box.append(link);}});
document.addEventListener('close',event=>{if(event.target.id==='modal'&&qa2PermitPreviewURL){URL.revokeObjectURL(qa2PermitPreviewURL);qa2PermitPreviewURL=null;}},true);
async function qa2PermitDocument(folio){const native=typeof window.doctorNative==='function',deviceId=native?String(window.DoctorAndroid?.deviceId?.()||device||''):undefined,response=await fetch('doctor-direct://doctor-campo',{method:'POST',headers:{'Content-Type':'application/json',...window.doctorManagementHeaders},body:JSON.stringify({method:'interfazDoctorV2',args:['permissionFileLink',{token,data:{id:folio},...(native?{client:'APK',deviceId}:{})}],...(native?{client:'APK',deviceId}:{})}),signal:AbortSignal.timeout(20000)}),body=await response.json();if(!response.ok||!body.ok)throw Error(body.error||'No se pudo cargar el documento');return body.result;}
async function qa2PaintPermitDocument(folio){const body=document.getElementById('modal-body');if(!body||body.querySelector('[data-qa2-permit-document]'))return;const session=token,revision=modalRevision,box=document.createElement('section');box.className='qa2-permit-document';box.dataset.qa2PermitDocument=folio;box.innerHTML='<h3>Documento de respaldo</h3><p role="status">Consultando documento…</p>';const actions=body.querySelector('.admin-record-delete-toolbar,.modal-foot');if(actions)actions.before(box);else body.append(box);try{const file=await qa2PermitDocument(folio);if(session!==token||revision!==modalRevision||!box.isConnected)return;box.replaceChildren();const heading=document.createElement('h3');heading.textContent='Documento de respaldo';box.append(heading);if(!file.available){const empty=document.createElement('p');empty.className='muted';empty.textContent='Este permiso no tiene un documento adjunto.';box.append(empty);return;}const url=new URL(file.url);if(url.protocol!=='https:'||url.hostname!=='ypkfumskgcdfhofzjjbm.supabase.co')throw Error('La dirección del documento no es válida.');const label=document.createElement('p');label.hidden=true;box.append(label);if(file.mime.startsWith('image/')){const image=document.createElement('img');image.src=url.href;image.alt='Documento de respaldo del permiso';image.onerror=()=>{label.hidden=false;label.textContent='No se pudo mostrar la imagen. Vuelve a abrir el permiso para renovar el enlace.';};box.append(image);}else{const pdf=document.createElement('object');pdf.type='application/pdf';pdf.data=url.href;pdf.innerHTML='<p>Usa Abrir documento para consultar el PDF.</p>';box.append(pdf);}const open=document.createElement('a');open.className='outline button';open.href=url.href;open.target='_blank';open.rel='noopener';open.textContent='Abrir documento';box.append(open);}catch(error){if(box.isConnected&&revision===modalRevision)box.textContent=error.message;}}
const qa2PermissionModalBefore=showModal;showModal=function(title,...args){const result=qa2PermissionModalBefore(title,...args),match=String(title).match(/^(PER-[A-Z0-9-]+-\d+)(?:\s|$)/i);if(match)void qa2PaintPermitDocument(match[1]);return result;};
const qa2PermissionDetailBefore=detail;detail=async function(table,id,...args){const session=token,result=await qa2PermissionDetailBefore(table,id,...args);if(session===token&&table==='Permisos_RRHH')void qa2PaintPermitDocument(id);return result;};

function qa2DeviceActions(){if((state?.user?.accessRole||state?.user?.role)!=='admin'||view!=='usuarios')return;const content=document.getElementById('content');if(!content||content.querySelector('[data-qa2-device-release]'))return;const button=document.createElement('button');button.type='button';button.className='outline';button.dataset.qa2DeviceRelease='1';button.textContent='Desvincular teléfono';const actions=content.querySelector('.page-head .row,.page-actions');if(actions)actions.append(button);else content.querySelector('.page-head')?.after(button);if(!button.isConnected)content.prepend(button);}
const qa2DevicesDecorateBefore=qaDecorate;qaDecorate=function(...args){const result=qa2DevicesDecorateBefore(...args);qa2DeviceActions();return result;};
document.addEventListener('click',event=>{if(!event.target.closest('[data-qa2-device-release]'))return;if((state?.user?.accessRole||state?.user?.role)!=='admin')return;const people=new Map();for(const user of state.users||[]){const id=user.Empleado_ID;if(id)people.set(id,user.Nombre||user.Username||id);}for(const employee of state.employees||[])if(people.has(employee.Empleado_ID))people.set(employee.Empleado_ID,employee.Nombre);showModal('Desvincular teléfono','<form id="qa2-device-release-form"><p>Úsalo si la persona perdió o cambió de teléfono. Se cerrará el acceso del dispositivo anterior y su tracking, conservando las marcaciones ya registradas.</p><label>Persona<select name="personal" required><option value="">Selecciona una cuenta</option>'+[...people].map(([id,name])=>'<option value="'+esc(id)+'">'+esc(id+' · '+name)+'</option>').join('')+'</select></label><label>Motivo obligatorio<textarea name="motivo" required minlength="10" maxlength="1000" placeholder="Explica por qué se cambia el teléfono"></textarea></label><label class="row"><input type="checkbox" name="confirmar" required>Confirmo que se cerrará el acceso del teléfono anterior.</label><p role="alert" data-qa2-device-error></p><div class="modal-foot"><button type="button" class="outline" data-cmd="close">Cancelar</button><button type="submit">Confirmar desvinculación</button></div></form>');decorateSearches();});
document.addEventListener('submit',event=>{const form=event.target;if(form.id!=='qa2-device-release-form')return;event.preventDefault();event.stopImmediatePropagation();if(!form.reportValidity())return;const data=Object.fromEntries(new FormData(form)),button=form.querySelector('[type=submit]'),message=form.querySelector('[data-qa2-device-error]');if(!data.personal||String(data.motivo||'').trim().length<10||!form.querySelector('[name=confirmar]').checked){message.textContent='Selecciona la cuenta, explica el motivo y confirma el cambio de teléfono.';return;}if(button.disabled)return;button.disabled=true;button.textContent='Desvinculando…';void qaGeoRequest('desvincularDispositivo',{personal:data.personal,motivo:data.motivo}).then(result=>{closeModal();toast(result.mensaje||'Teléfono desvinculado. La persona puede ingresar desde su nuevo dispositivo.');}).catch(error=>{message.textContent=error.message;}).finally(()=>{button.disabled=false;button.textContent='Confirmar desvinculación';});},true);
qa2DeviceActions();

function qa2OrderPermitDetail(){const body=document.getElementById("modal-body"),danger=body?.querySelector(".admin-record-delete-toolbar");if(danger)body.append(danger);}
const qa2OrderDetailBefore=detail;detail=async function(table,id,...args){const result=await qa2OrderDetailBefore(table,id,...args);if(table==="Permisos_RRHH")qa2OrderPermitDetail();return result;};

function qa3CloseMobileMenu(){if(window.innerWidth>900&&!matchMedia('(max-width:900px)').matches)return;setMenu(false);document.body.classList.remove('nav-open');const shade=document.getElementById('menu-shade');if(shade){shade.classList.add('hidden');shade.setAttribute('aria-hidden','true');}document.getElementById('menu-toggle')?.setAttribute('aria-expanded','false');const sidebar=document.getElementById('sidebar');if(sidebar){sidebar.inert=true;sidebar.setAttribute('aria-hidden','true');}}
window.addEventListener('click',event=>{if(!event.target.closest('#nav [data-view],#doctor-rail-nav [data-view]'))return;qa3CloseMobileMenu();queueMicrotask(qa3CloseMobileMenu);requestAnimationFrame(qa3CloseMobileMenu);},true);
function qa3VersionLabels(){const version=qaInstalledVersionName(),login=document.getElementById('qa-login-form'),footer=document.querySelector('#nav .ordered-footer')||document.getElementById('nav');for(const host of [login,footer]){if(!host)continue;let label=host.querySelector('.qa3-app-version');if(!label){label=document.createElement('small');label.className='qa3-app-version';host.append(label);}label.textContent='Versión '+version;}document.getElementById('native-build')?.remove();}
function qa3RangeMessage(form){const fields=[...form.querySelectorAll('input[type=date][name]')],pairs=[['from','to'],['start','end'],['startDate','endDate'],['compareFrom','compareTo']];for(const [a,b]of pairs){const from=fields.find(x=>x.name===a),to=fields.find(x=>x.name===b);if(from?.value&&to?.value&&from.value>to.value)return 'La fecha Desde debe ser anterior o igual a Hasta.';}return '';}
function qa3FormError(form,text){let message=form.querySelector('[data-qa3-form-error]');if(!message){message=document.createElement('p');message.dataset.qa3FormError='1';message.className='qa3-form-error';message.setAttribute('role','alert');form.append(message);}message.textContent=text;return !text;}
window.addEventListener('submit',event=>{const form=event.target;if(!(form instanceof HTMLFormElement))return;const error=qa3RangeMessage(form)||(form.id==='user-form'?qa3ValidateUser(form):'');if(!error)return;event.preventDefault();event.stopImmediatePropagation();qa3FormError(form,error);},true);
const qa3HoursLoadBefore=loadHoursReport;loadHoursReport=async function(...args){const form=document.getElementById('hours-query');if(form){const error=qa3RangeMessage(form);qa3FormError(form,error);if(error)return;}return qa3HoursLoadBefore(...args);};
const qa3FieldLoadBefore=loadFieldReport;loadFieldReport=async function(...args){const form=document.getElementById('field-filter');if(form){const error=qa3RangeMessage(form);qa3FormError(form,error);if(error)return;}if(fieldFilters.from&&fieldFilters.to&&fieldFilters.from>fieldFilters.to){if(form)qa3FormError(form,'La fecha Desde debe ser anterior o igual a Hasta.');return;}return qa3FieldLoadBefore(...args);};
function qa3ValidateUser(form){const e=form.elements;for(const input of form.querySelectorAll('input,select,textarea'))input.setCustomValidity('');updatePersonalIdInput(form);if(e.personalId?.validationMessage)return e.personalId.validationMessage;const name=e.fullName||e.name,names=e.firstName||e.nombres,last=e.lastName||e.apellidos;if(name&&!name.value.trim())return 'Escribe el nombre completo.';if(names&&!names.value.trim()||last&&!last.value.trim())return 'Completa nombres y apellidos.';if(e.role?.value==='visitador'&&!e.supervisorId?.value)return 'Selecciona el supervisor responsable del visitador.';const alias=e.alternateUsername?.value.trim()||'';if(alias&&!/^[a-z0-9][a-z0-9._-]{2,79}$/.test(alias))return 'El usuario alternativo debe tener de 3 a 80 caracteres: letras sin acentos, números, punto, guion o guion bajo.';const phone=e.phone?.value.trim()||'';if(phone&&!/^[0-9]{8}$/.test(phone))return 'El teléfono debe contener exactamente 8 dígitos.';if(e.email?.value&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e.email.value))return 'Escribe un correo electrónico válido.';return '';}
function qa3UserFields(){const form=document.getElementById('user-form');if(!form)return;form.noValidate=true;const e=form.elements,supervisor=e.supervisorId;if(supervisor){supervisor.required=e.role?.value==='visitador';const label=supervisor.closest('label');if(label){let badge=label.querySelector('[data-qa3-required]');if(!badge){badge=document.createElement('span');badge.dataset.qa3Required='1';label.prepend(badge);}badge.textContent=supervisor.required?' * ':'';}if(!supervisor.required)supervisor.setCustomValidity('');}if(e.alternateUsername)e.alternateUsername.pattern='[a-z0-9][a-z0-9._\\-]{2,79}';if(e.phone){e.phone.type='tel';e.phone.inputMode='numeric';e.phone.pattern='[0-9]{8}';e.phone.maxLength=8;e.phone.placeholder='Ejemplo: 71234567';}for(const input of form.querySelectorAll('input,select'))if(!input.dataset.qa3Spanish){input.dataset.qa3Spanish='1';input.addEventListener('invalid',()=>{input.setCustomValidity(qa3ValidateUser(form)||'Revisa este campo antes de guardar.');});}}
const qa3OpenUserBefore=openUser;openUser=function(...args){const result=qa3OpenUserBefore(...args);qa3UserFields();return result;};
const qa3ManagerFieldsBefore=configureIncidentManagerUser;configureIncidentManagerUser=function(...args){const result=qa3ManagerFieldsBefore(...args);qa3UserFields();return result;};
window.addEventListener('change',event=>{const form=event.target.closest('#user-form');if(!form)return;if(event.target.name==='areas'&&form.elements.allServices)form.elements.allServices.checked=false;if(event.target.name==='allServices'&&event.target.checked)for(const box of form.querySelectorAll('[name=areas]'))box.checked=true;qa3UserFields();},true);
window.addEventListener('input',event=>{const form=event.target.closest('#user-form');if(form){event.target.setCustomValidity?.('');form.querySelector('[data-qa3-form-error]')?.remove();}},true);
function qa3UserActions(){if(state?.user?.role!=='admin')return;for(const edit of document.querySelectorAll('#content [data-cmd=editUser]')){const row=edit.closest('tr'),user=(state.users||[]).find(u=>String(u.ID)===String(edit.dataset.id));if(!row||!user||row.querySelector('[data-qa3-disable]')||user.Role==='admin'||String(user.Empleado_ID)===String(state.user.employeeId)||user.Activo===false||user.Activo==='NO')continue;const button=document.createElement('button');button.type='button';button.className='outline small';button.dataset.qa3Disable=user.Empleado_ID;button.textContent='Desactivar';edit.parentElement.append(button);}}
document.addEventListener('click',event=>{const button=event.target.closest('[data-qa3-disable]');if(!button)return;const id=button.dataset.qa3Disable,user=(state.users||[]).find(u=>u.Empleado_ID===id);showModal('Desactivar cuenta','<form id="qa3-disable-user" data-id="'+esc(id)+'"><p>Se bloqueará el acceso de <strong>'+esc(user?.Nombre||id)+'</strong> y se conservará su historial.</p><label>Motivo obligatorio<textarea name="motivo" required minlength="10" maxlength="1000"></textarea></label><p data-qa3-form-error role="alert"></p><div class="modal-foot"><button type="button" class="outline" data-cmd="close">Cancelar</button><button type="submit" class="danger">Confirmar desactivación</button></div></form>');});
window.addEventListener('submit',event=>{const form=event.target;if(form.id!=='qa3-disable-user')return;event.preventDefault();event.stopImmediatePropagation();const reason=form.elements.motivo.value.trim();if(reason.length<10){qa3FormError(form,'Indica un motivo de al menos 10 caracteres.');return;}const button=form.querySelector('[type=submit]');if(button.disabled)return;button.disabled=true;void(async()=>{try{const people=await registryPortal('personal'),person=people.find(p=>p.id===form.dataset.id);if(!person)throw Error('La cuenta ya no está disponible. Actualiza la tabla.');await registryPortal('bajaPersonal',{id:person.id,revision:person.revision,motivo:reason});closeModal();toast('Cuenta desactivada. Su historial se conserva.');await refresh();}catch(error){qa3FormError(form,error.message);}finally{button.disabled=false;}})();},true);
function qa3ServiceName(value){const service=(state?.services||[]).find(s=>s.id===value||s.tipo===value);return service?.nombre||opLabels[value]||value||'Servicio';}
opRoomsSelect=function(value=''){const rooms=state.user.role==='admin'?(opState?.rooms||[]).filter(r=>r.active):opCatalog.rooms||[];return opSelect('roomId','Sala y servicio',[['','Selecciona…'],...rooms.map(r=>[r.id,[r.branchName||r.name,qa3ServiceName(r.type),r.name!==r.branchName?r.name:''].filter(Boolean).join(' · ')])],value);};
function qa3DurationHours(value){const number=Number(value);if(!Number.isFinite(number))return String(value||'');const minutes=Math.round(number*60);return Math.floor(minutes/60)+' h '+String(minutes%60).padStart(2,'0')+' min';}
fieldHours=function(minutes){if(minutes==null)return 'Por revisar';const value=Math.round(Number(minutes));return Math.floor(value/60)+' h '+String(value%60).padStart(2,'0')+' min';};
function qa3CsvRows(){const stamps=['start','lunchStart','lunchEnd','end'],headers=['Fecha','ID','Nombre',...['Entrada','Inicio almuerzo','Fin almuerzo','Salida'].flatMap(s=>[s+' fecha ISO',s+' hora ISO',s+' UTC']), 'Permanencia minutos','Almuerzo minutos','Trabajo minutos','Exceso trabajo minutos','Exceso permanencia minutos','Estado'];const date=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/El_Salvador',year:'numeric',month:'2-digit',day:'2-digit'}),time=new Intl.DateTimeFormat('en-GB',{timeZone:'America/El_Salvador',hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false});return [headers,...filteredHours().map(row=>[row.date,row.person,row.name,...stamps.flatMap(k=>{const stamp=row[k],value=stamp?new Date(stamp):null;return value&&Number.isFinite(value.getTime())?[date.format(value),time.format(value),value.toISOString()]:['','',''];}),...[row.elapsedSeconds,row.lunchSeconds,row.workedSeconds,row.excessSeconds,row.elapsedExcessSeconds].map(v=>v==null?'':Math.round(v/60)),row.status])];}
exportHoursReport=function(){const cell=value=>'"'+String(value??'').replace(/^[=+@-]/,"'$&").replace(/"/g,'""')+'"',csv='\ufeff'+qa3CsvRows().map(row=>row.map(cell).join(',')).join('\r\n'),blob=new Blob([csv],{type:'text/csv;charset=utf-8'}),url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download='DoctorSV-Horas-'+document.getElementById('hours-query').elements.from.value+'.csv';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
function qa3TidyContent(){if(!state?.user)return;const content=document.getElementById('content');if(!content)return;const head=content.querySelector('.page-head'),timer=content.querySelector('[data-journey-timer]')?.closest('section.card');if(head&&timer&&head.compareDocumentPosition(timer)&Node.DOCUMENT_POSITION_PRECEDING)head.after(timer);const walker=document.createTreeWalker(content,4);let node;while((node=walker.nextNode())){if(node.parentElement.closest('script,style,input,textarea,select,svg'))continue;const text=node.textContent,next=text.replace(/\b1 incidencias\b/g,'1 incidencia').replace(/\b(\d+(?:[.,]\d+)?)\s+horas\b/gi,(_,n)=>qa3DurationHours(n.replace(',','.'))).replace(/Activa el GPS antes de iniciar tu jornada\.?/g,state?.jornada?.Inicio_Jornada?'Tu jornada está iniciada. Comprueba el estado de la captura.':'Comprueba tu ubicación antes de iniciar el tracking y la jornada.');if(text!==next)node.textContent=next;}}
function qa3GeoReset(message,error=false){qaGeoStatus=null;const panel=document.getElementById('qa-geo-state');if(panel){panel.dataset.inside='unknown';panel.dataset.error=String(error);const label=panel.querySelector('[data-qa-geo-label]');if(label){label.textContent=message;label.setAttribute('role',error?'alert':'status');}}for(const button of document.querySelectorAll('[data-cmd=startTrack],[data-cmd=mark]'))button.disabled=true;}
window.addEventListener('click',event=>{const button=event.target.closest('[data-qa-geo-check]');if(!button)return;event.preventDefault();event.stopImmediatePropagation();button.disabled=true;button.textContent='Comprobando…';qa3GeoReset('Obteniendo una ubicación nueva…');void getGPS({fresh:true}).then(gps=>qaGeoRequest('ubicacion',{gps})).then(qaGeoPaint).catch(error=>{qa3GeoReset(error.message,true);toast(error.message,true);}).finally(()=>{button.disabled=false;button.textContent='Comprobar ubicación';});},true);
const qa3DecorateBefore=qaDecorate;qaDecorate=function(...args){const result=qa3DecorateBefore(...args);qa3VersionLabels();qa3UserFields();qa3UserActions();qa3TidyContent();return result;};
const qa3PermitLoadBefore=loadPermitManagement;loadPermitManagement=async function(...args){const result=await qa3PermitLoadBefore(...args);qa3TidyContent();return result;};
const qa3IncidentLoadBefore=loadIncidentList;loadIncidentList=async function(...args){const result=await qa3IncidentLoadBefore(...args);qa3TidyContent();return result;};
qaDecorate();

function qa3CatalogLabels(){for(const service of state?.services||[]){if(service.id)opLabels[service.id]=service.nombre||service.id;if(service.prefijo)opLabels[service.prefijo]=service.nombre||service.id;}opLabels.ISBM=opLabels.ISBM||'ISBM';opLabels.PROC=opLabels.PROC||'Procedimientos';}
const qa3OpPaintBefore=opPaint;opPaint=function(...args){qa3CatalogLabels();const result=qa3OpPaintBefore(...args);qaDecorate();return result;};
const qa3CatalogDecorateBefore=qaDecorate;qaDecorate=function(...args){qa3CatalogLabels();return qa3CatalogDecorateBefore(...args);};
qa3CatalogLabels();

let qa3IncidentSummary=null;
function qa3AcceptCounts(result){if(result?.incidentSummary)qa3IncidentSummary={token,...result.incidentSummary};}
function qa3PaintCounts(){document.querySelectorAll('[data-qa3-case-counts]').forEach(box=>box.remove());}
const qa3CountsRequestBefore=managementRequest;managementRequest=async function(...args){const result=await qa3CountsRequestBefore(...args);qa3AcceptCounts(result);return result;};
const qa3CountsApiBefore=api;api=async function(...args){const result=await qa3CountsApiBefore(...args);qa3AcceptCounts(result);return result;};
const qa3CountsHubBefore=hubLoad;hubLoad=async function(...args){const result=await qa3CountsHubBefore(...args);qa3PaintCounts();return result;};
const qa3CountsListBefore=loadIncidentList;loadIncidentList=async function(...args){const result=await qa3CountsListBefore(...args);qa3PaintCounts();return result;};
const qa3CountsBellBefore=paintManagementBell;paintManagementBell=function(...args){document.querySelectorAll('[data-qa3-notice-label]').forEach(n=>n.remove());const result=qa3CountsBellBefore(...args);const button=document.getElementById('management-bell'),panel=document.getElementById('management-bell-panel');if(button){button.title=Number(managementBellData?.pendientes||0)+' notificaciones sin leer';button.setAttribute('aria-label',button.title);}if(panel&&!panel.querySelector('[data-qa3-notice-label]')){panel.querySelectorAll('[data-qa3-notice-label]').forEach(n=>n.remove());}qa3PaintCounts();return result;};

// Jornada: solo entrada y salida requieren sitio. Tracking: inicio y cierre en sitio.
function jornadaLocationRequired(button){const cmd=button.dataset.cmd,step=Number(button.dataset.step);if((state?.user?.accessRole||state?.user?.role)==='supervisor'&&(cmd==='stopTrack'||cmd==='mark'&&step===3))return false;return cmd!=='mark'||[0,3].includes(step);}
function jornadaPaintButtons(status=qaGeoStatus){
 if(window.DoctorAPK&&window.DoctorField30?.paintControls){DoctorField30.paintControls();return;}
 for(const button of document.querySelectorAll('[data-cmd=startTrack],[data-cmd=stopTrack],[data-cmd=mark]')){
  const cmd=button.dataset.cmd,step=Number(button.dataset.step),isMark=cmd==='mark';
  const sequenceBlocked=isMark&&(step!==Number(state.step)||step===0&&!state.track);
  const trackingBlocked=cmd==='startTrack'?!!state.track:cmd==='stopTrack'?(!state.track||trackingLockRemaining(state.track)>0):false;
  const grants=Array.isArray(status?.autorizaciones)?status.autorizaciones.filter(x=>x.hasta_inicio_jornada||Date.parse(x.vence_en)>Date.now()+(Date.parse(status.consultado_en||'')-Number(status.recibido_en||Date.now()))).map(x=>x.accion):(status?.excepciones||[]);
  const authorized=(cmd==='startTrack'||isMark&&step===0)&&grants.includes(isMark?'mark':'startTrack');
  const siteBlocked=!isMark&&jornadaLocationRequired(button)&&!status?.dentro&&!authorized;
  button.disabled=sequenceBlocked||trackingBlocked||siteBlocked;
  button.title=trackingBlocked&&cmd==='stopTrack'?'Antes de cumplir la jornada programada solicita el cierre a Admin.':siteBlocked?'Comprueba tu ubicación: debes estar en sitio o tener una excepción vigente de Admin.':isMark&&[1,2].includes(step)?'Puedes marcar el almuerzo desde cualquier lugar.':'';
 }
}
qaGeoPaint=function(status){status.recibido_en=Date.now();qaGeoStatus=status;const box=document.getElementById('qa-geo-state');if(box){box.dataset.inside=String(!!status.dentro);box.querySelector('[data-qa-geo-label]').textContent=status.dentro?'Estás en '+status.nombre+' · a '+Math.round(status.distancia_m)+' m':'Fuera de sitio. El más cercano es '+status.nombre+' · a '+Math.round(status.distancia_m)+' m. El almuerzo puede marcarse aquí. '+(status.excepciones?.length?'Excepción autorizada: '+status.excepciones.map(x=>x==='startTrack'?'iniciar tracking':x==='mark'?'marcación de jornada':'visita').join(' y ')+'.':'Para iniciar o finalizar debes estar en un sitio.');}jornadaPaintButtons(status);};
const jornadaResetBefore=qa3GeoReset;
qa3GeoReset=function(message,error=false){jornadaResetBefore(message,error);jornadaPaintButtons(null);};
const jornadaDecorateBefore=qaGeoDecorate;
qaGeoDecorate=function(...args){jornadaDecorateBefore(...args);const box=document.getElementById('qa-geo-state');if(box&&!box.querySelector('[data-jornada-rule]')){const note=document.createElement('p');note.dataset.jornadaRule='1';note.className='tiny muted';note.textContent='Jornada: inicio y salida en un sitio identificado; inicio y regreso de almuerzo en cualquier lugar. Tracking: inicio y finalización en sitio. Antes de cumplir la jornada programada, solo Admin puede autorizar el cierre.';box.append(note);}jornadaPaintButtons();};
const jornadaTrackingLockBefore=decorateTrackingLock;
decorateTrackingLock=function(...args){jornadaTrackingLockBefore(...args);jornadaPaintButtons();};
const jornadaApiBefore=api;
api=async function(action,data={}){if(action==='stopTrack'){if(trackingLockRemaining(state?.track)>0)throw Error('Solicita a Admin el cierre anticipado del tracking.');data={...data,gps:await getGPS()};}return jornadaApiBefore(action,data);};
nativeStop=async function(){
 if(!state.track)throw Error('No hay tracking activo.');
 const track=state.track;if(trackingLockRemaining(track)>0)throw Error('Solicita a Admin el cierre anticipado del tracking.');
 // No detener el servicio nativo antes de que el servidor confirme sitio y cierre.
 await api('stopTrack',{sessionId:track.ID});
 if(isRealAndroidTracking())try{await window.doctorNative('stop');}catch(_){toast('Cierre confirmado. El teléfono sincronizará los puntos pendientes.');}
 state.track=null;watch=null;qaGeoStatus=null;render();toast('Tracking finalizado en un sitio identificado.');
};
const jornadaManagementBefore=managementRequest;
managementRequest=async function(action,data={}){const result=await jornadaManagementBefore(action,data);if(action==='trackingAdmin'&&data.accion==='panel'&&Array.isArray(result))return result.map(row=>({...row,nombre:row.nombre+(row.solicitud_cierre?' · SOLICITA CIERRE: '+row.solicitud_cierre.motivo:'')}));return result;};
qaGeoDecorate();

// QA4: una sola versión visible, estados de espera, duraciones y avisos coherentes.
qa3VersionLabels=function(){const version=qaInstalledVersionName();if(!version)return;if(state)state.version=version;for(const old of document.querySelectorAll('#native-build,.qa3-app-version'))old.remove();for(const host of [document.getElementById('qa-login-form'),document.querySelector('#nav .ordered-footer')||document.getElementById('nav')]){if(!host)continue;const label=document.createElement('small');label.className='qa4-app-version';label.textContent='Versión '+version;if(!host.querySelector('.qa4-app-version'))host.append(label);}for(const label of document.querySelectorAll('#version,.qa4-app-version'))label.textContent='Versión '+version;};
function qa4Durations(root){if(!root)return;const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);let node;while((node=walker.nextNode())){if(node.parentElement?.closest('script,style,input,textarea,select,code,pre'))continue;const value=node.textContent,next=value.replace(/\b(\d+(?:[.,]\d+)?)\s+horas?\b/gi,(_,n)=>qa3DurationHours(n.replace(',','.')));if(next!==value)node.textContent=next;}}
const qa4TidyBefore=qa3TidyContent;qa3TidyContent=function(...args){const result=qa4TidyBefore(...args);qa4Durations(document.getElementById('modal-body'));return result;};
const qa4ModalBefore=showModal;showModal=function(...args){const result=qa4ModalBefore(...args);qa4Durations(document.getElementById('modal-body'));return result;};
// El aviso usa la misma fuente de no leídos que la campana; no vuelve a avisar por filas ya leídas.
pollIncidents=async function(){if(incidentPolling||!state?.incidentsReady||!token||document.hidden||!state.user||state.user.mustChangePassword)return;incidentPolling=true;const session=token;try{const [result,notices]=await Promise.all([api('incidentAlerts'),managementRequest('managementNotifications',{op:'listar'})]);if(session!==token||!state)return;const unread=(notices.rows||[]).filter(n=>!n.leido_en&&['ACTUALIZACION','ESCALAMIENTO','RESOLUCION'].includes(n.tipo)),allowed=new Set(unread.map(n=>String(n.referencia)));const rows=(result.rows||[]).filter(n=>allowed.has(String(n.Incidencia_ID||n.Folio||n.ID)));const identity=state.user.id;if(incidentIdentity!==identity){incidentIdentity=identity;incidentSeen=new Set(rows.map(n=>n.ID));}else{const fresh=rows.filter(n=>!incidentSeen.has(n.ID));if(Number(notices.pendientes)>0&&fresh.length)toast('Hay una actualización sin leer en tus incidencias. Abre la bandeja.');rows.forEach(n=>incidentSeen.add(n.ID));}incidentAlertsData={...result,rows};paintIncidentAlerts();}catch(_){}finally{incidentPolling=false;}};
const qa4ApiBefore=api;api=async function(action,data={}){const result=await qa4ApiBefore(action,data);if(action==='boot'&&result&&typeof result==='object')result.version=qaInstalledVersionName()||result.version;return result;};
// Consulta pendiente al navegar no debe dejar vacío el tablero hasta el siguiente sondeo.
let qa4EscalationPending=false,qa4EscalationForeground=false;
loadEscalations=async function(quiet=false){
 if(!token||!escalationStaff()||document.hidden)return;const board=view==='escalados';
 if(escalationBusy){if(!board)return;if(qa4EscalationForeground){qa4EscalationPending=true;return;}escalationSeq++;escalationBusy=false;}
 if(escalationSession!==token){escalationSession=token;escalationRows.clear();escalationFilters={query:'',estado:'',page:0};}
 const ids=[...new Set([...document.querySelectorAll('#content [data-inc="open"],#content [data-hub="incident"]')].map(b=>b.dataset.id).filter(Boolean))].slice(0,200);if(!board&&!ids.length)return;
 escalationBusy=true;qa4EscalationForeground=board;const session=token,seq=++escalationSeq,filters=board?{...escalationFilters}:{};const status=document.getElementById('escalation-status');if(board&&!quiet&&status)status.textContent='Cargando incidencias escaladas…';
 try{const data=await escalationRequest({op:board?'listar':'avisos',...filters,...(!board?{ids}:{})});if(session!==token||seq!==escalationSeq)return;escalationRows=new Map((data.rows||[]).map(r=>[r.folio,r]));escalationLast=Date.now();decorateEscalationRows();if(board&&view==='escalados')paintEscalations(data);}
 catch(error){if(view==='escalados'&&status)status.textContent=error.message;}
 finally{if(seq===escalationSeq){escalationBusy=false;qa4EscalationForeground=false;if(qa4EscalationPending){qa4EscalationPending=false;if(session===token&&view==='escalados')queueMicrotask(()=>loadEscalations());}}}
};
// Eliminación individual con confirmación: menú separado para evitar pulsaciones accidentales.
function qa4DeleteControls(){if(!adminTrashAllowed()){document.querySelectorAll('[data-qa4-delete]').forEach(n=>n.closest('details')?.remove());return;}for(const control of document.querySelectorAll('#content [data-inc="open"],#content [data-hub="incident"],#content [data-escalation-open],#content [data-permit-detail]')){const row=control.closest('tr');if(!row||row.querySelector('[data-qa4-delete]'))continue;const ref=control.dataset.id||control.dataset.escalationOpen||control.dataset.permitDetail;if(!ref)continue;const entity=control.dataset.permitDetail?'permisos':'incidencias';if(entity==='permisos'&&row.querySelector('[data-admin-delete-entity]'))continue;const menu=document.createElement('details');menu.className='qa4-row-actions';menu.innerHTML='<summary>Más acciones</summary><button type="button" class="outline small" data-qa4-delete="'+entity+'" data-reference="'+esc(ref)+'">'+recordTrashIcon+' Eliminar '+(entity==='permisos'?'permiso':'incidencia')+'</button>';row.lastElementChild.append(menu);}}
const qa4DecorateBefore=qaDecorate;qaDecorate=function(...args){const result=qa4DecorateBefore(...args);qa4DeleteControls();qa4Durations(document.getElementById('modal-body'));return result;};
const qa4TrashBefore=decorateRecordTrash;decorateRecordTrash=function(...args){const result=qa4TrashBefore(...args);qa4DeleteControls();return result;};
window.addEventListener('click',event=>{const button=event.target.closest('[data-qa4-delete]');if(!button)return;event.preventDefault();event.stopImmediatePropagation();if(adminTrashAllowed())void openRecordTrash(button.dataset.qa4Delete,button.dataset.reference);},true);
const qa4Style=document.createElement('style');qa4Style.textContent='.qa4-app-version{display:block;font-size:11px;line-height:1.5;color:var(--muted,#66778b);margin:10px 0}.qa4-row-actions{margin-top:12px;padding-top:10px;border-top:1px solid var(--line,#dce5ee)}.qa4-row-actions summary{font-size:12px;cursor:pointer}.qa4-row-actions button{color:#a33d55!important;background:#fff5f7!important;margin-top:8px!important}.admin-record-delete-toolbar{display:flex;justify-content:flex-end;padding:10px;margin-bottom:14px;border:1px solid var(--line,#dce5ee);border-radius:10px}';document.head.append(qa4Style);
qa3VersionLabels();
loadManagementBell=async function(op='listar',notice=null){if(!managementBellAllowed()||!token||document.hidden)return;if(managementBellBusy&&op==='listar'){managementBellDirty=true;return;}if(op==='listar')managementBellBusy=true;const session=token;try{const result=await managementRequest('managementNotifications',{op,type:notice?.tipo,ref:notice?.referencia});if(session!==token||!managementBellAllowed())return;const fresh=(result.rows||[]).filter(n=>!n.leido_en&&!managementBellSeen.has(n.tipo+'|'+n.referencia+'|'+n.creado_en));if(managementBellBooted&&Number(result.pendientes)>0&&fresh.length)dsvNoticeAlert(fresh);if(managementBellBooted&&Number(result.pendientes)>0&&fresh.length)toast(fresh.length===1?fresh[0].titulo+' · '+fresh[0].referencia:fresh.length+' nuevas notificaciones sin leer.');managementBellBooted=true;(result.rows||[]).forEach(n=>managementBellSeen.add(n.tipo+'|'+n.referencia+'|'+n.creado_en));managementBellData=result;managementBellLast=Date.now();paintManagementBell();}catch(_){}finally{if(op==='listar'){managementBellBusy=false;if(managementBellDirty){managementBellDirty=false;scheduleManagementBell();}}}};
const qa4DetailTrashBefore=addDetailTrash;addDetailTrash=function(...args){qa4DetailTrashBefore(...args);const old=document.querySelector('#modal-body details.admin-record-delete-toolbar');if(old){const bar=document.createElement('section');bar.className=old.className;bar.setAttribute('aria-label','Acción exclusiva de Admin');for(const button of old.querySelectorAll('button'))bar.append(button);old.replaceWith(bar);}};

// Las búsquedas reconstruyen opciones: option.hidden no funciona de forma uniforme en selectores móviles.
function filterSearchText(text){return String(text||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();}
const filtersHubLoadBefore=hubLoad;hubLoad=function(quiet=false,...args){const focused=document.activeElement;if(quiet&&focused&&focused.closest('#content form')&&focused.matches('input,select,textarea'))return Promise.resolve();return filtersHubLoadBefore(quiet,...args);};
const filtersDecorateBefore=qaDecorate;qaDecorate=function(...args){const result=filtersDecorateBefore(...args);for(const form of document.querySelectorAll('#content form'))if(form.id!=='user-form'&&(/filter|query|range|history/.test(form.id)||form.querySelector('[name=from],[name=startDate]'))){if(!form.matches('.op-form')&&!form.querySelector('.grid,.op-grid,.filters'))form.classList.add('qa-filter-grid');}decorateSearches();return result;};
const filtersUpdateApiBefore=api;api=async function(action,data={}){if(action==='updateInfo')data={...data,refresh:true};return filtersUpdateApiBefore(action,data);};
qaDecorate();
window.addEventListener('click',event=>{if(!event.target.closest('[data-module-update]'))return;event.preventDefault();event.stopImmediatePropagation();task(async()=>{showModal('Actualizaciones','<p role="status">Consultando la versión publicada…</p>');try{const release=await api('updateInfo');showModal('Actualizaciones','<p>Versión Android publicada: <strong>'+esc(release.versionName)+'</strong></p><p>La versión disponible se consulta en el manifiesto de GitHub.</p><p>'+esc(release.notes||'')+'</p><a class="button outline" href="'+esc(release.url)+'" target="_blank" rel="noopener">Descargar APK '+esc(release.versionName)+'</a>');}catch(error){showModal('Actualizaciones','<p role="alert">'+esc(error.message)+'</p><p>Cierra este cuadro y vuelve a consultar.</p>');}});},true);

const adminEntityNames={incidencias:'incidencia',permisos:'permiso',rutas:'ruta',usuarios:'usuario',sucursales:'sucursal',formularios:'formulario'};
function adminDeleteTarget(control){
 if(control.matches('[data-cmd=routeInfo]'))return {entity:'rutas',id:String(control.dataset.id||'').replace(/^v2:/,'')};
 if(control.matches('[data-cmd=editUser]')){const user=(state.users||[]).find(u=>String(u.ID)===String(control.dataset.id));const id=user?.Empleado_ID||(/^(pendiente|pending):/.test(control.dataset.id||'')?control.dataset.id.split(':').at(-1):'');return id&&id!==state.user.employeeId?{entity:'usuarios',id}:null;}
 if(control.matches('[data-hub=branch-edit]'))return {entity:'sucursales',id:String(control.dataset.id||'').split(':').at(-1)};
 if(control.dataset.escalationOpen)return {entity:'incidencias',id:control.dataset.escalationOpen};
 const target=recordTrashControl(control);return target?{entity:target.entity,id:target.reference}:null;
}
function adminDeleteDecorate(){
 if(!adminTrashAllowed()){document.querySelectorAll('[data-admin-remove]').forEach(n=>n.remove());return;}
 for(const control of document.querySelectorAll('#content [data-cmd=editUser],#content [data-hub=branch-edit],#content [data-escalation-open],#content [data-inc=open],#content [data-hub=incident],#content [data-permit-detail],#content [data-cmd=routeInfo],#content [data-cmd=detail][data-table]')){
  const target=adminDeleteTarget(control),row=control.closest('tr');if(!target?.id||!row||row.querySelector('[data-admin-remove]'))continue;
  if(['rutas','permisos'].includes(target.entity)&&row.querySelector('[data-admin-delete-entity]'))continue;
  if(target.entity==='rutas')row.querySelectorAll('[data-emergency=cancel]').forEach(n=>n.remove());
  row.querySelectorAll('.qa4-row-actions').forEach(n=>n.remove());const button=document.createElement('button');button.type='button';button.className='outline small admin-remove-action';button.dataset.adminRemove=target.entity;button.dataset.reference=target.id;button.title='Eliminar '+adminEntityNames[target.entity]+' '+target.id;button.setAttribute('aria-label',button.title);button.innerHTML=recordTrashIcon+'<span>Eliminar</span>';row.lastElementChild.append(button);
 }
 const form=document.getElementById('admin-trash-select');if(form){for(const [value,label]of [['usuarios','Usuarios'],['sucursales','Sucursales'],['formularios','Formularios']])if(![...form.elements.entidad.options].some(o=>o.value===value))form.elements.entidad.add(new Option(label,value));adminDeleteScope(form);}
}
qa4DeleteControls=adminDeleteDecorate;
function adminDeleteScope(form){const catalog=['usuarios','sucursales','formularios'].includes(form.elements.entidad.value),scope=form.elements.scope,all=[...scope.options].find(o=>o.value==='all');if(all)all.disabled=catalog;if(catalog){scope.value='one';form.elements.referencia.disabled=false;form.elements.referencia.required=true;}form.elements.referencia.placeholder=catalog?'ID del usuario o sucursal':'Folio de incidencia, permiso o ID de ruta';}
window.addEventListener('change',event=>{const form=event.target.closest('#admin-trash-select');if(form&&event.target.name==='entidad')adminDeleteScope(form);},true);
openRecordTrash=async function(entity,reference){
 if(!adminTrashAllowed()||inlineTrashOpening||!adminEntityNames[entity]||!reference)return;inlineTrashOpening=true;const session=token;
 try{const preview=await managementRequest('adminTrash',{op:'prever',entidad:entity,referencia:reference});if(session!==token||!adminTrashAllowed())return;if(preview.total!==1)throw Error('El registro ya no está disponible. Actualiza la lista.');adminTrashDraft={entidad:entity,referencia:reference,esperados:1,requestId:crypto.randomUUID()};const catalog=['usuarios','sucursales','formularios'].includes(entity),text=catalog?'Se retirará del catálogo y quedará inactivo. Se conservará su historial y podrás recuperarlo desde la papelera.':'Se retirará el registro con su información relacionada. Podrás recuperarlo desde la papelera.';
 showModal('Eliminar '+adminEntityNames[entity],'<form id="admin-trash-confirm"><div class="record-delete-summary">'+recordTrashIcon+'<div><strong>'+esc(reference)+(preview.nombre?' · '+esc(preview.nombre):'')+'</strong><p>'+text+'</p></div></div><label>Motivo obligatorio<textarea name="motivo" required minlength="10" maxlength="1500" placeholder="Explica por qué se elimina"></textarea></label><label>Escribe ELIMINAR '+esc(entity.toUpperCase())+'<input name="confirmacion" required autocomplete="off" placeholder="ELIMINAR '+esc(entity.toUpperCase())+'"></label><div class="modal-foot"><button type="button" class="outline" data-cmd="close">Cancelar</button><button type="submit" class="danger">'+recordTrashIcon+' Eliminar '+adminEntityNames[entity]+'</button></div></form>');
 }catch(error){toast(error.message,true);}finally{inlineTrashOpening=false;}
};
window.addEventListener('click',event=>{const control=event.target.closest('[data-admin-remove]');if(!control)return;event.preventDefault();event.stopImmediatePropagation();if(adminTrashAllowed())void openRecordTrash(control.dataset.adminRemove,control.dataset.reference);},true);
let adminCatalogRefresh=false;const adminRemoveRequestBefore=managementRequest;managementRequest=async function(action,data={}){const result=await adminRemoveRequestBefore(action,data);if(action==='adminTrash'&&['eliminar','restaurar'].includes(data.op))adminCatalogRefresh=true;return result;};
const adminHistoryBefore=loadAdminTrashHistory;loadAdminTrashHistory=async function(...args){if(adminCatalogRefresh){adminCatalogRefresh=false;await refresh();return;}return adminHistoryBefore(...args);};
function compactExecutiveFilters(){const form=document.getElementById('ax-filters');if(!form)return;form.classList.remove('qa-filter-grid');if(!form.querySelector('.admin-executive-filter-title')){const title=document.createElement('div');title.className='admin-executive-filter-title';title.innerHTML=peopleTodayIcon('search')+'<div><strong>Filtros del tablero</strong><small>Selecciona el alcance y el período de consulta</small></div>';form.prepend(title);}let actions=form.querySelector('.admin-executive-filter-actions');if(!actions){const buttons=[...form.children].filter(n=>n.tagName==='BUTTON');if(buttons.length){actions=document.createElement('div');actions.className='admin-executive-filter-actions';form.append(actions);buttons.forEach(b=>actions.append(b));}}}
const adminCompactDecorateBefore=qaDecorate;qaDecorate=function(...args){const result=adminCompactDecorateBefore(...args);compactExecutiveFilters();adminDeleteDecorate();return result;};
const adminPaintEscalationsBefore=paintEscalations;paintEscalations=function(...args){const result=adminPaintEscalationsBefore(...args);adminDeleteDecorate();return result;};
qaDecorate();

function qaInstalledVersionName(){
 try{const value=JSON.parse(window.DoctorAndroid.appVersion());if(typeof value.name==='string'&&/^\d+(?:\.\d+){3}$/.test(value.name)&&Number.isSafeInteger(value.code)&&value.code>0)return value.name;}catch(_){}
 return window.DoctorAndroid?'':globalThis.APP_VERSION?.name||'';
}

let compactPdfLibrary=null;
async function compactPdfLibraryBytes(){
 if(!compactPdfLibrary)compactPdfLibrary=(async()=>{let response;if(window.DoctorAndroid){try{response=await fetch('vendor/pdf-lib-1.17.1.min.js');if(!response.ok)response=null;}catch(_){}}
 if(!response){response=await fetch('vendor/pdf-lib-1.17.1.min.js',{headers:window.doctorManagementHeaders,signal:AbortSignal.timeout(15000)});if(!response.ok)throw Error('Compresor PDF no disponible');}
 return new Uint8Array(await response.arrayBuffer());})().catch(error=>{compactPdfLibrary=null;throw error;});
 return compactPdfLibrary;
}
async function compactPdfBlob(file){
 if(typeof Worker!=='function')return file;
 let worker,workerUrl,timer;
 try{const library=await compactPdfLibraryBytes();const code=`self.onmessage=async event=>{try{const bytes=new Uint8Array(event.data);let tail='';for(let offset=0;offset<bytes.length;offset+=65536){const text=tail+new TextDecoder('latin1').decode(bytes.subarray(offset,offset+65536));if(text.includes('/ByteRange')){self.postMessage(null);return;}tail=text.slice(-16);}const document=await PDFLib.PDFDocument.load(bytes,{updateMetadata:false,throwOnInvalidObject:true});if(document.isEncrypted){self.postMessage(null);return;}const pages=document.getPageCount(),fields=document.getForm().getFields().length;const result=await document.save({useObjectStreams:true,addDefaultPage:false,updateFieldAppearances:false,objectsPerTick:20});const check=await PDFLib.PDFDocument.load(result,{updateMetadata:false,throwOnInvalidObject:true});if(check.getPageCount()!==pages||check.getForm().getFields().length!==fields||result.byteLength>=bytes.byteLength){self.postMessage(null);return;}self.postMessage(result.buffer,[result.buffer]);}catch(_){self.postMessage(null);}};`;
 workerUrl=URL.createObjectURL(new Blob([library,'\n',code],{type:'application/javascript'}));worker=new Worker(workerUrl);
 return await new Promise(async resolve=>{let finished=false;const done=value=>{if(finished)return;finished=true;clearTimeout(timer);resolve(value);};timer=setTimeout(()=>done(file),30000);worker.onmessage=e=>done(e.data&&e.data.byteLength<file.size?new Blob([e.data],{type:'application/pdf'}):file);worker.onerror=()=>done(file);try{const bytes=await file.arrayBuffer();worker.postMessage(bytes,[bytes]);}catch(_){done(file);}});
 }catch(_){return file;}finally{clearTimeout(timer);worker?.terminate();if(workerUrl)URL.revokeObjectURL(workerUrl);}
}

// La foto se prepara una vez por File; los reintentos conservan exactamente los mismos bytes.
const compactPhotoCache=new WeakMap();
async function compactEvidenceFile(file){
 if(!file)return null;
 if(file.size>20*1024*1024)throw Error('El archivo no debe superar 20 MB.');
 if(!file.size)throw Error('El archivo está vacío.');
 const ext=file.name.split('.').at(-1)?.toLowerCase(),mime=file.type||({pdf:'application/pdf',jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png'}[ext]);
 if(!['application/pdf','image/jpeg','image/png'].includes(mime))throw Error('Adjunta PDF, JPG o PNG.');
 let output=file,name=file.name,type=mime;
 if(mime==='application/pdf')output=await compactPdfBlob(file);
 if(mime.startsWith('image/')&&file.size>100*1024){
  let image,objectUrl,canvas;
  try{
   if(typeof createImageBitmap==='function')image=await createImageBitmap(file);
   else {objectUrl=URL.createObjectURL(file);image=await new Promise((resolve,reject)=>{const img=new Image();img.onload=()=>resolve(img);img.onerror=()=>reject(Error('No se pudo abrir la imagen.'));img.src=objectUrl;});}
   const width=image.width||image.naturalWidth,height=image.height||image.naturalHeight;
   if(!width||!height||width*height>64000000)throw Error('La imagen supera las dimensiones admitidas. Selecciona una foto de menor resolución.');
   canvas=document.createElement('canvas');
   const ctx=canvas.getContext('2d',{alpha:false});if(!ctx)throw Error('No se pudo preparar la foto.');
   for(const [edge,quality] of [[960,.64],[960,.54],[768,.54],[640,.50],[480,.50],[320,.50]]){const scale=Math.min(1,edge/Math.max(width,height));canvas.width=Math.max(1,Math.round(width*scale));canvas.height=Math.max(1,Math.round(height*scale));ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(image,0,0,canvas.width,canvas.height);const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',quality));if(!blob)throw Error('No se pudo comprimir la foto.');if(blob.size<output.size){output=blob;type='image/jpeg';name=file.name.replace(/\.[^.]+$/,'')+'.jpg';}if(output.size<=100*1024)break;}
  }finally{image?.close?.();if(objectUrl)URL.revokeObjectURL(objectUrl);if(canvas){canvas.width=1;canvas.height=1;}}
 }
 return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve({name,mime:type,base64:String(reader.result).split(',')[1]});reader.onerror=()=>reject(Error('No se pudo leer el archivo. Vuelve a seleccionarlo.'));reader.readAsDataURL(output);});
}
readFile=async function(form){const file=form.querySelector('[type="file"]')?.files[0];if(!file)return null;if(!compactPhotoCache.has(file)){const pending=compactEvidenceFile(file).catch(error=>{compactPhotoCache.delete(file);throw error;});compactPhotoCache.set(file,pending);}return compactPhotoCache.get(file);};
function compactPreviewImages(root=document){for(const img of root.querySelectorAll('img')){if(img.closest('#nav,.brand,#login'))continue;img.loading='lazy';img.decoding='async';}}
const compactDecorateBefore=qaDecorate;qaDecorate=function(...args){const result=compactDecorateBefore(...args);compactPreviewImages();return result;};

const qaLayoutStyle=document.createElement('style');qaLayoutStyle.textContent="/* Layout, feedback and semantic action colors shared by web and Android. */\n#qa-login-form{display:grid;gap:10px}#qa-login-form label{margin:10px 0 0}#qa-login-form .qa-login-hint{font-size:12px;line-height:1.5;color:var(--muted,#62728a)}#qa-login-form .qa-password{display:flex;align-items:stretch;gap:8px;min-width:0}#qa-login-form .qa-password input{flex:1;min-width:0}#qa-login-form [data-qa-password]{flex:0 0 auto;font-size:12px;padding:9px}#qa-login-form #login-submit{display:block!important;width:100%;margin-top:15px;min-height:48px}#login-message.qa-login-error{font-size:14px!important;font-weight:600!important;color:#a93648!important;background:#fff0f2;border:1px solid #eab7c0;padding:12px;border-radius:10px;line-height:1.6}#native-build,#version{display:none!important}\nhtml.doctor-pearl body #content #sv-form-builder .bar .brand{display:none!important}html.doctor-pearl body #content #sv-form-builder .bar{justify-content:flex-end!important}\n.qa-date-control{display:flex;position:relative;align-items:stretch;gap:6px;min-width:0;width:100%}.qa-date-control>input[type=text]{flex:1;min-width:0}.qa-date-control>.qa-calendar{flex:0 0 43px;width:43px;min-width:43px;padding:8px!important;display:flex;align-items:center;justify-content:center}.qa-date-control>.qa-calendar svg{width:19px;height:19px}.qa-date-control>input.qa-native-date{position:absolute!important;right:0!important;bottom:0!important;width:1px!important;height:1px!important;min-height:1px!important;padding:0!important;opacity:0!important;pointer-events:none!important}\n.qa-query-state{display:flex;gap:12px;align-items:center;min-height:115px}.qa-query-state p{margin:0}.qa-query-error{border-left:4px solid #ad445b!important}.qa-query-error p{overflow-wrap:anywhere}.qa-query-error h3{font-size:17px}.qa-query-error button{margin-top:8px}.qa-incident-notice{display:block;width:100%;text-align:left;margin:8px 0}.qa-incident-notice small{display:block;margin-top:6px}.qa-table-hint{display:block;font-size:11px;line-height:1.5;color:var(--muted,#62728a);margin:8px 0}.qa-danger-actions{padding:12px;border:1px solid #d7dfe9;border-radius:10px;margin:10px 0}.qa-danger-actions summary{cursor:pointer;font-size:12px;color:var(--muted,#62728a)}.qa-danger-actions button{margin-top:12px}\nhtml.doctor-pearl body #app #content :is(#ax-root,.op-form,.op-grid,.ax-filters,.ax-range,.hub-filters) label{min-width:0;max-width:100%}html.doctor-pearl body #app #content :is(.ax-filters,.op-grid,.hub-filters){grid-template-columns:repeat(auto-fit,minmax(min(100%,230px),1fr));gap:14px}html.doctor-pearl body #app #content :is(.ax-filters,.ax-range,.op-grid,.op-form,.hub-filters) select{min-width:0;width:100%;padding-right:32px!important;text-overflow:ellipsis;min-height:45px}html.doctor-pearl body #app #content .table-wrap{max-width:100%;overflow-x:auto;scrollbar-gutter:stable}.people-table th,.attendance-table th{white-space:normal;line-height:1.4;min-width:95px}\nhtml.doctor-pearl body #app #content button[data-permit-action=PREAPROBAR]{background:#8057a5!important;color:#fff!important}html.doctor-pearl body #app #content button[data-permit-action=APROBAR]{background:#14836f!important;color:#fff!important}html.doctor-pearl body #app #content button[data-permit-action=RECHAZAR]{background:#b14b63!important;color:#fff!important}\n@media(max-width:900px){html.doctor-pearl body #app #sidebar{display:flex!important;flex-direction:column!important;position:fixed!important;top:0!important;bottom:0!important;left:0!important;width:min(88vw,330px)!important;height:100dvh!important;max-height:100dvh!important;overflow:hidden!important;z-index:1100!important;padding-top:0!important}html.doctor-pearl body #app #sidebar>.logo,html.doctor-pearl body #app #sidebar>.doctor-side-account{flex:0 0 auto}html.doctor-pearl body #app #sidebar #nav{display:block!important;flex:1 1 auto!important;min-height:0!important;height:auto!important;max-height:none!important;overflow-y:auto!important;overflow-x:hidden!important;overscroll-behavior:contain;padding-bottom:max(22px,env(safe-area-inset-bottom))!important}html.doctor-pearl body #app #sidebar #doctor-rail-nav{display:none!important}html.doctor-pearl body #app #sidebar #nav :is(details.ordered-module,.nav-module){display:block!important;max-height:none!important;height:auto!important;overflow:visible!important;width:100%!important}html.doctor-pearl body #app #sidebar #nav button{display:flex!important;align-items:center!important;min-height:46px!important;width:100%!important;height:auto!important;max-height:none!important;white-space:normal!important;overflow:visible!important;line-height:1.45!important;padding:11px!important;gap:10px!important}html.doctor-pearl body #app #sidebar #nav button>span{display:block!important;visibility:visible!important;max-width:none!important;min-width:0!important;white-space:normal!important;overflow-wrap:anywhere!important;opacity:1!important}html.doctor-pearl body #app #sidebar #nav summary{display:block!important;white-space:normal!important}html.doctor-pearl body #app #sidebar #nav .ordered-footer{display:block!important}html.doctor-pearl body #app #sidebar .doctor-rail-brand{display:none!important}html.doctor-pearl body #app #menu-shade{z-index:1099!important}html.doctor-pearl body.nav-open #app #sidebar{transform:translateX(0)!important}html.doctor-pearl body:not(.nav-open) #app #sidebar{transform:translateX(-105%)!important;pointer-events:none!important}html.doctor-pearl body #menu-toggle{z-index:1101!important}body.nav-open #management-bell-panel{display:none!important}body.nav-open #toast{visibility:hidden!important}#toast{max-width:calc(100vw - 32px)!important;right:16px!important;bottom:max(16px,env(safe-area-inset-bottom))!important;top:auto!important;z-index:1080!important}html.doctor-pearl body #app #content .ax-filters{grid-template-columns:minmax(0,1fr)!important}.topbar .desktop-title{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}}\nhtml.doctor-pearl body #app #content :is(.people-table,.attendance-table) th{white-space:normal!important;overflow:visible!important;text-overflow:clip!important;line-height:1.5!important;min-width:95px!important}\n:is(html.theme-dark,body.hub-dark) #login-message.qa-login-error{background:#000!important;color:#ffb8c4!important;border-color:#95485a!important}:is(html.theme-dark,body.hub-dark) :is(.qa-query-state,.qa-query-error,.qa-danger-actions){background:#000!important;color:#eee!important;border-color:#444!important}\n\n.qa2-permit-document{min-width:0;max-width:100%;padding:18px;margin:16px 0;border:1px solid var(--line,#d9e2ee);border-radius:14px;background:var(--card,#fff)}.qa2-permit-document p{overflow-wrap:anywhere;line-height:1.5}.qa2-permit-document img{display:block;max-width:100%;max-height:440px;object-fit:contain;border-radius:10px;margin:12px auto}.qa2-permit-document object{display:block;width:100%;height:400px;border:0;margin:12px 0}.qa2-permit-document a{display:inline-flex;margin-top:10px;max-width:100%;white-space:normal;overflow-wrap:anywhere}:is(html.theme-dark,body.hub-dark) .qa2-permit-document{background:#000;color:#eee;border-color:#444}@media(max-width:600px){.qa2-permit-document{padding:12px}.qa2-permit-document object{height:300px}.qa2-permit-document img{max-height:320px}}\n\nhtml.doctor-pearl body #login #qa-login-form{min-width:0;max-width:100%;width:100%}html.doctor-pearl body #login #qa-login-form .qa-password{display:grid!important;grid-template-columns:minmax(0,1fr) auto!important;gap:8px!important;width:100%!important;min-width:0!important;max-width:100%!important}html.doctor-pearl body #login #qa-login-form .qa-password input{display:block!important;width:100%!important;min-width:0!important;max-width:100%!important;height:48px!important;box-sizing:border-box!important}html.doctor-pearl body #login #qa-login-form [data-qa-password]{width:auto!important;min-width:68px!important;max-width:90px!important;min-height:48px!important;margin:0!important;white-space:nowrap!important;padding:8px!important}.qa3-app-version{display:block;margin:12px 0 6px;font-size:11px!important;line-height:1.4;color:var(--muted,#66778b)}.qa3-form-error{color:#a32d45!important;font-weight:600;font-size:13px;line-height:1.5;padding:10px 0;width:100%;grid-column:1/-1}#qa-geo-state[data-error=true]{border-color:#b34b61!important}#qa-geo-state[data-error=true] [data-qa-geo-label]{color:#a32d45!important}#permit-management-result .table-wrap{width:100%;max-width:100%;overflow:auto;scrollbar-gutter:stable}#permit-management-result table{table-layout:auto!important;min-width:900px!important;width:100%!important;white-space:normal!important}#permit-management-result :is(td,th){height:auto!important;min-height:0!important;white-space:normal!important;vertical-align:top!important;overflow-wrap:anywhere;padding:12px!important}#permit-management-result th:nth-child(5),#permit-management-result td:nth-child(5){min-width:100px;max-width:145px}#permit-management-result th:nth-child(6),#permit-management-result td:nth-child(6){min-width:165px;max-width:220px}#permit-management-result td:nth-child(2){min-width:155px;max-width:240px}#permit-management-result td:nth-child(3){min-width:130px}#permit-management-result .permit-queue-actions{gap:7px;align-items:flex-start}#permit-management-result .permit-queue-actions button{width:auto!important;white-space:nowrap!important;min-height:35px!important;padding:8px 10px!important}:is(html.theme-dark,body.hub-dark) .qa3-form-error,:is(html.theme-dark,body.hub-dark) #qa-geo-state[data-error=true] [data-qa-geo-label]{color:#ffb7c7!important}:is(html.theme-dark,body.hub-dark) #permit-management-result td{background:#000!important;color:#eee!important}\n@media(max-width:900px){html.doctor-pearl body.nav-open #app #menu-toggle{position:fixed!important;top:18px!important;left:calc(min(88vw,330px) - 54px)!important;right:auto!important;width:38px!important;min-width:38px!important;height:38px!important;margin:0!important;padding:7px!important;z-index:1102!important}html.doctor-pearl body.nav-open #app #sidebar>.logo{padding:20px 72px 16px 20px!important;min-height:92px!important;display:flex!important;justify-content:center!important;align-items:center!important;box-sizing:border-box!important}html.doctor-pearl body.nav-open #app #sidebar>.logo :is(img,svg){max-width:155px!important;max-height:60px!important}.qa3-app-version{padding:0 10px}}\n\n/* Los filtros distribuyen campos completos; flex:1 no puede reducirlos a unos pocos píxeles. */\nhtml.doctor-pearl body #app #content :is(.hub-filters,.ax-filters,.ax-range,.op-grid,.filters,.qa-filter-grid){display:grid!important;grid-template-columns:repeat(auto-fit,minmax(min(100%,220px),1fr))!important;gap:16px!important;align-items:end!important;width:100%!important;max-width:100%!important;min-width:0!important;box-sizing:border-box!important}\nhtml.doctor-pearl body #app #content :is(.hub-filters,.ax-filters,.ax-range,.op-grid,.filters,.qa-filter-grid)>label{display:flex!important;flex-direction:column!important;align-items:stretch!important;justify-content:flex-end!important;flex:none!important;min-width:0!important;width:100%!important;max-width:100%!important;gap:7px!important;white-space:normal!important;line-height:1.45!important}\nhtml.doctor-pearl body #app #content :is(.hub-filters,.ax-filters,.ax-range,.op-grid,.filters,.qa-filter-grid) :is(input:not([type=checkbox]):not([type=radio]):not(.qa-native-date),select){width:100%!important;max-width:100%!important;min-width:0!important;height:46px!important;min-height:46px!important;box-sizing:border-box!important;font-size:14px!important;line-height:1.4!important;padding:10px 12px!important}\nhtml.doctor-pearl body #app #content .qa-date-control{display:grid!important;grid-template-columns:minmax(0,1fr) 44px!important;gap:6px!important;width:100%!important;min-width:0!important;max-width:100%!important}\nhtml.doctor-pearl body #app #content .qa-date-control>.qa-calendar{width:44px!important;min-width:44px!important;min-height:46px!important;padding:10px!important;margin:0!important}\nhtml.doctor-pearl body #app #content .qa-date-control>input.qa-native-date{position:absolute!important;width:1px!important;min-width:1px!important;height:1px!important;min-height:1px!important;padding:0!important;opacity:0!important;pointer-events:none!important}\nhtml.doctor-pearl body #app #content :is(.hub-filters,.ax-filters,.ax-range,.op-grid,.filters,.qa-filter-grid)>button{width:100%!important;min-width:0!important;min-height:46px!important;margin:0!important;align-self:end!important;white-space:normal!important}\nhtml.doctor-pearl body #app #content :is(.hub-filters,.ax-filters,.filters)>.wide{grid-column:1/-1!important;min-width:0!important}\nhtml.doctor-pearl body #app #content [data-search-select]{margin:0!important;width:100%!important}\n@media(max-width:600px){html.doctor-pearl body #app #content :is(.hub-filters,.ax-filters,.ax-range,.op-grid,.filters,.qa-filter-grid){grid-template-columns:minmax(0,1fr)!important;padding:14px!important;gap:14px!important}}\n\nhtml.doctor-pearl body #app #content #ax-filters{display:block!important;width:100%!important;max-width:none!important;padding:18px!important;background:#fff!important;background-image:none!important;box-shadow:0 6px 18px #1b3e5f08!important}\nhtml.doctor-pearl body #app #content #ax-filters>.ax-filters{display:grid!important;width:100%!important;grid-template-columns:repeat(4,minmax(0,1fr))!important;gap:16px!important;align-items:start!important}\nhtml.doctor-pearl.theme-dark body #app #content #ax-filters,html.doctor-pearl body.hub-dark #app #content #ax-filters{background:#000!important;background-image:none!important;box-shadow:none!important}\n@media(min-width:601px) and (max-width:1150px){html.doctor-pearl body #app #content #ax-filters>.ax-filters{grid-template-columns:repeat(2,minmax(0,1fr))!important}}\n.admin-executive-filter-title{display:flex;gap:12px;align-items:center;padding:0 0 18px;margin-bottom:18px;border-bottom:1px solid var(--line,#dce5ef);color:var(--text,#183858)}.admin-executive-filter-title>svg{width:21px;height:21px;color:#3473b4}.admin-executive-filter-title strong{display:block;font-size:15px}.admin-executive-filter-title small{display:block;font-size:12px;margin-top:4px;color:var(--muted,#677a8f)}\n.admin-executive-filter-actions{display:flex;justify-content:flex-end;align-items:center;flex-wrap:wrap;gap:10px;margin-top:18px;padding-top:16px;border-top:1px solid var(--line,#dce5ef)}html.doctor-pearl body #app #content .admin-executive-filter-actions>button{width:auto!important;min-width:170px!important;margin:0!important;min-height:44px!important}\nhtml.doctor-pearl body #app #content button.admin-remove-action{display:inline-flex!important;align-items:center;justify-content:center;gap:6px;margin:6px 0 6px 12px!important;padding:8px 11px!important;min-height:36px!important;width:auto!important;background:#fff2f4!important;color:#a33d55!important;border:1px solid #dfb5bf!important;box-shadow:none!important;border-radius:9px!important;white-space:nowrap!important}.admin-remove-action svg{width:16px;height:16px}\n:is(html.theme-dark,body.hub-dark) #app #content button.admin-remove-action{background:#000!important;color:#f0a8bb!important;border-color:#774454!important}\n@media(max-width:600px){html.doctor-pearl body #app #content #ax-filters{padding:14px!important}html.doctor-pearl body #app #content #ax-filters>.ax-filters{grid-template-columns:minmax(0,1fr)!important}.admin-executive-filter-actions{display:grid;grid-template-columns:1fr}.admin-executive-filter-actions>button{width:100%!important}}";document.head.append(qaLayoutStyle);





// Logs de Admin: bitácora existente y errores agrupados, sin cargar detalles masivos.
let dsvLogsFilters=null,dsvLogsPage=0,dsvLogsSeq=0;
const dsvLogsIcon='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M6 3h9l3 3v15H6zM14 3v5h4M9 12h6M9 16h6"/></svg>';
const dsvLogsAdmin=()=>state?.user?.role==='admin'&&(!state.user.accessRole||state.user.accessRole==='admin');
const dsvLogsDateFormat=new Intl.DateTimeFormat('es-SV',{timeZone:'America/El_Salvador',dateStyle:'short',timeStyle:'medium'});
function dsvLogsTime(value){const ms=Date.parse(value);return Number.isFinite(ms)?dsvLogsDateFormat.format(new Date(ms)):'Fecha no disponible';}
function dsvLogsDay(offset=0){return new Intl.DateTimeFormat('en-CA',{timeZone:'America/El_Salvador'}).format(new Date(Date.now()+offset*86400000));}
function dsvLogsNav(){
 if(!dsvLogsAdmin()){document.querySelectorAll('[data-view="adminLogs"]').forEach(b=>b.remove());return;}
 const nav=document.getElementById('nav');if(!nav)return;
 let button=nav.querySelector('[data-view="adminLogs"]');
 if(!button){const group=[...nav.querySelectorAll('details')].find(g=>/administraci/i.test(g.querySelector('summary')?.textContent||''));button=document.createElement('button');button.type='button';button.dataset.cmd='nav';button.dataset.view='adminLogs';button.innerHTML=dsvLogsIcon+'<span>Logs</span>';(group||nav).append(button);}
 button.classList.toggle('active',view==='adminLogs');
 const selectedGroup=button.closest?.('details');if(view==='adminLogs'&&selectedGroup)selectedGroup.open=true;
 if(view==='adminLogs'){const crumb=document.querySelector('.topbar .desktop-title');if(crumb)crumb.textContent='Administración / Logs';}
}
const dsvLogsNavBefore=renderNav;renderNav=function(...args){const r=dsvLogsNavBefore(...args);dsvLogsNav();return r;};
const dsvLogsRenderBefore=render;
render=function(...args){
 if(view!=='adminLogs')return dsvLogsRenderBefore(...args);
 if(!dsvLogsAdmin()){view='home';return dsvLogsRenderBefore(...args);}
 stopLive();clearInterval(hubTimer);clearInterval(ownMapTimer);clearRouteMaps();hubEpoch++;viewEpoch++;renderNav();
 dsvLogsFilters=dsvLogsFilters||{desde:'',hasta:'',tipo:'todos',q:'',modulo:''};
 const f=dsvLogsFilters;
 $('#content').innerHTML=header('Logs','Actividad de usuarios y errores detectados en la app.')+'<div class="dsvlogs"><div class="dsvlogs-metrics"><div><span>Registros encontrados</span><strong id="logs-total">—</strong></div><div><span>Actividad de usuarios</span><strong id="logs-activity">—</strong></div><div><span>Errores detectados</span><strong id="logs-errors">—</strong></div></div><section class="dsvlogs-card"><h2>'+dsvLogsIcon+' Filtros de consulta</h2><form id="dsvlogs-filter"><label>Desde<input type="date" name="desde" required value="'+esc(f.desde)+'"></label><label>Hasta<input type="date" name="hasta" required value="'+esc(f.hasta)+'"></label><label>Tipo<select name="tipo">'+[['todos','Todos'],['actividad','Actividad'],['errores','Errores']].map(([k,v])=>'<option value="'+k+'"'+(f.tipo===k?' selected':'')+'>'+v+'</option>').join('')+'</select></label><label>Usuario, ID, acción o error<input type="search" name="q" maxlength="120" value="'+esc(f.q)+'" placeholder="Buscar en los logs"></label><label>Módulo<input name="modulo" maxlength="60" value="'+esc(f.modulo)+'" list="dsvlogs-modules" placeholder="Todos los módulos"><datalist id="dsvlogs-modules"></datalist></label><div class="dsvlogs-actions"><button type="submit">Aplicar filtros</button><button type="button" class="outline" data-logs-action="recent">Ver recientes</button><button type="button" class="outline" data-logs-action="reload">Actualizar</button></div></form></section><section class="dsvlogs-card"><h2>'+dsvLogsIcon+' Actividad y errores</h2><p id="dsvlogs-status" role="status" aria-live="polite">Consultando registros…</p><div id="dsvlogs-rows"></div><footer><button type="button" class="outline" data-logs-action="previous">Anterior</button><span id="dsvlogs-page"></span><button type="button" class="outline" data-logs-action="next">Siguiente</button></footer></section></div>';
 void dsvLogsLoad();
};
async function dsvLogsLoad(quiet=false){
 const seq=++dsvLogsSeq,session=token;
 const status=document.getElementById('dsvlogs-status');if(!status)return;if(!quiet)status.textContent='Consultando registros…';
 if(!quiet)document.querySelectorAll('.dsvlogs button').forEach(b=>b.disabled=true);
 try{
  const r=await managementRequest('adminLogs',{op:'listar',...dsvLogsFilters,page:dsvLogsPage});
  if(seq!==dsvLogsSeq||token!==session||view!=='adminLogs')return;
  if(!dsvLogsFilters.desde||!dsvLogsFilters.hasta){dsvLogsFilters.desde=r.desde;dsvLogsFilters.hasta=r.hasta;const fields=document.getElementById('dsvlogs-filter')?.elements;if(fields){fields.desde.value=r.desde;fields.hasta.value=r.hasta;}}
  $('#logs-total').textContent=r.total;$('#logs-activity').textContent=r.actividad;$('#logs-errors').textContent=r.errores;
  $('#dsvlogs-modules').innerHTML=r.modulos.map(m=>'<option value="'+esc(m)+'"></option>').join('');
  status.textContent=(r.total?'Actualizado '+dsvLogsTime(r.servidor_en)+' · ':'No hay movimientos para estos filtros. ')+(r.archivo_drive?.activo?'Histórico en Google Drive · respaldo automático al finalizar el día.':'');
  const heads=['Tipo','Fecha','Usuario','Módulo / acción','Detalle','Veces',''];
  $('#dsvlogs-rows').innerHTML=r.rows.length?'<table class="dsvlogs-table"><thead><tr>'+heads.map(t=>'<th>'+t+'</th>').join('')+'</tr></thead><tbody>'+r.rows.map(x=>'<tr><td data-label="Tipo"><span class="dsvlogs-badge '+(x.tipo==='errores'?'error':'activity')+'">'+(x.tipo==='errores'?'Error':'Actividad')+'</span></td><td data-label="Fecha">'+esc(dsvLogsTime(x.fecha))+'</td><td data-label="Usuario"><strong>'+esc(x.actor_nombre||'Sistema')+'</strong><small>'+esc(x.actor_id||'')+'</small></td><td data-label="Módulo / acción">'+esc(x.modulo)+'<small>'+esc(x.codigo)+'</small></td><td data-label="Detalle">'+esc(x.mensaje)+'</td><td data-label="Veces">'+x.veces+'</td><td><button type="button" class="outline small" data-logs-id="'+x.id+'" data-logs-type="'+x.tipo+'">Ver detalle</button></td></tr>').join('')+'</tbody></table>':'';
  $('#dsvlogs-page').textContent='Página '+(r.page+1)+' · '+r.total+' registros';
  document.querySelector('.dsvlogs [data-logs-action="previous"]').disabled=r.page===0;
  document.querySelector('.dsvlogs [data-logs-action="next"]').disabled=(r.page+1)*r.size>=r.total;
 }catch(e){if(seq===dsvLogsSeq&&token===session&&view==='adminLogs')status.textContent='No se pudieron cargar los logs. '+e.message;}
 finally{if(seq===dsvLogsSeq&&view==='adminLogs')document.querySelectorAll('#dsvlogs-filter button,[data-logs-id]').forEach(b=>b.disabled=false);}
}
document.addEventListener('submit',event=>{
 if(event.target.id!=='dsvlogs-filter')return;event.preventDefault();event.stopImmediatePropagation();
 if(!dsvLogsAdmin()||!event.target.reportValidity())return;
 const f=event.target.elements;dsvLogsFilters={desde:f.desde.value,hasta:f.hasta.value,tipo:f.tipo.value,q:f.q.value.trim(),modulo:f.modulo.value.trim()};dsvLogsPage=0;void dsvLogsLoad();
},true);
document.addEventListener('click',async event=>{
 const button=event.target.closest('[data-logs-action],[data-logs-id]');if(!button||!dsvLogsAdmin())return;
 event.preventDefault();event.stopImmediatePropagation();
 const action=button.dataset.logsAction;
 if(action==='recent'){dsvLogsFilters=null;dsvLogsPage=0;render();return;}if(action){if(action==='previous')dsvLogsPage=Math.max(0,dsvLogsPage-1);if(action==='next')dsvLogsPage++;void dsvLogsLoad();return;}
 button.disabled=true;const session=token;
 try{const r=await managementRequest('adminLogs',{op:'detalle',tipo:button.dataset.logsType,id:button.dataset.logsId});if(session!==token||!dsvLogsAdmin())return;
 const x=r.registro;showModal(r.tipo==='actividad'?'Detalle de actividad':'Detalle del error','<div class="dsvlogs"><p><strong>'+esc(x.actor_nombre||'Sistema')+'</strong> · '+esc(x.actor_id||'')+'</p><p>'+esc(dsvLogsTime(x.ocurrido_en||x.ultimo_en))+' · '+esc(x.tabla||x.modulo)+'</p>'+(r.tipo==='actividad'?'<div class="dsvlogs-detail"><section><h3>Antes</h3><pre>'+esc(JSON.stringify(x.anterior,null,2)||'Sin valores anteriores')+'</pre></section><section><h3>Después</h3><pre>'+esc(JSON.stringify(x.nuevo,null,2)||'Sin valores posteriores')+'</pre></section></div>':'<section><h3>'+esc(x.codigo)+'</h3><p>'+esc(x.mensaje)+'</p><p>Origen: '+esc(x.origen)+' · Repeticiones: '+x.veces+'</p><p>Primera detección: '+esc(dsvLogsTime(x.primero_en))+'</p></section>')+'<small>Se ocultan credenciales y datos sensibles; los detalles extensos se resumen.</small></div>');
 }catch(e){toast('No se pudo abrir el log. '+e.message,true);}finally{if(button.isConnected)button.disabled=false;}
},true);
const dsvClientErrors=new Map();
function dsvReportClientError(error,modulo='app'){
 return; // Logs de errores desactivados.

 const session=String(token||'').replace(/^v2:/,'');if(!/^[a-f0-9]{64}$/.test(session)||!state?.user||/adminLogs|clientLog|login|iniciarSesion|changePassword/i.test(modulo))return;
 const message=String(error?.message||error||'Error del navegador').replace(/https?:\/\/\S+/gi,'[enlace]').replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi,'[correo]').replace(/[a-f0-9]{32,}/gi,'[identificador]').replace(/(password|contrase[nñ]a|token|secret|authorization|api[_-]?key)[^,;]*/gi,'[dato protegido]').slice(0,400);
 const key=modulo+'|'+message,now=Date.now();if(now-(dsvClientErrors.get(key)||0)<60000)return;dsvClientErrors.set(key,now);if(dsvClientErrors.size>80)dsvClientErrors.delete(dsvClientErrors.keys().next().value);
 void fetch('doctor-direct://doctor-gestion',{method:'POST',headers:{'Content-Type':'application/json',...window.doctorManagementHeaders},body:JSON.stringify({token:session,action:'clientLog',data:{modulo:String(modulo).replace(/[^a-zA-Z0-9_.:-]/g,'').slice(0,60),mensaje:message},...(window.doctorNative?{client:'APK',deviceId:String(window.DoctorAndroid?.deviceId?.()||(typeof device!=='undefined'?device:''))}:{})}),signal:AbortSignal.timeout(8000)}).catch(()=>{});
}
window.addEventListener('error',e=>dsvReportClientError(e.error||e.message,String(view||'app')));
window.addEventListener('unhandledrejection',e=>dsvReportClientError(e.reason,String(view||'app')));
const dsvLogsRequestBefore=managementRequest;managementRequest=async function(action,data){try{return await dsvLogsRequestBefore(action,data);}catch(e){dsvReportClientError(e,action);throw e;}};
const dsvLogsRpcBefore=window.doctorManagementRpc;window.doctorManagementRpc=async function(name,...args){try{return await dsvLogsRpcBefore(name,...args);}catch(e){if(name==='api')dsvReportClientError(e,String(args[1]||view||'app'));throw e;}};
const dsvLogsStyle=document.createElement('style');dsvLogsStyle.textContent=`
#app #content .dsvlogs{max-width:1600px;margin:auto}.dsvlogs svg{width:20px;height:20px;flex-shrink:0}.dsvlogs h2{display:flex;gap:10px;align-items:center;font-size:16px;margin:0 0 18px}.dsvlogs-card{border:1px solid var(--line,#dbe5f0);border-top:3px solid #3977b7;border-radius:16px;padding:22px;margin:20px 0;background:var(--card,#fff)}.dsvlogs-metrics{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px}.dsvlogs-metrics>div{border:1px solid #a7c2e2;background:#edf4ff;border-radius:14px;padding:18px;color:#1d4f87}.dsvlogs-metrics>div:nth-child(2){background:#eaf6f1;border-color:#a8cfc2;color:#186b59}.dsvlogs-metrics>div:nth-child(3){background:#fcf0f3;border-color:#e5b9c6;color:#9b3654}.dsvlogs-metrics span{font-size:13px}.dsvlogs-metrics strong{display:block;font-size:30px;margin-top:7px}#dsvlogs-filter{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:15px}#dsvlogs-filter label{min-width:0}.dsvlogs-actions{display:flex;gap:9px;align-items:end;flex-wrap:wrap}.dsvlogs-table{width:100%;table-layout:fixed;border-collapse:collapse}.dsvlogs-table th{background:#edf2f8;color:#3e5877;text-align:left;font-size:11px;text-transform:uppercase;padding:12px 9px}.dsvlogs-table td{padding:14px 9px;border-bottom:1px solid var(--line,#e0e7f0);vertical-align:top;overflow-wrap:anywhere;font-size:13px}.dsvlogs-table small{display:block;margin-top:5px;color:var(--muted,#667b96)}.dsvlogs-badge{display:inline-block;padding:5px 8px;border-radius:7px;font-size:11px;font-weight:700}.dsvlogs-badge.activity{background:#e8f2ff;color:#245c9c}.dsvlogs-badge.error{background:#fae9ed;color:#a33552}.dsvlogs footer{display:flex;justify-content:space-between;align-items:center;gap:12px;margin-top:18px}.dsvlogs-detail{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}.dsvlogs pre{white-space:pre-wrap;overflow-wrap:anywhere;max-height:45vh;overflow:auto;border:1px solid var(--line,#dbe5f0);border-radius:12px;padding:14px;font-size:12px}:is(html.theme-dark,body.hub-dark) .dsvlogs-card{background:#000;border-color:#424d5d}:is(html.theme-dark,body.hub-dark) .dsvlogs-metrics>div{background:#101923;color:#c3ddfa;border-color:#314e6e}:is(html.theme-dark,body.hub-dark) .dsvlogs-metrics>div:nth-child(2){background:#0c1c17;color:#b9e8d8}:is(html.theme-dark,body.hub-dark) .dsvlogs-metrics>div:nth-child(3){background:#221116;color:#f4bfce}:is(html.theme-dark,body.hub-dark) .dsvlogs-table th{background:#111;color:#d5dfec}
@media(max-width:900px){#dsvlogs-filter{grid-template-columns:repeat(2,minmax(0,1fr))}.dsvlogs-table thead{display:none}.dsvlogs-table,.dsvlogs-table tbody{display:block}.dsvlogs-table tr{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));padding:10px 0;border-bottom:1px solid var(--line,#dbe5f0)}.dsvlogs-table td{display:block;border:0;min-width:0}.dsvlogs-table td::before{content:attr(data-label);display:block;font-size:10px;color:var(--muted,#667b96);margin-bottom:5px}.dsvlogs-table td:nth-child(5){grid-column:1/-1}.dsvlogs-detail{grid-template-columns:1fr}}@media(max-width:560px){#dsvlogs-filter,.dsvlogs-metrics{grid-template-columns:1fr}.dsvlogs-card{padding:15px}.dsvlogs footer{flex-wrap:wrap}.dsvlogs footer span{font-size:12px}}
`;document.head.append(dsvLogsStyle);dsvLogsNav();

// Navegación compartida y vencimiento diario; no detiene el servicio nativo de tracking.
let dailySessionTimer=0,dailySessionToken='',dailySessionDeadline=0;
function nextSalvadorMidnight(now=Date.now()){
 const local=new Date(now-6*3600000);
 return Date.UTC(local.getUTCFullYear(),local.getUTCMonth(),local.getUTCDate()+1)+6*3600000;
}
function closeExpiredDailySession(){
 if(!token||token!==dailySessionToken||Date.now()<dailySessionDeadline)return false;
 closeModal();logoutUI('Terminó el día. Inicia sesión nuevamente para continuar.');
 document.getElementById('doctor-field-tabs')?.remove();document.body.classList.remove('doctor-has-field-tabs');
 clearTimeout(dailySessionTimer);dailySessionTimer=0;dailySessionToken='';return true;
}
function armDailySession(){
 if(!token||!state?.user){clearTimeout(dailySessionTimer);dailySessionTimer=0;dailySessionToken='';return;}
 if(dailySessionToken===token){closeExpiredDailySession();return;}
 clearTimeout(dailySessionTimer);dailySessionToken=token;dailySessionDeadline=nextSalvadorMidnight();
 dailySessionTimer=setTimeout(closeExpiredDailySession,Math.max(1,dailySessionDeadline-Date.now()+20));
}
const fieldTabItems=[['tracking','Tracking','route'],['jornada','Mi jornada','clock'],['formularios','Formularios','file'],['sitios','Marcador de sitio','pin']];
function fieldTabsAllowed(){return !!window.DoctorAndroid?.postMessage&&!!token&&['visitador','supervisor'].includes(state?.user?.accessRole||state?.user?.role);}
function paintFieldNavigation(){
 const toggle=document.getElementById('menu-toggle');
 if(toggle&&!toggle.querySelector('.doctor-menu-label')){
  toggle.innerHTML='<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M3 6h18M3 12h18M3 18h18"/></svg><strong class="doctor-menu-label">Menú</strong>';
  toggle.setAttribute('aria-label','Abrir o cerrar menú');
 }
 let tabs=document.getElementById('doctor-field-tabs');
 const visible=fieldTabsAllowed();document.body.classList.toggle('doctor-has-field-tabs',visible);
 if(!visible){tabs?.remove();return;}
 if(!tabs){tabs=document.createElement('nav');tabs.id='doctor-field-tabs';tabs.setAttribute('aria-label','Navegación de campo');document.body.append(tabs);}
 tabs.innerHTML=fieldTabItems.map(([key,label,glyph])=>'<button type="button" data-field-tab="'+key+'"'+(view===key?' aria-current="page"':'')+'>'+icon(glyph)+'<span>'+label+'</span></button>').join('');
}
const dailyNavigationRenderBefore=render;
render=function(...args){armDailySession();if(!state?.user&&document.getElementById('app')?.classList.contains('hidden')){paintFieldNavigation();return;}const result=dailyNavigationRenderBefore(...args);paintFieldNavigation();return result;};
const dailyNavigationNavBefore=renderNav;
renderNav=function(...args){const result=dailyNavigationNavBefore(...args);paintFieldNavigation();return result;};
document.addEventListener('click',event=>{
 const button=event.target.closest('[data-field-tab]');if(!button)return;
 event.preventDefault();event.stopImmediatePropagation();if(!fieldTabsAllowed()||closeExpiredDailySession())return;
 view=button.dataset.fieldTab;setMenu(false);render();window.scrollTo({top:0,behavior:'instant'});
},true);
document.addEventListener('visibilitychange',()=>{if(!document.hidden){closeExpiredDailySession();paintFieldNavigation();}});
window.addEventListener('focus',closeExpiredDailySession);
adminEntityNames.formularios='formulario';
const fieldNavigationStyle=document.createElement('style');fieldNavigationStyle.id='doctor-field-navigation-style';
fieldNavigationStyle.textContent=`
html body #app #menu-toggle{display:inline-flex!important;flex-direction:row!important;align-items:center!important;justify-content:center!important;gap:7px!important;width:84px!important;min-width:84px!important;flex-basis:84px!important;height:44px!important;padding:7px 4px!important;white-space:nowrap}
html body #app #menu-toggle svg{width:23px;height:23px;flex:0 0 23px}
html body #app #menu-toggle .doctor-menu-label{font:600 12px/1.2 system-ui;color:inherit!important;letter-spacing:0}
html body #app .topbar{padding-left:104px!important}
html body #doctor-field-tabs{position:fixed;inset:auto 0 0;z-index:35;display:grid;grid-template-columns:repeat(4,minmax(0,1fr));padding:6px 6px calc(6px + env(safe-area-inset-bottom,0px));border-top:1px solid var(--line,#dbe5ef);background:var(--card,#fff);box-shadow:0 -4px 18px #1734540c}
html body #doctor-field-tabs button{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;min-width:0;min-height:58px;margin:0;padding:6px 3px;border:0;border-radius:11px;background:transparent!important;background-image:none!important;color:var(--muted,#596c82)!important;box-shadow:none!important;font:600 10px/1.3 system-ui;white-space:normal;overflow-wrap:normal}
html body #doctor-field-tabs button svg{width:22px;height:22px;flex:none}
html body #doctor-field-tabs button[aria-current=page]{background:#e8f0fc!important;color:#2458a0!important}
html body.doctor-has-field-tabs #content{padding-bottom:calc(100px + env(safe-area-inset-bottom,0px))!important}
html.theme-dark body #doctor-field-tabs,html body.hub-dark #doctor-field-tabs{background:#000!important;border-color:#343434}
html.theme-dark body #doctor-field-tabs button[aria-current=page],html body.hub-dark #doctor-field-tabs button[aria-current=page]{background:#15253a!important;color:#a8ccff!important}
html body #modal:has(#sv-live-report) .service-report-section .grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}
html body #modal:has(#sv-live-report) .service-report-section .grid>label{display:flex;flex-direction:column;min-width:0;gap:7px;overflow-wrap:anywhere}
html body #modal:has(#sv-live-report) :is(input,select,textarea){max-width:100%;min-width:0;box-sizing:border-box}
.forms-admin-actions{display:flex;gap:12px;align-items:center;flex-wrap:wrap;margin:12px 0 20px}.forms-question-count{margin:0 0 16px;color:var(--muted,#61748b);font-size:12px}
@media(max-width:600px){html body #modal:has(#sv-live-report) .service-report-section .grid{grid-template-columns:minmax(0,1fr)}html body #app .topbar .desktop-title{max-width:calc(100vw - 210px);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}}
`;
document.head.append(fieldNavigationStyle);paintFieldNavigation();

// Accesos restaurados y navegación explícita. Los cambios se auditan en SQL.
let activityBootSession='',activityFreshLogin=false,activityLastView='';
const activityRecent=new Map();
async function sendUserActivity(accion,modulo,referencia='',session=token){
 return; // Sólo se registran inicios de sesión en servidor y marcaciones.
 if(!/^[a-f0-9]{64}$/.test(String(session||''))||['adminLogs','logs'].includes(modulo))return;
 const native=!!window.DoctorAndroid?.postMessage;
 try{await fetch('doctor-direct://doctor-campo',{
  method:'POST',headers:{'Content-Type':'application/json'},
  body:JSON.stringify({method:'logsDoctorV2',args:['actividad',{token:session,accion,modulo,referencia,canal:native?'APK':'WEB'}],...(native?{client:'APK',deviceId:String(window.DoctorAndroid.deviceId())}:{})}),signal:AbortSignal.timeout(8000)
 });}catch(_){}
}
const activityRpcBefore=window.doctorManagementRpc;
window.doctorManagementRpc=async function(name,...args){
 const result=await activityRpcBefore(name,...args);
 if(name==='iniciarSesion'&&result?.token){activityFreshLogin=true;activityBootSession='';}
 if(name==='api'&&args[1]==='boot'&&result?.user&&args[0]!==activityBootSession){
  activityBootSession=args[0];if(!activityFreshLogin)await Promise.race([sendUserActivity('REANUDAR_SESION','inicio','',args[0]),new Promise(resolve=>setTimeout(resolve,500))]);activityFreshLogin=false;
 }
 return result;
};
function recordCurrentView(){
 if(!state?.user||!token)return;
 const key=token+':'+view;if(activityLastView===key)return;activityLastView=key;
 void sendUserActivity('ABRIR_MODULO',String(view));
}
const activityRenderBefore=render;
render=function(...args){const result=activityRenderBefore(...args);recordCurrentView();return result;};
window.addEventListener('click',event=>{
 if(!state?.user||!token)return;const b=event.target.closest('button,a');if(!b)return;
 const mod=String(view),ref=b.dataset.id||b.dataset.reference||b.dataset.folio||'';
 if(b.dataset.cmd==='theme'){requestAnimationFrame(()=>{syncNativeChrome();void sendUserActivity('CAMBIAR_TEMA','preferencias');});return;}
 if(/descargar|exportar/i.test(b.textContent||'')){void sendUserActivity('DESCARGAR',mod,ref);return;}
 if(b.matches('[data-inc="open"],[data-hub="incident"],[data-escalation-open],[data-permit-detail],[data-cmd="detail"]'))void sendUserActivity('CONSULTAR',mod,ref||b.dataset.permitDetail||b.dataset.escalationOpen||'');
},true);
window.addEventListener('submit',event=>{
 if(!state?.user||!token||view==='adminLogs')return;
 if(/filter|search|query|report|consulta/i.test(event.target.id||''))void sendUserActivity('CONSULTAR',String(view));
},true);

function syncNativeChrome(){
 try{window.DoctorAndroid?.setTheme?.(document.documentElement.classList.contains('theme-dark')||document.body.classList.contains('hub-dark'));}catch(_){}
}
const nativeChromeNavBefore=paintFieldNavigation;
paintFieldNavigation=function(...args){const r=nativeChromeNavBefore(...args);syncNativeChrome();return r;};
const chromeStyle=document.createElement('style');chromeStyle.id='doctor-neutral-bottom';chromeStyle.textContent=`
html body #doctor-field-tabs button[aria-current=page]{background:#edf0f3!important;color:#182534!important}
html.theme-dark body #doctor-field-tabs button[aria-current=page],html body.hub-dark #doctor-field-tabs button[aria-current=page]{background:#202020!important;color:#fff!important}
`;document.head.append(chromeStyle);syncNativeChrome();

uiLiveScopes.add('logs');
const logsInvalidateBefore=uiLiveInvalidate;
uiLiveInvalidate=function(scope){if(scope==='logs'&&view!=='adminLogs')return;return logsInvalidateBefore(scope);};
const logsLiveBefore=uiLiveRefresh;
uiLiveRefresh=async function(...args){
 if(view==='adminLogs'&&uiLivePending.has('logs')&&token&&state?.user&&!document.hidden&&!uiLiveBusy&&!uiLiveHasDraft()){
  uiLivePending.delete('logs');uiLiveBusy=true;uiLiveLastRefresh=Date.now();try{await dsvLogsLoad(true);}finally{uiLiveBusy=false;}
 }
 return logsLiveBefore(...args);
};
const logsPaintBefore=render;
render=function(...args){const result=logsPaintBefore(...args);if(view==='adminLogs'&&dsvLogsAdmin())uiLiveConnect();return result;};
window.addEventListener('focus',()=>{if(view==='adminLogs'&&dsvLogsAdmin())void dsvLogsLoad(true);});

// El cierre de la interfaz no detiene TrackingService ni elimina su cola GPS.
let logoutGeneration=0;
const cleanLogoutBefore=logoutUI;
logoutUI=function(...args){
 logoutGeneration++;
 viewEpoch++;readGeneration++;
 clearInterval(ownMapTimer);ownMapTimer=null;
 clearInterval(hubTimer);hubTimer=null;
 clearTimeout(dailySessionTimer);dailySessionTimer=0;dailySessionToken='';
 readCache.clear();pendingReads.clear();
 dailySnapshot=null;
 const dialog=document.getElementById('modal');if(dialog?.open)dialog.close();
 const result=cleanLogoutBefore(...args);
 for(const id of ['content','nav','modal-body'])document.getElementById(id)?.replaceChildren();
 for(const id of ['doctor-field-tabs','management-bell-wrap','direct-outbox'])document.getElementById(id)?.remove();
 document.body.classList.remove('doctor-has-field-tabs');
 for(const id of ['username','avatar','userrole']){const node=document.getElementById(id);if(node)node.textContent='';}
 const banner=document.getElementById('startup-error');if(banner){banner.hidden=true;banner.textContent='';}
 activityBootSession='';activityFreshLogin=false;activityLastView='';
 paintFieldNavigation();
 return result;
};
const signedInTidyBefore=qa3TidyContent;
qa3TidyContent=function(...args){if(!state?.user)return;return signedInTidyBefore(...args);};


refresh=async function() {
  const session=token,generation=logoutGeneration;
  const old = state;
  try {
    const next = await api("boot", {light:!old || ["admin","monitoreo"].includes(old.user.role)});
    if (!next || !next.user || !Array.isArray(next.stats) || !Array.isArray(next.routes)) throw new Error("El servidor no devolvi\u00f3 un panel v\u00e1lido. Verifica que Code.gs e index.html sean de la misma versi\u00f3n.");
    if(!session||token!==session||logoutGeneration!==generation)return;
    state = next;
    state.clockOffset = Date.parse(next.serverTime) - Date.now();
    if (!old || old.user.id !== state.user.id) loadQueue();
    $("#username").textContent = (state.user.code || state.user.employeeId) + " \u00b7 " + state.user.name;
    $("#avatar").textContent = String(state.user.name || "U").slice(0, 1);
    $("#userrole").textContent = pretty(state.user.role);
    $("#version").textContent = "Versi\u00f3n " + (globalThis.APP_VERSION?.name||state.version);
    if (!old) setMenu(window.innerWidth > 900);
    if(state.user.mustChangePassword){
      $("#nav").innerHTML="";
      $("#content").textContent="Bienvenido. Cambia tu contraseña temporal para activar el acceso a la app.";
      $("#app").classList.remove("hidden");$("#login").classList.add("hidden");$("#startup-error").hidden=true;
      passwordModal();return;
    }
    renderNav();
    render();
    nativePushReady();
    connection();
    $("#app").classList.remove("hidden");
    $("#login").classList.add("hidden");
    $("#startup-error").hidden = true;
  } catch (e) {
    if(token!==session||logoutGeneration!==generation)return;
    if (!old) {
      state = null;
      $("#login").classList.remove("hidden");
      $("#app").classList.add("hidden");
    }
    $("#login-message").textContent = "No se pudo abrir el panel: " + e.message;
    throw e;
  }
}
;

// Autorización fuera de sitio: refrescar por evento o al volver a la vista, sin sondeo adicional.
let geo18Pending=null;
async function geo18Refresh(){
 if(!token||!state?.user||view!=='tracking'||document.hidden||geo18Pending)return;
 const session=token;geo18Pending=getGPS({fresh:true}).then(gps=>qaGeoRequest('ubicacion',{gps})).then(status=>{if(session===token&&view==='tracking')qaGeoPaint(status);}).catch(error=>{if(session===token)qa3GeoReset(error.message,true);}).finally(()=>{geo18Pending=null;});return geo18Pending;
}
uiLiveScopes.add('geocerca');
const geo18Invalidar=uiLiveInvalidate;uiLiveInvalidate=function(scope){if(scope==='geocerca'){void geo18Refresh();return;}return geo18Invalidar(scope);};
const geo18Api=api;api=async function(action,data={}){const result=await geo18Api(action,data);if(['startTrack','mark','stopTrack'].includes(action)){
 if(qaGeoStatus){const grantAction=action==='mark'?'mark':action;qaGeoStatus={...qaGeoStatus,excepciones:(qaGeoStatus.excepciones||[]).filter(x=>x!==grantAction),autorizaciones:(qaGeoStatus.autorizaciones||[]).filter(x=>x.accion!==grantAction)};}
 void geo18Refresh();}return result;};
const geo18Render=render;render=function(...args){const previousPanel=document.getElementById('qa-geo-state'),r=geo18Render(...args);if(!previousPanel&&view==='tracking')void geo18Refresh();return r;};
window.addEventListener('focus',()=>{void geo18Refresh();});document.addEventListener('visibilitychange',()=>{if(!document.hidden)void geo18Refresh();});

// Renew only the catalogue on an invalidation. An open report keeps its answers.
function dsvHideDuplicateSearches(){
 for(const [searchId,selectId]of [['hub-person-search','hub-person-select'],['hub-map-search','hub-map-person'],['hub-track-search','hub-track-person']]){const input=document.getElementById(searchId),select=document.getElementById(selectId);if(input&&select){const label=input.closest('label');if(label){label.hidden=true;label.dataset.dsvSearchMerged='1';}}}
 for(const wrapper of document.querySelectorAll('[data-branch-search]'))if(wrapper.querySelector('input[type=search]'))wrapper.remove();
}
let dsvAlertAudio=null,dsvAlertsUnlocked=false;
document.addEventListener('pointerdown',()=>{if(window.DoctorAndroid||dsvAlertsUnlocked)return;try{const C=window.AudioContext||window.webkitAudioContext;if(C){dsvAlertAudio=new C();void dsvAlertAudio.resume();dsvAlertsUnlocked=true;}}catch(_){}},{once:true});
function dsvNoticeAlert(notices=[]){
 // Android uses the same channels and duplicate suppression as background push.
 if(window.DoctorAndroid){for(const n of notices)try{window.DoctorAndroid.notifyEvent?.(n.tipo==='PERMISO'?'permissions':n.tipo==='CIERRE'?'requests':'incidents',String(n.referencia));}catch(_){}return;}
 try{if(dsvAlertAudio?.state==='running'){const osc=dsvAlertAudio.createOscillator(),gain=dsvAlertAudio.createGain(),now=dsvAlertAudio.currentTime;osc.frequency.value=760;gain.gain.setValueAtTime(.06,now);gain.gain.exponentialRampToValueAtTime(.001,now+.18);osc.connect(gain);gain.connect(dsvAlertAudio.destination);osc.start(now);osc.stop(now+.2);}navigator.vibrate?.([150,70,150]);}catch(_){}
}
const comboDecorateBefore19=qaDecorate;qaDecorate=function(...args){const r=comboDecorateBefore19(...args);dsvHideDuplicateSearches();return r;};



function routeServiceOptions20(selected=[]){return '<option value="">Selecciona un servicio…</option>'+(state.services||[]).filter(s=>s.activo!==false).map(s=>option(s.id,s.nombre||s.id,selected[0]||'')).join('');}
const routesView20Before=routesView;
routesView=function(...args){
 const doc=document.createElement('template');doc.innerHTML=routesView20Before(...args);
 const form=doc.content.querySelector('#route-form');if(!form)return doc.innerHTML;
 const date=form.querySelector('[name=date]')?.closest('.field,label');
 const notes=form.querySelector('[name=notes]')?.closest('.field,label');
 const submit=form.querySelector('[type=submit]');
 const title=form.querySelector('h2');
 const controls=document.createElement('div');controls.id='route-flow25';
 controls.innerHTML='<div class="route-flow25-grid"><label>1. Persona / mi ruta<select name="employeeId" required><option value="">Selecciona una persona…</option></select></label><label>2. Departamento<select name="department" required disabled><option value="">Selecciona primero una persona</option></select></label><label>3. Servicio<select name="routeServices" required disabled>'+routeServiceOptions20()+'</select></label></div><label>Buscar sitio<input name="siteSearch" type="search" placeholder="Nombre, código o dirección"></label><div class="route-selection-summary26"><p id="route-site-count" class="tiny muted" aria-live="polite"></p><button type="button" class="outline small" data-route-show26>Ver sitios seleccionados</button></div><h3>Sitios disponibles</h3><div id="route-sites" class="route-sites-scroll" role="group" aria-label="Sitios disponibles para agregar"></div><section id="route-selection20" class="route-selected-panel26" aria-live="polite" aria-label="Sitios seleccionados para la ruta"></section>';
 form.replaceChildren();if(title)form.append(title);form.append(controls);
 if(date){const schedule=document.createElement('div');schedule.className='grid route-date25';schedule.append(date);form.append(schedule);}if(notes)form.append(notes);if(submit)form.append(submit);
 return doc.innerHTML;
};
function routeUpdateSelect25(select,options,value,disabled){
 const html=options.map(([id,label])=>option(id,label,value)).join('');
 if(select.innerHTML!==html)select.innerHTML=html;
 select.value=value;select.disabled=disabled;
}
function routeTargetAllowed43(person){const role=state?.user?.accessRole||state?.user?.role,self=state?.user?.employeeId||state?.user?.code||state?.user?.id;return personRole(person)==='visitador'||personRole(person)==='supervisor'&&(['admin','monitoreo','gerencia'].includes(role)||role==='supervisor'&&person.Empleado_ID===self);}
routeChoices=function(){
 const form=document.getElementById('route-form');if(!form)return;
 const service=form.elements.routeServices.value,personInput=form.elements.employeeId,departmentInput=form.elements.department;
 const branches=state.branches||[],access=state.routeAccess||{},byKey=new Map(branches.map(b=>[b.key,b]));
 const people=(state.routeEmployees||state.employees||[]).filter(p=>isActive(p.Activo)&&routeTargetAllowed43(p)&&(access[p.Empleado_ID]||[]).some(key=>byKey.has(key)));
 const self43=state.user.employeeId||state.user.code||state.user.id;let initial43=personInput.value;
 if((state.user.accessRole||state.user.role)==='supervisor'&&!form._selfRouteReady43&&people.some(p=>p.Empleado_ID===self43)){if(!initial43)initial43=self43;form._selfRouteReady43=true;}
 const previousPerson=initial43,person=people.some(p=>p.Empleado_ID===previousPerson)?previousPerson:'';
 routeUpdateSelect25(personInput,[['','Selecciona una persona…'],...people.map(p=>[p.Empleado_ID,p.Empleado_ID===self43&&personRole(p)==='supervisor'?'Mi ruta · '+personLabel(p):personLabel(p)])],person,false);
 const keys=new Set(access[person]||[]),departments=[...new Set(branches.filter(b=>keys.has(b.key)).map(b=>b.zone||b.Departamento).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'es'));
 const previousDepartment=departmentInput.value,dep=departments.includes(previousDepartment)?previousDepartment:'';
 routeUpdateSelect25(departmentInput,[['',person?'Selecciona un departamento…':'Selecciona primero una persona'],...departments.map(d=>[d,d])],dep,!person);
 form.elements.routeServices.disabled=!person||!dep;
 const changedPerson=form._route20Person!==person;
 if(changedPerson){form._route20Person=person;form._route20Sites=new Map();}
 const selected=form._route20Sites;
 if(!changedPerson)for(const input of form.querySelectorAll('#route-sites [name=sites]')){
  if(input.checked){const b=byKey.get(input.value);if(b)selected.set(b.key,b);}else selected.delete(input.value);
 }
 for(const key of selected.keys())if(!keys.has(key)||!byKey.has(key))selected.delete(key);
 const fold=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim(),q=fold(form.elements.siteSearch?.value);
 const rows=branches.filter(b=>service&&person&&dep&&keys.has(b.key)&&b.type===service&&(b.zone||b.Departamento)===dep&&(!q||fold([b.Codigo,b.Nombre,b.ID,b.Direccion].join(' ')).includes(q)));
 const message=!person?'Selecciona una persona para comenzar.':!dep?'Selecciona un departamento.':!service?'Selecciona un servicio.':'No hay sitios disponibles con estos filtros.';
 document.getElementById('route-sites').innerHTML=rows.map(b=>'<label class="site-check"><input type="checkbox" name="sites" value="'+esc(b.key)+'" '+(selected.has(b.key)?'checked':'')+'><span><strong>'+esc(b.Nombre)+'</strong><small>'+esc(b.Departamento||b.zone)+' · '+esc(b.Direccion||'')+'</small></span></label>').join('')||empty(message);
 const shown=new Set(rows.map(b=>b.key));
 document.getElementById('route-selection20').innerHTML='<h3>Sitios seleccionados <span class="route-selected-total26">'+selected.size+'</span></h3><p class="tiny muted">Estos sitios formarán la ruta. Cambiar de servicio conserva la persona, el departamento y la selección. Usa Quitar para eliminar un sitio de esta lista.</p>'+(selected.size?'<div class="route-basket20">'+[...selected.values()].map(b=>'<div><span>'+esc(b.Nombre)+'<small>'+esc((state.services||[]).find(s=>s.id===b.type)?.nombre||b.type)+' · '+esc(b.Departamento||b.zone)+'</small></span><button type="button" class="outline small" data-route-remove20="'+esc(b.key)+'" aria-label="Quitar '+esc(b.Nombre)+'">Quitar</button>'+(!shown.has(b.key)?'<input type="hidden" name="sites" value="'+esc(b.key)+'">':'')+'</div>').join('')+'</div>':'<p class="tiny muted">Todavía no has seleccionado sitios.</p>');
 document.getElementById('route-site-count').textContent=rows.length+' sitios disponibles · '+selected.size+' seleccionados';
 const jump=form.querySelector('[data-route-show26]');if(jump)jump.textContent='Ver seleccionados ('+selected.size+')';
 decorateCompleteFrames();decorateSearches();
};
document.addEventListener('change',e=>{if(e.target.closest('#route-form')&&(e.target.name==='routeServices'||e.target.name==='sites'))routeChoices();});
document.addEventListener('click',e=>{const b=e.target.closest('[data-route-remove20]');if(!b)return;const f=b.closest('#route-form'),key=b.dataset.routeRemove20;for(const c of f.querySelectorAll('#route-sites [name=sites]'))if(c.value===key)c.checked=false;f._route20Sites?.delete(key);routeChoices();});
let routeCatalog20Pending=null,routeCatalog20Session='',routeCatalog20At=0;
async function refreshRouteCatalog20(){
 if(!token||!state?.user||view!=='rutas')return;if(routeCatalog20Pending)return routeCatalog20Pending;
 const session=token;routeCatalog20Pending=api('hubCatalog',{}).then(next=>{
  if(session!==token||!state?.user)return;
  for(const key of ['branches','routeAccess','services','departments','routeEmployees'])if(next[key]!==undefined)state[key]=next[key];
  routeCatalog20Session=session;routeCatalog20At=Date.now();
  if(view==='rutas'){
   const select=document.querySelector('#route-form [name=routeServices]');if(select){const value=select.value;select.innerHTML=routeServiceOptions20([value]);select.value=value;}
   routeChoices();
  }
 }).catch(e=>{if(view==='rutas'&&session===token)toast('No se pudo actualizar el catálogo de sitios. '+e.message,true);}).finally(()=>{routeCatalog20Pending=null;});return routeCatalog20Pending;
}

document.addEventListener('click',event=>{if(event.target.closest('[data-route-show26]'))document.getElementById('route-selection20')?.scrollIntoView({behavior:'smooth',block:'center'});});

const routeRender20Before=render;render=function(...args){const r=routeRender20Before(...args);if(view==='rutas')routeChoices();if(view==='rutas'&&(routeCatalog20Session!==token||Date.now()-routeCatalog20At>15000))void refreshRouteCatalog20();return r;};
const routeInvalidate20Before=uiLiveInvalidate;uiLiveInvalidate=function(scope){if(scope==='catalogo'){routeCatalog20At=0;if(view==='rutas')void refreshRouteCatalog20();}return routeInvalidate20Before(scope);};


// El sitio se comprueba automáticamente; el envío vuelve a validar un GPS nuevo.
const visitModal21Before=siteModal;
siteModal=function(...args){
 const result=visitModal21Before(...args),form=document.getElementById('visit-form');if(!form)return result;
 const button=form.querySelector('[type=submit]'),message=document.createElement('p'),session=token,site=form.dataset.site;
 button.disabled=true;form.dataset.gpsVerified21='false';message.setAttribute('role','status');message.dataset.visitLocation21='1';message.textContent='Verificando que estás en la sucursal seleccionada…';button.closest('.modal-foot').before(message);
 void getGPS().then(gps=>qaGeoRequest('comprobarVisita',{sitio:Number(site),gps})).then(status=>{
  if(token!==session||!form.isConnected||form.dataset.site!==site)return;
  form.dataset.gpsVerified21=String(status.dentro===true);button.disabled=status.dentro!==true;message.textContent=status.mensaje;message.setAttribute('role',status.dentro?'status':'alert');
 }).catch(error=>{if(token===session&&form.isConnected){button.disabled=true;message.setAttribute('role','alert');message.textContent=error.message;}});
 return result;
};
document.addEventListener('submit',event=>{const f=event.target;if(f.id==='visit-form'&&f.dataset.gpsVerified21!=='true'){event.preventDefault();event.stopImmediatePropagation();const msg=f.querySelector('[data-visit-location21]');if(msg)msg.textContent='Debes estar en la sucursal seleccionada para marcar. Cierra y vuelve a abrir el sitio para comprobar tu ubicación.';}},true);


async function openCloseRequest21(item){
 if((state?.user?.accessRole||state?.user?.role)!=='admin')return;
 try{const sessions=await managementRequest('trackingAdmin',{accion:'panel'}),session=sessions.find(s=>String(s.id)===String(item.sesion_id));
  const summary='<p><strong>'+esc(item.nombre||item.personal_id||'')+'</strong></p><p>'+esc(item.detalle||'')+'</p>';
  if(!session){showModal('Solicitud de cierre anticipado',summary+'<p>Esta solicitud ya fue atendida o la jornada y el tracking ya finalizaron.</p>');return;}
  showModal('Solicitud de cierre anticipado',summary+'<form id="tracking-admin-close"><input type="hidden" name="sesion" value="'+esc(session.id)+'"><label>Qué deseas finalizar<select name="alcance"><option value="ambos">Jornada y tracking</option><option value="jornada">Solo jornada</option><option value="tracking">Solo tracking</option></select></label><label>Motivo de la autorización<textarea name="motivo" minlength="10" maxlength="1500" required></textarea></label><button type="submit" class="danger">Autorizar y finalizar</button></form>');decorateSearches();
 }catch(e){toast(e.message,true);}
}
const closeRequestDecorate21=qaGeoDecorate;

function mountOriginalIncidentEvidence22(){
 const modal=document.getElementById('modal'),body=document.getElementById('modal-body'),form=incidentDetail?.form;if(!modal?.open||!body||!form)return;
 const host=body.querySelector('.detail-fields')?.closest('section')||body.querySelector('.inc-pane-scroll')||body.querySelector('.escalation-pane');if(!host)return;
 const linkKey=value=>{try{const u=new URL(value),id=u.hostname==='drive.google.com'&&(u.pathname.match(/\/d\/([A-Za-z0-9_-]+)/)?.[1]||u.searchParams.get('id'));return id?'drive:'+id:u.href;}catch(_){return String(value);}};
 const existing=new Set([...host.querySelectorAll('a[href]:not(.evidence-link)')].map(a=>linkKey(a.href)));
 const links=(Array.isArray(form._evidenciasOriginales)?form._evidenciasOriginales:form.Evidencia?[form.Evidencia]:[]).filter(link=>!existing.has(linkKey(link)));if(!links.length||host.querySelector('[data-original-evidence22]'))return;
 const section=document.createElement('section');section.dataset.originalEvidence22='1';section.className='inc-evidence-section';const title=document.createElement('h3');title.textContent='Evidencia';section.append(title);
 for(const [index,value]of [...new Set(links)].entries())try{const url=new URL(value);if(!['http:','https:'].includes(url.protocol))continue;const figure=document.createElement('figure'),anchor=document.createElement('a');figure.className='inc-evidence';anchor.href=url.href;anchor.target='_blank';anchor.rel='noopener noreferrer';anchor.textContent='Abrir evidencia '+(index+1);if(url.hostname==='drive.google.com'){const id=url.pathname.match(/\/d\/([A-Za-z0-9_-]+)/)?.[1]||url.searchParams.get('id');if(id&&/^[A-Za-z0-9_-]{10,160}$/.test(id)){const img=document.createElement('img');img.loading='lazy';img.referrerPolicy='no-referrer';img.src='https://drive.google.com/thumbnail?id='+encodeURIComponent(id)+'&sz=w1000';img.alt='Evidencia '+(index+1);Object.assign(img.style,{display:'block',maxWidth:'100%',maxHeight:'300px',objectFit:'contain',borderRadius:'12px'});img.addEventListener('error',()=>img.remove(),{once:true});figure.append(img);}}figure.append(anchor);section.append(figure);}catch(_){}
 host.querySelectorAll(':scope > .evidence-link').forEach(n=>n.remove());host.querySelectorAll('.inc-empty').forEach(n=>{if(n.textContent.trim()==='Sin evidencia adjunta.')n.remove();});host.append(section);
}
const originalMediaInstaller22=installIncidentMedia;installIncidentMedia=function(...args){const r=originalMediaInstaller22(...args);mountOriginalIncidentEvidence22();return r;};
const cleanIncidentApi22=api;api=async function(action,data={}){const result=await cleanIncidentApi22(action,data);return action==='incidentDetail'&&result?.form?{...result,form:incidentPresentation22.cleanIncidentForm(result.form)}:result;};

/* DoctorSV Campo: marca compartida por web, Safari y Android. Sin cambios en datos o autenticación. */
(()=>{
 // La APK25 precarga brand.js versión22. Aplicar el nuevo encuadre incluso si ya está instalado.
function upgradeInstalledLogo31(brand){
 let style=document.getElementById('dsv-login-frame31');
 if(!style){style=document.createElement('style');style.id='dsv-login-frame31';style.textContent=`
@media(max-width:900px){
html.doctor-pearl.dsv-brand #dsv-login-hero{height:calc(clamp(300px,96vw,380px) + 20px)!important;box-sizing:border-box!important;padding:32px 12px!important;display:flex!important;align-items:center!important;justify-content:center!important}
html.doctor-pearl.dsv-brand #dsv-login-hero .dsv-scene{display:block!important;width:auto!important;height:100%!important;max-width:100%!important;max-height:100%!important;aspect-ratio:1/1!important;margin:0!important;flex:none!important}
html.doctor-pearl.dsv-brand body #app .main .topbar #dsv-header-brand{top:calc(12px + var(--dsv-safe-top))!important;height:52px!important}
html.doctor-pearl.dsv-brand body #app .main .topbar #dsv-header-brand svg{height:52px!important}
}`;document.head.append(style);}
 const fit=()=>{const svg=document.querySelector('#dsv-login-hero svg');if(!svg||svg.hasAttribute('data-logo-mesa35'))return;if(svg.getAttribute('viewBox')!=='0 -86 1024 1024')svg.setAttribute('viewBox','0 -86 1024 1024');if(svg.getAttribute('preserveAspectRatio')!=='xMidYMid meet')svg.setAttribute('preserveAspectRatio','xMidYMid meet');};
 fit();
 if(!brand.loginFrame31){const previous=brand.sync;brand.sync=function(...args){const result=previous.apply(this,args);fit();return result;};brand.loginFrame31=true;}
}

 if(window.DoctorSVBrand?.version===22){upgradeInstalledLogo31(window.DoctorSVBrand);return;}
 const ASSETS={"css":"html.doctor-pearl.dsv-brand{--dsv-blue:#1a65cf;--dsv-safe-top:env(safe-area-inset-top,0px);--dsv-safe-bottom:env(safe-area-inset-bottom,0px);--doctor-side:272px;-webkit-text-size-adjust:100%;text-size-adjust:100%}\nhtml.doctor-pearl.dsv-brand body{--doctor-side:272px}\n.dsv-brand .dsv-wordmark{fill:none;stroke:white;stroke-width:12;stroke-linecap:round;stroke-linejoin:round}\n.dsv-brand .dsv-scene{display:block;width:100%;height:auto;overflow:visible}\n.dsv-brand .dsv-orbit{transform-origin:512px 426px;animation:dsv-orbit 12s linear infinite;will-change:transform}\n.dsv-brand .dsv-mini-lights ellipse{animation:dsv-trace 12s linear infinite}\n.dsv-brand:not(.dsv-authenticated) #dsv-header-brand .dsv-mini-lights ellipse,.dsv-brand.dsv-authenticated #dsv-login-hero .dsv-orbit,.dsv-brand body:not(.nav-open) #dsv-sidebar-brand .dsv-mini-lights ellipse{animation-play-state:paused}\n@keyframes dsv-orbit{to{transform:rotate(360deg)}}\n@keyframes dsv-trace{to{stroke-dashoffset:-1720}}\nhtml.doctor-pearl.dsv-brand #login{display:grid!important;place-items:center!important;background:#eaf0f6!important;background-image:none!important;min-height:100vh!important;min-height:var(--dsv-vh,100dvh)!important;padding:32px 20px!important;gap:0!important;grid-template-columns:minmax(0,1fr)!important}\nhtml.doctor-pearl.dsv-brand #login.hidden{display:none!important}\nhtml.doctor-pearl.dsv-brand #login>.login-art,html.doctor-pearl.dsv-brand #login .login-box>.logo,html.doctor-pearl.dsv-brand #login .login-box>p:not(.dsv-login-eyebrow):not(.dsv-login-intro):not(.dsv-login-secure):not(#login-message){display:none!important}\nhtml.doctor-pearl.dsv-brand #login>.login-form{display:block!important;min-height:0!important;padding:0!important;width:400px!important;max-width:100%!important;background:transparent!important}\nhtml.doctor-pearl.dsv-brand #login .dsv-login-box{width:100%!important;max-width:400px!important;padding:0 29px 27px!important;border-radius:34px!important;border:1px solid #d8e3ef!important;background:#f7f9fc!important;color:#142944!important;box-shadow:0 26px 85px #142b4928!important;overflow:hidden!important;position:relative!important;margin:0 auto!important}\nhtml.doctor-pearl.dsv-brand #dsv-login-hero{height:321px;background:#1a65cf;margin:0 -29px 21px;position:relative;overflow:hidden}\nhtml.doctor-pearl.dsv-brand #dsv-login-hero::after{content:\"\";position:absolute;inset:auto -15px -1px;height:30px;background:#f7f9fc;border-radius:50% 50% 0 0/100% 100% 0 0}\nhtml.doctor-pearl.dsv-brand #dsv-login-hero .dsv-scene{width:345px;max-width:100%;margin:-7px auto 0}\nhtml.doctor-pearl.dsv-brand #login .dsv-login-eyebrow{font:650 9px/1.5 \"Segoe UI\",Arial,sans-serif!important;letter-spacing:1.7px!important;color:#62809d!important;margin:0 0 10px!important}\nhtml.doctor-pearl.dsv-brand #login h2{font:650 25px/1.25 \"Segoe UI\",Arial,sans-serif!important;letter-spacing:-.8px!important;color:#142944!important;text-align:left!important;margin:0 0 9px!important}\nhtml.doctor-pearl.dsv-brand #login .dsv-login-intro{font:400 13px/1.55 \"Segoe UI\",Arial,sans-serif!important;color:#708198!important;margin:0 0 23px!important}\nhtml.doctor-pearl.dsv-brand #qa-login-form{display:grid!important;gap:8px!important;min-width:0!important}\nhtml.doctor-pearl.dsv-brand #qa-login-form label{font:600 12px/1.4 \"Segoe UI\",Arial,sans-serif!important;color:#213a55!important;margin:10px 0 0!important;letter-spacing:0!important}\nhtml.doctor-pearl.dsv-brand #qa-login-form input{width:100%!important;height:49px!important;min-height:49px!important;min-width:0!important;max-width:100%!important;border:1px solid #dce4ee!important;border-radius:12px!important;padding:0 14px!important;background:#fff!important;color:#20364f!important;font:400 16px/1.4 \"Segoe UI\",Arial,sans-serif!important;box-shadow:none!important}\nhtml.doctor-pearl.dsv-brand #qa-login-form input:focus{outline:0!important;border-color:#4078c4!important;box-shadow:0 0 0 3px #4078c414!important}\nhtml.doctor-pearl.dsv-brand #qa-login-form .qa-password{display:flex!important;align-items:center!important;border:1px solid #dce4ee!important;border-radius:12px!important;background:#fff!important;gap:0!important}\nhtml.doctor-pearl.dsv-brand #qa-login-form .qa-password input{border:0!important;background:transparent!important;box-shadow:none!important;flex:1!important}\nhtml.doctor-pearl.dsv-brand #qa-login-form .qa-password [data-qa-password]{border:0!important;box-shadow:none!important;background:transparent!important;color:#5b7089!important;font:600 11px \"Segoe UI\",sans-serif!important;min-width:65px!important;width:auto!important;min-height:44px!important;margin:0!important;padding:10px 12px!important}\nhtml.doctor-pearl.dsv-brand #qa-login-form .qa-login-hint{font:400 10px/1.5 \"Segoe UI\",Arial,sans-serif!important;color:#8192a6!important;margin:0!important}\nhtml.doctor-pearl.dsv-brand #qa-login-form #login-submit{display:flex!important;justify-content:center!important;align-items:center!important;gap:10px!important;width:100%!important;height:51px!important;min-height:51px!important;border:0!important;border-radius:12px!important;background:#1a65cf!important;background-image:none!important;color:#fff!important;font:650 14px \"Segoe UI\",Arial,sans-serif!important;margin:12px 0 0!important;box-shadow:0 6px 15px #1766d21c!important}\nhtml.doctor-pearl.dsv-brand #qa-login-form #login-submit:disabled{cursor:wait!important;background:#2459a5!important;opacity:1!important}\nhtml.doctor-pearl.dsv-brand #qa-login-form.dsv-login-busy #login-submit::before{content:\"\";width:16px;height:16px;border:2px solid #ffffff55;border-top-color:white;border-radius:50%;animation:dsv-orbit .75s linear infinite;flex:none}\nhtml.doctor-pearl.dsv-brand #login .dsv-login-secure{display:flex!important;justify-content:center!important;align-items:center!important;gap:7px!important;margin:15px 0 0!important;color:#788da5!important;font:400 10px/1.5 \"Segoe UI\",sans-serif!important}\n.dsv-login-secure svg{width:14px;height:14px;flex:none}\nhtml.doctor-pearl.dsv-brand #login-message{color:#60778f!important;font-size:12px!important;line-height:1.5!important;margin:12px 0 0!important;overflow-wrap:anywhere!important}\nhtml.doctor-pearl.dsv-brand #login-message:empty{display:none!important}\nhtml.doctor-pearl.dsv-brand #login-message.qa-login-error{background:#fff0f1!important;border:1px solid #ecc7cc!important;border-radius:10px!important;padding:11px!important;color:#9c3045!important;font-weight:550!important}\nhtml.doctor-pearl.dsv-brand #qa-login-form .qa4-app-version{color:#94a4b7!important;text-align:center!important;font-size:10px!important;margin:9px 0 0!important;grid-row:20!important}\nhtml.doctor-pearl.dsv-brand #dsv-splash{position:fixed;inset:0;z-index:20000;background:#1a65cf;color:white;display:flex;align-items:center;justify-content:center;overflow:hidden;transition:opacity .25s ease;pointer-events:auto}\nhtml.doctor-pearl.dsv-brand #dsv-splash[hidden]{display:none!important}\nhtml.doctor-pearl.dsv-brand #dsv-splash.dsv-splash-finished{opacity:0;pointer-events:none}\n.dsv-splash-name{position:absolute;top:calc(30px + var(--dsv-safe-top));font:600 9px \"Segoe UI\",sans-serif;letter-spacing:2.5px;color:#d7eaff}\n.dsv-splash-logo{width:min(100%,430px);margin-top:-60px}.dsv-splash-logo>p{text-align:center;font:500 13px/1.5 \"Segoe UI\",sans-serif;color:white;margin:34px 18px 0;text-shadow:0 1px 3px #164d99}\n.dsv-splash-logo .dsv-orbit{animation-duration:3s}\n.dsv-splash-status{position:absolute;bottom:calc(36px + var(--dsv-safe-bottom));font:400 11px \"Segoe UI\",sans-serif;color:#dcecff}\nhtml.doctor-pearl.dsv-brand #session-restore{background:#1a65cf!important;color:#fff!important}html.doctor-pearl.dsv-brand #session-restore>.brand{display:none!important}html.doctor-pearl.dsv-brand #session-restore>p{font-size:12px!important;color:#dcecff!important}.dsv-restore-logo{width:min(100%,400px);margin:auto}.dsv-restore-logo .dsv-orbit{animation-duration:3s}\nhtml.doctor-pearl.dsv-brand body #app #sidebar{background:#1a65cf!important;background-image:none!important;color:white!important;border-right:1px solid #ffffff24!important;padding:13px 12px calc(14px + var(--dsv-safe-bottom))!important;gap:0!important;overflow-y:auto!important;overflow-x:hidden!important;overscroll-behavior:contain!important;-webkit-overflow-scrolling:touch}\nhtml.doctor-pearl.dsv-brand body.nav-open #app #sidebar{width:272px!important;max-width:calc(100% - 48px)!important}\nhtml.doctor-pearl.dsv-brand body #app #sidebar>.logo,html.doctor-pearl.dsv-brand body #app #sidebar>.doctor-side-account,html.doctor-pearl.dsv-brand body #app #sidebar>.nav-label{display:none!important}\nhtml.doctor-pearl.dsv-brand body #dsv-sidebar-brand{text-align:center;padding:14px 0 13px!important;flex:none}\nhtml.doctor-pearl.dsv-brand #dsv-sidebar-brand svg{width:168px!important;height:57px!important;max-width:100%!important;overflow:visible}\nhtml.doctor-pearl.dsv-brand #dsv-sidebar-brand p{font:400 8px/1.5 \"Segoe UI\",sans-serif!important;color:#cee4ff!important;margin:6px 0 0!important}\nhtml.doctor-pearl.dsv-brand #dsv-side-account{display:flex;align-items:center;gap:8px;padding:10px 9px;margin:0 0 10px;border:1px solid #ffffff22;border-radius:11px;background:#ffffff0b;flex:none;min-width:0}\nhtml.doctor-pearl.dsv-brand #dsv-side-account>div{min-width:0;flex:1}\nhtml.doctor-pearl.dsv-brand #dsv-account-name{display:block;color:white;font:600 11px/1.45 \"Segoe UI\",sans-serif;overflow-wrap:anywhere}\nhtml.doctor-pearl.dsv-brand #dsv-account-role{display:block;color:#cce1ff;font:400 8px/1.5 \"Segoe UI\",sans-serif;margin-top:3px;overflow-wrap:anywhere}\n.dsv-account-avatar{width:31px;height:31px;display:grid;place-items:center;border:1px solid #ffffff1c;border-radius:10px;background:#ffffff18;flex:none;color:white}.dsv-account-avatar svg{width:17px;height:17px}\nhtml.doctor-pearl.dsv-brand body #app #sidebar #nav{padding:0!important;gap:2px!important;overflow-x:hidden!important;min-height:0!important}\nhtml.doctor-pearl.dsv-brand body #app #sidebar #nav :is(.ordered-module,.nav-fold,.apk-first-pair){background:transparent!important;background-image:none!important;border:0!important;padding:0!important;margin:0!important;border-radius:0!important;display:block!important;max-height:none!important;overflow:visible!important}\nhtml.doctor-pearl.dsv-brand body #app #sidebar #nav .ordered-module>summary{display:block!important;color:#b6d6ff!important;font:650 8px/1.5 \"Segoe UI\",sans-serif!important;letter-spacing:.8px!important;padding:13px 9px 5px!important;margin:0!important;background:none!important;border:0!important}\nhtml.doctor-pearl.dsv-brand body #app #sidebar #nav :is(button,a),html.doctor-pearl.dsv-brand body #app #sidebar .doctor-side-footer button{display:flex!important;align-items:center!important;gap:9px!important;width:100%!important;min-width:0!important;min-height:44px!important;height:auto!important;padding:10px!important;margin:0!important;border:0!important;border-radius:10px!important;background:transparent!important;background-image:none!important;box-shadow:none!important;color:#deedff!important;font:500 11px/1.4 \"Segoe UI\",sans-serif!important;text-align:left!important;white-space:normal!important;overflow-wrap:anywhere!important;text-shadow:none!important}\nhtml.doctor-pearl.dsv-brand body #app #sidebar #nav :is(button,a)>svg,html.doctor-pearl.dsv-brand body #app #sidebar .doctor-side-footer button>svg{width:17px!important;height:17px!important;flex:0 0 17px!important;color:inherit!important;background:transparent!important;padding:0!important;border:0!important}\nhtml.doctor-pearl.dsv-brand body #app #sidebar #nav :is(button,a)>span{color:inherit!important;background:transparent!important;font-size:inherit!important}\nhtml.doctor-pearl.dsv-brand body #app #sidebar #nav .apk-first-pair button{flex-direction:row!important;justify-content:flex-start!important;min-height:44px!important;padding:10px!important;text-align:left!important;gap:9px!important;border:0!important;border-radius:10px!important;background:transparent!important}\nhtml.doctor-pearl.dsv-brand body #app #sidebar #nav :is(button,a).active,html.doctor-pearl.dsv-brand body #app #sidebar #nav [aria-current=page]{background:#ffffff20!important;color:#fff!important;box-shadow:inset 0 0 0 1px #ffffff18!important;font-weight:650!important}\nhtml.doctor-pearl.dsv-brand body #app #sidebar #nav .ordered-footer,html.doctor-pearl.dsv-brand body #app #sidebar .doctor-side-footer{background:transparent!important;border-top:1px solid #ffffff25!important;padding:8px 0 0!important;margin:13px 0 0!important;gap:0!important}\nhtml.doctor-pearl.dsv-brand body #app #sidebar #nav .qa4-app-version{color:#bedbff!important;font-size:9px!important;padding:10px!important}\nhtml.doctor-pearl.dsv-brand body #app #sidebar #doctor-rail-nav button{color:#deedff!important;background:transparent!important}html.doctor-pearl.dsv-brand body #app #sidebar #doctor-rail-nav button.active{color:#fff!important;background:#ffffff20!important}\nhtml.doctor-pearl.dsv-brand #app .main .topbar{display:flex!important;align-items:center!important;gap:16px!important;background:#1a65cf!important;background-image:none!important;color:#fff!important;border-bottom:1px solid #ffffff20!important;min-height:83px!important;padding:10px 24px 10px 94px!important;box-shadow:0 4px 18px #1a65cf0c!important}\nhtml.doctor-pearl.dsv-brand #dsv-header-brand{display:block!important;flex:0 0 177px!important;line-height:0!important}\nhtml.doctor-pearl.dsv-brand #dsv-header-brand svg{width:177px!important;height:61px!important;overflow:visible!important}\nhtml.doctor-pearl.dsv-brand #app .main .topbar .mobile-logo{display:none!important}\nhtml.doctor-pearl.dsv-brand #app .main .topbar :is(.desktop-title,.muted,#connection,#userrole,#username,.user-name){color:#dceaff!important}\nhtml.doctor-pearl.dsv-brand #app .main .topbar .dsv-top-context{min-width:0!important;flex:1!important}\nhtml.doctor-pearl.dsv-brand #app .main .topbar .dsv-top-actions{display:flex!important;align-items:center!important;gap:10px!important;margin-left:auto!important;flex-wrap:nowrap!important}\nhtml.doctor-pearl.dsv-brand #app .main .topbar .avatar{background:#ffffff20!important;color:white!important;border:1px solid #ffffff20!important}\nhtml.doctor-pearl.dsv-brand #app .main .topbar button{color:white!important;background:transparent!important;border-color:#ffffff40!important}\nhtml.doctor-pearl.dsv-brand #app>#menu-toggle{background:transparent!important;color:white!important;border:0!important;top:17px!important;left:calc(var(--doctor-rail,76px) + 13px)!important;width:66px!important;min-width:66px!important;height:46px!important;padding:6px!important;gap:4px!important;box-shadow:none!important}\nhtml.doctor-pearl.dsv-brand body.nav-open #app>#menu-toggle{left:285px!important}\nhtml.doctor-pearl.dsv-brand body #app>#menu-toggle .doctor-menu-label{color:white!important;font-size:10px!important}\nhtml.doctor-pearl.dsv-brand #app .main .topbar #management-bell{width:40px!important;height:44px!important;border:0!important;padding:8px!important;box-shadow:none!important;background:transparent!important;color:white!important}\nhtml.doctor-pearl.dsv-brand #management-bell-count{border:2px solid #1a65cf!important;background:#d9f8ff!important;color:#175998!important;font-size:8px!important;min-width:16px!important;height:16px!important;padding:0 3px!important;top:0!important;right:0!important}\nhtml.doctor-pearl.dsv-brand #management-bell-count[hidden],html.doctor-pearl.dsv-brand #management-bell-panel[hidden]{display:none!important}\nhtml.doctor-pearl.dsv-brand #management-bell-panel{background:#fff!important;border:1px solid #dce7f1!important;border-radius:17px!important;box-shadow:0 12px 35px #142b4926!important;color:#193750!important;max-height:calc(var(--dsv-vh,100dvh) - 160px)!important;overflow-y:auto!important;overscroll-behavior:contain!important}\nhtml.doctor-pearl.dsv-brand #management-bell-panel header{background:#fff!important;color:#193750!important;display:flex!important;align-items:center!important;gap:7px!important;flex-wrap:wrap!important;border-bottom:1px solid #e8eef5!important}\nhtml.doctor-pearl.dsv-brand #app .main .topbar #management-bell-panel button{background:#fff!important;color:#244d78!important;border-color:#e0e8f1!important;white-space:normal!important;text-align:left!important;overflow-wrap:anywhere!important}\nhtml.doctor-pearl.dsv-brand #app .main .topbar #management-bell-panel .bell-unread{background:#f3f8ff!important}\nhtml.doctor-pearl.dsv-brand #management-bell-panel :is(strong,b,small,span){white-space:normal!important;overflow-wrap:anywhere!important;color:inherit!important}\nhtml.doctor-pearl.dsv-brand #management-bell-panel .bell-item{border-radius:0!important;box-shadow:none!important;width:100%!important;min-width:0!important}\nhtml.doctor-pearl.dsv-brand body #doctor-field-tabs{background:#1a65cf!important;border-top:1px solid #ffffff25!important;box-shadow:0 -5px 18px #163c7810!important;gap:3px!important;padding:8px max(8px,env(safe-area-inset-right,0px)) calc(10px + var(--dsv-safe-bottom)) max(8px,env(safe-area-inset-left,0px))!important}\nhtml.doctor-pearl.dsv-brand body #doctor-field-tabs button{color:#d5e7ff!important;background:transparent!important;border:0!important;min-height:54px!important;font-size:10px!important;line-height:1.25!important;gap:5px!important;padding:6px 2px!important}\nhtml.doctor-pearl.dsv-brand body #doctor-field-tabs button[aria-current=page]{background:#ffffff20!important;color:white!important;box-shadow:inset 0 0 0 1px #ffffff1b!important}\nhtml.doctor-pearl.dsv-brand body #doctor-field-tabs button svg{color:inherit!important;width:22px!important;height:22px!important}\nhtml.doctor-pearl.dsv-brand body :is(#doctor-field-tabs,#sidebar) button:focus-visible{outline:2px solid #b5f4ff!important;outline-offset:-3px!important}\n@media(min-width:901px){html.doctor-pearl.dsv-brand body:not(.nav-open) #sidebar :is(#dsv-sidebar-brand,#dsv-side-account){display:none!important}html.doctor-pearl.dsv-brand body.nav-open .main{margin-left:272px!important}}\n@media(max-width:900px),(max-height:550px) and (orientation:landscape) and (pointer:coarse){\n html.doctor-pearl.dsv-brand body #app .main{margin-left:0!important;min-width:0!important}\n html.doctor-pearl.dsv-brand body #app #sidebar{width:272px!important;max-width:calc(100% - 48px)!important;transform:translateX(-100%)!important;height:var(--dsv-vh,100dvh)!important;padding-top:calc(42px + var(--dsv-safe-top))!important;border-radius:0 20px 20px 0!important;z-index:80!important;visibility:hidden!important}\n html.doctor-pearl.dsv-brand body.nav-open #app #sidebar{transform:translateX(0)!important;visibility:visible!important}\n html.doctor-pearl.dsv-brand body #app #sidebar #doctor-rail-nav{display:none!important}\n html.doctor-pearl.dsv-brand body #app #sidebar #nav{display:flex!important;flex-direction:column!important}\n html.doctor-pearl.dsv-brand body #app .main .topbar{height:calc(89px + var(--dsv-safe-top))!important;min-height:calc(89px + var(--dsv-safe-top))!important;padding:calc(10px + var(--dsv-safe-top)) 15px 10px 77px!important;position:relative!important;justify-content:flex-end!important;gap:0!important;z-index:35!important}\n html.doctor-pearl.dsv-brand #dsv-header-brand{position:absolute!important;left:50%!important;top:calc(13px + var(--dsv-safe-top))!important;transform:translateX(-50%)!important;width:174px!important;height:60px!important}\n html.doctor-pearl.dsv-brand #dsv-header-brand svg{width:174px!important;height:60px!important}\n html.doctor-pearl.dsv-brand #app .main .topbar .dsv-top-context,html.doctor-pearl.dsv-brand #app .main .topbar .mobile-logo,html.doctor-pearl.dsv-brand #app .main .topbar .dsv-user-details,html.doctor-pearl.dsv-brand #app .main .topbar #avatar{display:none!important}\n html.doctor-pearl.dsv-brand #app .main .topbar .dsv-top-actions{position:relative!important;margin:0!important;gap:0!important}\n html.doctor-pearl.dsv-brand #app .main .topbar .dsv-top-actions>[data-cmd]{display:none!important}\n html.doctor-pearl.dsv-brand #app>#menu-toggle{top:calc(18px + var(--dsv-safe-top))!important;left:14px!important;width:52px!important;min-width:52px!important;height:48px!important;display:flex!important;flex-direction:column!important;z-index:90!important}\n html.doctor-pearl.dsv-brand #app>#menu-toggle .doctor-menu-label{font:500 9px \"Segoe UI\",sans-serif!important}\n html.doctor-pearl.dsv-brand body.nav-open #app>#menu-toggle{left:222px!important;top:calc(10px + var(--dsv-safe-top))!important;width:38px!important;min-width:38px!important;height:36px!important;background:#ffffff12!important;border:1px solid #ffffff25!important;border-radius:9px!important}\n html.doctor-pearl.dsv-brand body.nav-open #menu-toggle .doctor-menu-label{display:none!important}\n html.doctor-pearl.dsv-brand body #app #menu-shade{inset:0!important;background:#14294360!important;z-index:75!important}\n html.doctor-pearl.dsv-brand #management-bell-panel{position:fixed!important;top:calc(82px + var(--dsv-safe-top))!important;left:max(12px,env(safe-area-inset-left,0px))!important;right:max(12px,env(safe-area-inset-right,0px))!important;width:auto!important;max-width:none!important;z-index:100!important}\n html.doctor-pearl.dsv-brand body.doctor-has-field-tabs #content{padding-bottom:calc(108px + var(--dsv-safe-bottom))!important}\n html.doctor-pearl.dsv-brand #login{padding:0!important;background:#f7f9fc!important;display:block!important}\n html.doctor-pearl.dsv-brand #login.hidden{display:none!important}\n html.doctor-pearl.dsv-brand #login>.login-form{width:100%!important;max-width:none!important;min-height:var(--dsv-vh,100dvh)!important}\n html.doctor-pearl.dsv-brand #login .dsv-login-box{width:100%!important;max-width:480px!important;min-height:var(--dsv-vh,100dvh)!important;border-radius:0!important;border:0!important;box-shadow:none!important;padding-bottom:calc(28px + var(--dsv-safe-bottom))!important}\n html.doctor-pearl.dsv-brand #dsv-login-hero{height:calc(321px + var(--dsv-safe-top));padding-top:var(--dsv-safe-top)}\n html.doctor-pearl.dsv-brand :is(input,select,textarea){font-size:16px}\n}\n@media(max-width:360px){html.doctor-pearl.dsv-brand #dsv-header-brand,html.doctor-pearl.dsv-brand #dsv-header-brand svg{width:151px!important}html.doctor-pearl.dsv-brand body.nav-open #app #sidebar{width:260px!important}html.doctor-pearl.dsv-brand body.nav-open #app>#menu-toggle{left:210px!important}html.doctor-pearl.dsv-brand #dsv-login-hero{height:290px}html.doctor-pearl.dsv-brand #dsv-login-hero .dsv-scene{width:310px}}\n@media(min-width:901px){html.doctor-pearl.dsv-brand body #app .main{margin-left:var(--doctor-rail,76px)!important;width:calc(100% - var(--doctor-rail,76px))!important;min-width:0!important}html.doctor-pearl.dsv-brand body.nav-open #app .main{margin-left:272px!important;width:calc(100% - 272px)!important}}\n@media(max-width:900px){html.doctor-pearl.dsv-brand body #app .main{width:100%!important}html.doctor-pearl.dsv-brand #app .main .topbar{position:sticky!important;top:0!important}}\nhtml.doctor-pearl.dsv-brand body #app #sidebar :is(.qa4-app-version,#version){color:#bfd9fb!important;font:400 9px/1.5 \"Segoe UI\",sans-serif!important}\nhtml.doctor-pearl.dsv-brand.theme-dark #management-bell-panel,html.doctor-pearl.dsv-brand body.hub-dark #management-bell-panel{background:#101b2a!important;color:#e4edf8!important;border-color:#304257!important}\nhtml.doctor-pearl.dsv-brand.theme-dark #app .main .topbar #management-bell-panel :is(header,button),html.doctor-pearl.dsv-brand body.hub-dark #app .main .topbar #management-bell-panel :is(header,button){background:#101b2a!important;color:#e4edf8!important;border-color:#304257!important}\nhtml.doctor-pearl.dsv-brand.theme-dark #app .main .topbar #management-bell-panel .bell-unread,html.doctor-pearl.dsv-brand body.hub-dark #app .main .topbar #management-bell-panel .bell-unread{background:#1d344d!important}\n@media(prefers-reduced-motion:reduce){.dsv-brand .dsv-orbit,.dsv-brand .dsv-mini-lights ellipse,html.doctor-pearl.dsv-brand #qa-login-form.dsv-login-busy #login-submit::before{animation:none!important}html.doctor-pearl.dsv-brand #dsv-splash{transition:none}}\n\n/* Correcciones de las capturas: una marca, escritorio amplio y navegación consistente. */\n/* La cabecera y Menú comparten el mismo anclaje al viewport durante el scroll. */\nhtml.doctor-pearl.dsv-brand body #app .main .topbar{position:fixed!important;top:0!important;left:0!important;right:0!important;width:100%!important;height:76px!important;min-height:76px!important;padding-top:6px!important;padding-bottom:6px!important;z-index:70!important}\nhtml.doctor-pearl.dsv-brand body #app .main{padding-top:76px!important}\nhtml.doctor-pearl.dsv-brand body #app>#menu-toggle{position:fixed!important;top:11px!important}\n@media(min-width:901px){html.doctor-pearl.dsv-brand body.nav-open #app .main .topbar{left:272px!important;right:0!important;width:calc(100% - 272px)!important}}\n@media(max-width:900px){\n html.doctor-pearl.dsv-brand body #app .main .topbar{top:0!important;left:0!important;right:0!important;width:100%!important;height:calc(76px + var(--dsv-safe-top))!important;min-height:calc(76px + var(--dsv-safe-top))!important;padding-top:calc(6px + var(--dsv-safe-top))!important;padding-bottom:6px!important}\n html.doctor-pearl.dsv-brand body #app .main{padding-top:calc(76px + var(--dsv-safe-top))!important}\n html.doctor-pearl.dsv-brand body #app .main .topbar #dsv-header-brand{top:calc(7px + var(--dsv-safe-top))!important}\n html.doctor-pearl.dsv-brand body #app>#menu-toggle{top:calc(11px + var(--dsv-safe-top))!important}\n html.doctor-pearl.dsv-brand body #app .main .topbar #management-bell-panel{top:calc(72px + var(--dsv-safe-top))!important}\n}\n.dsv-brand .dsv-caption-credit{display:block;text-align:center;color:#d8ebff;font:400 11px/1.5 \"Segoe UI\",Arial,sans-serif;letter-spacing:.2px;margin:9px 0 0}\n.dsv-brand .dsv-splash-logo>p{margin-top:34px!important;transform:translateY(38px)}\n.dsv-brand .dsv-splash-logo>.dsv-caption-credit{font-size:12px;margin-top:9px;transform:translateY(38px)}\nhtml.doctor-pearl.dsv-brand #dsv-sidebar-brand>.dsv-caption-credit{font-size:7px;line-height:1.5;text-align:inherit;margin:4px 0 0 6px;color:#c8dfff}\n.dsv-brand .dsv-hero-caption{display:none}\n.dsv-brand .dsv-login-credit{display:block;font:400 10px/1.5 \"Segoe UI\",Arial,sans-serif;color:#69859f;margin:-3px 0 11px}\nhtml.doctor-pearl.dsv-brand.dsv-dark .dsv-login-credit{color:#a6bed8}\nhtml.doctor-pearl.dsv-brand body #app #sidebar :is(.logo,.brand,.doctor-rail-brand){display:none!important}\nhtml.doctor-pearl.dsv-brand body.nav-open #app .main .topbar #dsv-header-brand{display:none!important}\nhtml.doctor-pearl.dsv-brand .dsv-login-fields{min-width:0}\nhtml.doctor-pearl.dsv-brand #login .dsv-login-fields>.logo,html.doctor-pearl.dsv-brand #login .dsv-login-fields>p.muted:not(#login-message){display:none!important}\nhtml.doctor-pearl.dsv-brand #qa-login-form .qa4-app-version{grid-row:auto!important;margin:12px 0 0!important;min-height:0!important}\nhtml.doctor-pearl.dsv-brand body #app #content{width:100%!important;max-width:none!important;min-width:0!important;box-sizing:border-box!important}\nhtml.doctor-pearl.dsv-brand body #app #content :is(.hub-two,.hub-three,.metrics,.grid,.hub-grid)>*{min-width:0}\nhtml.doctor-pearl.dsv-brand body :is(#sidebar,#nav,#doctor-rail-nav){scrollbar-width:none!important;-ms-overflow-style:none}\nhtml.doctor-pearl.dsv-brand body :is(#sidebar,#nav,#doctor-rail-nav)::-webkit-scrollbar{width:0!important;height:0!important;display:none!important}\nhtml.doctor-pearl.dsv-brand *{scrollbar-width:thin;scrollbar-color:#a3b4c6 transparent}\nhtml.doctor-pearl.dsv-brand *::-webkit-scrollbar{width:6px!important;height:6px!important}\nhtml.doctor-pearl.dsv-brand *::-webkit-scrollbar-track{background:transparent!important}\nhtml.doctor-pearl.dsv-brand *::-webkit-scrollbar-thumb{background:#a3b4c6!important;border-radius:9px!important;border:1px solid transparent!important;background-clip:padding-box!important}\nhtml.doctor-pearl.dsv-brand *::-webkit-scrollbar-button{display:none!important;width:0!important;height:0!important}\nhtml.doctor-pearl.dsv-brand body #app #content *::-webkit-scrollbar-button{display:none!important;width:0!important;height:0!important}\nhtml.doctor-pearl.dsv-brand body #app #content :is(.table-wrap,.table-scroll,.hub-table-wrap,.premium-table-scroll){overflow-x:auto!important}\n@media(min-width:901px){\n html.doctor-pearl.dsv-brand #login{display:block!important;padding:0!important;min-height:100vh!important;background:#f7f9fc!important}\n html.doctor-pearl.dsv-brand #login>.login-form{width:100%!important;max-width:none!important;padding:0!important}\n html.doctor-pearl.dsv-brand #login .dsv-login-box{display:grid!important;grid-template-columns:minmax(0,1.12fr) minmax(380px,1fr)!important;gap:0!important;max-width:none!important;width:100%!important;min-height:100vh!important;min-height:var(--dsv-vh,100dvh)!important;border:0!important;border-radius:0!important;box-shadow:none!important;padding:0!important;overflow:visible!important}\n html.doctor-pearl.dsv-brand #dsv-login-hero{grid-column:1!important;grid-row:1!important;display:flex!important;flex-direction:column!important;align-items:center!important;justify-content:center!important;margin:0!important;height:auto!important;min-height:var(--dsv-vh,100dvh)!important;padding:42px 18px!important;overflow:hidden!important;background:#1a65cf!important}\n html.doctor-pearl.dsv-brand #dsv-login-hero .dsv-scene{width:min(90%,650px)!important;max-width:100%!important;margin:0!important;flex:none}\n html.doctor-pearl.dsv-brand #dsv-login-hero::after{content:'Tu equipo. Siempre conectado.'!important;position:static!important;inset:auto!important;height:auto!important;display:block!important;background:none!important;border-radius:0!important;margin:24px 0 0!important;color:#e2f2ff!important;font:500 14px/1.5 \"Segoe UI\",sans-serif!important;letter-spacing:.3px!important}\n html.doctor-pearl.dsv-brand #dsv-login-hero::after{display:none!important;content:none!important}\n html.doctor-pearl.dsv-brand #dsv-login-hero .dsv-hero-caption{display:block;flex:none;height:0;overflow:visible;margin:48px 0 0;text-align:center}\n html.doctor-pearl.dsv-brand #dsv-login-hero .dsv-hero-caption>p{color:#e2f2ff;font:500 14px/1.5 \"Segoe UI\",Arial,sans-serif;letter-spacing:.3px;margin:0}\n html.doctor-pearl.dsv-brand #dsv-login-hero .dsv-hero-caption>.dsv-caption-credit{font-size:12px;margin-top:9px}\n html.doctor-pearl.dsv-brand #login .dsv-login-credit{display:none}\n html.doctor-pearl.dsv-brand #login .dsv-login-fields{grid-column:2!important;grid-row:1!important;width:100%!important;align-self:center!important;justify-self:center!important;padding:45px clamp(32px,5vw,90px)!important;max-width:600px!important}\n html.doctor-pearl.dsv-brand #login .dsv-login-fields h2{font-size:32px!important;line-height:1.22!important;margin-bottom:14px!important}\n html.doctor-pearl.dsv-brand #login .dsv-login-intro{font-size:15px!important;margin-bottom:28px!important}\n html.doctor-pearl.dsv-brand #qa-login-form label{font-size:13px!important;margin-top:14px!important}\n html.doctor-pearl.dsv-brand #qa-login-form input{height:52px!important;min-height:52px!important}\n html.doctor-pearl.dsv-brand #qa-login-form #login-submit{height:53px!important;font-size:15px!important}\n html.doctor-pearl.dsv-brand body:not(.nav-open) #app #sidebar{width:272px!important;transform:translateX(-100%)!important;visibility:hidden!important}\n html.doctor-pearl.dsv-brand body:not(.nav-open) #app .main{margin-left:0!important;width:100%!important}\n html.doctor-pearl.dsv-brand body:not(.nav-open) #app>#menu-toggle{left:14px!important}\n html.doctor-pearl.dsv-brand body #app #sidebar #doctor-rail-nav{display:none!important}\n html.doctor-pearl.dsv-brand body #app #content{padding:28px clamp(22px,2.5vw,42px)!important}\n}\n@media(max-width:900px){\n html.doctor-pearl.dsv-brand body #app #sidebar{padding-top:calc(9px + var(--dsv-safe-top))!important}\n html.doctor-pearl.dsv-brand body #dsv-sidebar-brand{max-width:calc(100% - 38px)!important;text-align:left!important;padding:5px 0 13px!important;margin:0!important}\n html.doctor-pearl.dsv-brand #dsv-sidebar-brand svg{width:164px!important;height:56px!important}\n html.doctor-pearl.dsv-brand #dsv-sidebar-brand p{font-size:8px!important;margin:5px 0 0 6px!important;white-space:normal!important}\n html.doctor-pearl.dsv-brand body.nav-open #app>#menu-toggle{top:calc(16px + var(--dsv-safe-top))!important}\n html.doctor-pearl.dsv-brand #login .dsv-login-fields{padding:0!important;max-width:none!important;width:100%!important}\n}\n/* Una paleta oscura para todos los roles y componentes, sin depender de su módulo. */\nhtml.doctor-pearl.dsv-brand.dsv-dark,html.doctor-pearl.dsv-brand.dsv-dark body{\n color-scheme:dark;\n --bg:#000000!important;--card:#000000!important;--soft:#000000!important;--ink:#edf3fb!important;--text:#edf3fb!important;--muted:#a8b8cb!important;--line:#2a3a4d!important;\n --pearl-bg:#000000!important;--pearl-card:#000000!important;--pearl-ink:#edf3fb!important;--pearl-muted:#a8b8cb!important;--pearl-line:#2a3a4d!important;--clinical-bg:#000000!important;\n background:#000000!important;color:#edf3fb!important\n}\nhtml.doctor-pearl.dsv-brand.dsv-dark body #app :is(.main,.content){background:#000000!important;background-image:none!important;color:#edf3fb!important}\nhtml.doctor-pearl.dsv-brand.dsv-dark body #app #sidebar,html.doctor-pearl.dsv-brand.dsv-dark body #app .main .topbar,html.doctor-pearl.dsv-brand.dsv-dark body #doctor-field-tabs{background:#000000!important;background-image:none!important;color:#edf3fb!important;border-color:#2a3a4d!important}\nhtml.doctor-pearl.dsv-brand.dsv-dark body #app #sidebar :is(.ordered-module,.nav-fold,.ordered-footer,.doctor-side-footer,.apk-first-pair){background:transparent!important;background-image:none!important;border-color:#2a3a4d!important}\nhtml.doctor-pearl.dsv-brand.dsv-dark body #app #sidebar #nav :is(button,a){background:transparent!important;color:#c9d7e9!important;filter:none!important}\nhtml.doctor-pearl.dsv-brand.dsv-dark body #app #sidebar #nav :is(button,a).active,html.doctor-pearl.dsv-brand.dsv-dark body #app #sidebar #nav [aria-current=page],html.doctor-pearl.dsv-brand.dsv-dark body #app #sidebar #nav .apk-first-pair button.active{\n background:#204e86!important;background-image:none!important;color:#fff!important;box-shadow:inset 3px 0 #9be9ff,inset 0 0 0 1px #5c98ca!important;font-weight:650!important\n}\nhtml.doctor-pearl.dsv-brand.dsv-dark body #doctor-field-tabs button{background:transparent!important;color:#aabfd7!important}\nhtml.doctor-pearl.dsv-brand.dsv-dark body #doctor-field-tabs button[aria-current=page]{background:#204e86!important;color:#fff!important;box-shadow:inset 0 0 0 1px #5c98ca!important}\nhtml.doctor-pearl.dsv-brand.dsv-dark #dsv-side-account{background:#000000!important;border-color:#2d4259!important}\nhtml.doctor-pearl.dsv-brand.dsv-dark body #app #content :is(.card,.hub-card,.hub-panel,.panel,.metric,.hub-metric,.info-tile,.detail-field,.list-item,.ax-panel,.ax-kpi,.ax-range,.hub-filters,.people-today-filters,.people-today-card,.people-today-search,.premium-service-chart,.service-chart-inner,.premium-operational-panel,.complete-filter-frame,.complete-panel-frame,.premium-branch-results,.attendance-detail-net,.radio-day-card,.radio-list-card,.service-report-section,.site-check,.question-editor,.site-card){background:#000000!important;background-image:none!important;color:#edf3fb!important;border-color:#2a3a4d!important;box-shadow:none!important}\nhtml.doctor-pearl.dsv-brand.dsv-dark body #app #content :is(.hub-card,.panel,.people-today-card,.complete-panel-frame)>:is(h2,summary,header),html.doctor-pearl.dsv-brand.dsv-dark body #app #content .people-today-heading{background:#172b42!important;background-image:none!important;color:#f0f6ff!important;border-color:#2a3a4d!important}\nhtml.doctor-pearl.dsv-brand.dsv-dark body #app #content .people-today-filters .people-filter-title{background:#172b42!important;color:#f0f6ff!important;border-color:#304865!important}\nhtml.doctor-pearl.dsv-brand.dsv-dark body #app #content :is(h1,h2,h3,h4,strong,b,label,legend){color:#edf3fb!important}\nhtml.doctor-pearl.dsv-brand.dsv-dark body #app #content :is(p,small,.muted,.tiny){color:#adbed2!important}\nhtml.doctor-pearl.dsv-brand.dsv-dark body #app #content :is(input,select,textarea),html.doctor-pearl.dsv-brand.dsv-dark body #modal :is(input,select,textarea){background:#000000!important;background-image:none!important;color:#edf3fb!important;border-color:#34485f!important;color-scheme:dark}\nhtml.doctor-pearl.dsv-brand.dsv-dark :is(input,textarea)::placeholder{color:#97aac3!important;opacity:1!important}\nhtml.doctor-pearl.dsv-brand.dsv-dark body #app #content :is(table,tbody,tr,td){background:#000000!important;color:#d9e5f4!important;border-color:#2b3a4c!important}\nhtml.doctor-pearl.dsv-brand.dsv-dark body #app #content :is(thead,th){background:#000000!important;color:#b9d5f3!important;border-color:#31445d!important}\nhtml.doctor-pearl.dsv-brand.dsv-dark body #app #content tr:nth-child(even)>td{background:#000000!important}\nhtml.doctor-pearl.dsv-brand.dsv-dark body #app #content a{color:#9dcaff!important}\nhtml.doctor-pearl.dsv-brand.dsv-dark body #modal,html.doctor-pearl.dsv-brand.dsv-dark body #modal :is(.modal-body,.modal-head,.modal-foot,.card,.detail-field,.info-tile,.panel,.service-report-section,.inc-pane,.escalation-pane,.incident-message,.escalation-message,.attendance-mark-card){background:#000000!important;background-image:none!important;color:#edf3fb!important;border-color:#31445d!important}\nhtml.doctor-pearl.dsv-brand.dsv-dark body #modal :is(h2,h3,h4,p,label,legend,strong,small,span){color:inherit!important}\nhtml.doctor-pearl.dsv-brand.dsv-dark body #management-bell-panel,html.doctor-pearl.dsv-brand.dsv-dark body #app .main .topbar #management-bell-panel :is(header,button){background:#000000!important;color:#e5eefb!important;border-color:#304257!important}\nhtml.doctor-pearl.dsv-brand.dsv-dark body #app .main .topbar #management-bell-panel .bell-unread{background:#000000!important}\nhtml.doctor-pearl.dsv-brand.dsv-dark body #management-bell-count{background:#bdefff!important;color:#173b5b!important;border-color:#000000!important}\nhtml.doctor-pearl.dsv-brand.dsv-dark body #app #content :is(.form-choice,.service-tab,[data-open-service],[data-real-service]){background:#000000!important;background-image:none!important;color:#edf3fb!important;border-color:#3c536e!important}\nhtml.doctor-pearl.dsv-brand.dsv-dark body #app #content [data-real-service] .arrow{color:#d0e7ff!important}\nhtml.doctor-pearl.dsv-brand.dsv-dark body #app #content [data-real-service] .symbol{background:#203147!important;border:1px solid #345070!important}\nhtml.doctor-pearl.dsv-brand.dsv-dark body #app #content svg text{fill:#b9cce2!important}\nhtml.doctor-pearl.dsv-brand.dsv-dark body #app #content :is(.notice,.empty){background:#000000!important;color:#c6d7ea!important;border-color:#304865!important}\nhtml.doctor-pearl.dsv-brand.dsv-dark body #toast{background:#000000!important;color:#edf3fb!important;border-color:#3b5473!important}\nhtml.doctor-pearl.dsv-brand.dsv-dark #login,html.doctor-pearl.dsv-brand.dsv-dark #login .dsv-login-box{background:#000000!important;color:#edf3fb!important}\nhtml.doctor-pearl.dsv-brand.dsv-dark #login .dsv-login-fields :is(h2,label){color:#edf3fb!important}\nhtml.doctor-pearl.dsv-brand.dsv-dark #login .dsv-login-fields :is(.dsv-login-intro,.dsv-login-eyebrow,.dsv-login-secure,.qa-login-hint,#login-message){color:#acbfd6!important}\nhtml.doctor-pearl.dsv-brand.dsv-dark #qa-login-form :is(input,.qa-password){background:#000000!important;color:#edf3fb!important;border-color:#344c68!important}\nhtml.doctor-pearl.dsv-brand.dsv-dark #qa-login-form .qa-password [data-qa-password]{color:#b4cce5!important}\nhtml.doctor-pearl.dsv-brand.dsv-dark #dsv-login-hero,html.doctor-pearl.dsv-brand.dsv-dark #dsv-splash,html.doctor-pearl.dsv-brand.dsv-dark #session-restore{background:#000000!important}\nhtml.doctor-pearl.dsv-brand.dsv-dark :is(#dsv-login-hero,#dsv-splash,#session-restore) svg>rect{fill:#000000!important}\nhtml.doctor-pearl.dsv-brand.dsv-dark #dsv-login-hero::after{background:#000000!important}\nhtml.doctor-pearl.dsv-brand.dsv-dark #login-message.qa-login-error{background:#351c29!important;color:#ffbdca!important;border-color:#7d3c50!important}\nhtml.doctor-pearl.dsv-brand.dsv-dark *{scrollbar-color:#455c77 transparent}\nhtml.doctor-pearl.dsv-brand.dsv-dark *::-webkit-scrollbar-thumb{background:#455c77!important}\n\n/* Native root owns system-bar padding; Safari keeps its CSS safe areas. */\nhtml.doctor-pearl.dsv-brand body.native-app{--dsv-safe-top:0px!important;--dsv-safe-bottom:0px!important}\n\nhtml.doctor-pearl.dsv-brand #session-restore .dsv-restore-logo{width:min(82vw,400px,58dvh)!important;margin:0 auto!important}html.doctor-pearl.dsv-brand #session-restore .dsv-restore-logo svg{display:block;width:100%;height:auto}html.doctor-pearl.dsv-brand #session-restore>p{margin:36px 20px 0!important;line-height:1.6!important;padding:0!important;position:static!important;transform:none!important}\n\nhtml.doctor-pearl.dsv-brand body #app>#menu-toggle{display:inline-flex!important;visibility:visible!important;opacity:1!important;z-index:200!important;align-items:center!important;pointer-events:auto!important}@media(min-width:901px){html.doctor-pearl.dsv-brand body.nav-open #app>#menu-toggle{left:285px!important;top:11px!important}html.doctor-pearl.dsv-brand body:not(.nav-open) #app>#menu-toggle{left:14px!important;top:11px!important}}\n\nhtml.doctor-pearl.dsv-brand body #dsv-sidebar-brand{padding-bottom:6px!important}\nhtml.doctor-pearl.dsv-brand #dsv-sidebar-brand>:is(p,.dsv-caption-credit){display:none!important}\nhtml.doctor-pearl.dsv-brand body #app #sidebar #dsv-account-name{font-size:16px!important;line-height:1.4!important;font-weight:650!important;overflow-wrap:anywhere}\nhtml.doctor-pearl.dsv-brand body #app #sidebar #dsv-account-role{font-size:12px!important;line-height:1.4!important}\nhtml.doctor-pearl.dsv-brand body #dsv-side-signoff{padding:20px 8px 8px!important;text-align:center!important;color:#e6f1ff!important;font-size:10px!important;line-height:1.7!important;flex:none}\nhtml.doctor-pearl.dsv-brand body #dsv-side-signoff p{font:400 10px/1.7 system-ui!important;margin:0 0 4px!important;color:inherit!important}\nhtml.doctor-pearl.dsv-brand body #dsv-side-signoff small{display:block!important;font:500 10px/1.5 system-ui!important;color:inherit!important;margin-top:9px!important;opacity:.85}\nhtml.doctor-pearl.dsv-brand #nav .qa4-app-version{display:none!important}\n.dsv-combo{display:block;position:relative;width:100%;min-width:0;max-width:100%}\nhtml.doctor-pearl.dsv-brand body #app #content label[data-dsv-search-merged]{display:none!important}\nhtml.doctor-pearl body .dsv-combo>.dsv-combo-input{width:100%!important;min-width:0!important;padding-right:30px!important;margin:0!important;height:46px!important;box-sizing:border-box!important}\n.dsv-combo:after{content:'⌄';position:absolute;right:12px;top:50%;transform:translateY(-50%);pointer-events:none;color:var(--muted,#61748b)}\nhtml.doctor-pearl body .dsv-combo>select.dsv-combo-source{position:absolute!important;width:1px!important;min-width:0!important;max-width:1px!important;height:1px!important;min-height:0!important;padding:0!important;border:0!important;opacity:0!important;pointer-events:none!important;clip-path:inset(50%);overflow:hidden!important;left:0;bottom:0}\n.dsv-combo-list{position:fixed;z-index:20000;background:#fff;color:#17344f;border:1px solid #c7d8e8;border-radius:12px;box-shadow:0 10px 24px #122b4425;overflow:auto;overscroll-behavior:contain;font:400 14px/1.45 system-ui;box-sizing:border-box;padding:5px}\n.dsv-combo-list [role=option]{padding:10px 12px;border-radius:8px;cursor:pointer;overflow-wrap:anywhere;white-space:normal}\n.dsv-combo-list [role=option]:is(:hover,.is-focused){background:#edf4ff;color:#174d96}.dsv-combo-list [aria-selected=true]{font-weight:650}.dsv-combo-note{display:block;padding:10px 12px;color:#65798b}\nhtml.dsv-dark .dsv-combo-list{background:#000;color:#f5f5f5;border-color:#454545}html.dsv-dark .dsv-combo-list [role=option]:is(:hover,.is-focused){background:#204e86;color:white}\nhtml.doctor-pearl.dsv-brand body #management-bell-panel{width:min(310px,calc(100vw - 24px))!important;max-height:min(52vh,390px)!important;border-radius:13px!important}\nhtml.doctor-pearl.dsv-brand body #management-bell-panel>header{padding:10px 12px!important;gap:8px!important}\nhtml.doctor-pearl.dsv-brand body #management-bell-panel .bell-item{padding:10px 12px!important;gap:8px!important}\nhtml.doctor-pearl.dsv-brand body #management-bell-panel .bell-item-icon{padding:6px!important}\nhtml.doctor-pearl.dsv-brand body #management-bell-panel .bell-item :is(strong,b,span){font-size:11px!important;line-height:1.4!important}\nhtml.doctor-pearl.dsv-brand body #management-bell-panel .bell-item small{font-size:10px!important}\nhtml.doctor-pearl.dsv-brand body #toast{width:max-content!important;max-width:min(310px,calc(100vw - 28px))!important;padding:11px 14px!important;font-size:12px!important;line-height:1.45!important;border-radius:12px!important;box-sizing:border-box;white-space:normal!important}\n\n.dsv-combo-list{touch-action:pan-y!important;-webkit-overflow-scrolling:touch;overscroll-behavior-y:contain;overflow-y:auto!important}\n.dsv-combo-list [role=option]{touch-action:pan-y!important;user-select:none;-webkit-user-select:none}\n#route-services20{border:1px solid var(--line,#d7e2ef);border-radius:13px;padding:14px;margin:14px 0;min-width:0}\n#route-services20 legend{font-weight:650;font-size:13px;padding:0 6px}\n.route-service-grid20{display:grid;grid-template-columns:repeat(auto-fit,minmax(135px,1fr));gap:10px}\nhtml.doctor-pearl body #route-form .route-service20{display:flex!important;align-items:center;gap:9px;padding:12px!important;border:1px solid var(--line,#d7e2ef);border-left:4px solid var(--route-tone);border-radius:10px;cursor:pointer;font-size:13px!important}\nhtml.doctor-pearl body #route-form .route-service20 input{width:18px!important;min-width:18px!important;height:18px!important;margin:0!important;accent-color:var(--route-tone)}\n#route-selection20{border:1px solid var(--line,#d7e2ef);border-radius:13px;margin:18px 0;padding:14px}\n#route-selection20 h3{font-size:14px;margin:0 0 10px}.route-basket20{display:grid;gap:8px}\n.route-basket20>div{display:flex;align-items:center;justify-content:space-between;gap:12px;border-bottom:1px solid var(--line,#d7e2ef);padding:8px 0;font-size:12px}\n.route-basket20 span{min-width:0;overflow-wrap:anywhere}.route-basket20 small{display:block;color:var(--muted,#61748b);margin-top:4px}\n\n.dsv-combo-list{display:flex!important;flex-direction:column!important;overflow:hidden!important;padding:7px!important;gap:7px!important}\n.dsv-combo-options{overflow-y:auto;overflow-x:hidden;min-height:45px;flex:1;touch-action:pan-y;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;position:relative}\nhtml body .dsv-combo-list>.dsv-combo-search{display:block!important;flex:0 0 auto;width:100%!important;box-sizing:border-box!important;border:1px solid #c5d5e6!important;background:#f8fbff!important;color:#17344f!important;border-radius:8px!important;padding:9px 11px!important;margin:0!important;min-height:42px!important;font:400 16px/1.4 system-ui!important}\nhtml.dsv-dark body .dsv-combo-list>.dsv-combo-search{background:#111!important;color:#fff!important;border-color:#444!important}\n.dsv-combo-input[readonly]{cursor:pointer;caret-color:transparent}\n\n/* Aro completo: reserva espacio para el halo durante toda la rotación. */\n@media(max-width:900px){\nhtml.doctor-pearl.dsv-brand #dsv-login-hero{height:calc(clamp(300px,96vw,380px) + 20px)!important;box-sizing:border-box!important;padding:32px 12px 32px!important;display:flex!important;align-items:center!important;justify-content:center!important}\nhtml.doctor-pearl.dsv-brand #dsv-login-hero .dsv-scene{display:block!important;width:auto!important;height:100%!important;max-width:100%!important;max-height:100%!important;aspect-ratio:1/1!important;margin:0!important;flex:none!important}\n}\n\n@media(max-width:900px){html.doctor-pearl.dsv-brand body #app .main .topbar #dsv-header-brand{top:calc(12px + var(--dsv-safe-top))!important;height:52px!important}html.doctor-pearl.dsv-brand body #app .main .topbar #dsv-header-brand svg{height:52px!important}}\n","hero":"<svg class=\"dsv-scene\" viewBox=\"0 -86 1024 1024\" preserveAspectRatio=\"xMidYMid meet\" xmlns=\"http://www.w3.org/2000/svg\" role=\"img\" aria-labelledby=\"dsv-login-splash-logo-title dsv-login-splash-logo-desc\">\n      <title id=\"dsv-login-splash-logo-title\">DoctorSV Campo</title>\n      <desc id=\"dsv-login-splash-logo-desc\">Logo blanco rodeado por dos luces azules y turquesas que giran en círculo.</desc>\n      <defs>\n        <radialGradient id=\"dsv-login-splash-background\" cx=\"50%\" cy=\"50%\" r=\"72%\">\n          <stop offset=\"0\" stop-color=\"#1a65cf\"/>\n          <stop offset=\".53\" stop-color=\"#1a65cf\"/>\n          <stop offset=\"1\" stop-color=\"#1a65cf\"/>\n        </radialGradient>\n        <radialGradient id=\"dsv-login-splash-ambient\">\n          <stop stop-color=\"#76dfff\" stop-opacity=\".38\"/>\n          <stop offset=\"1\" stop-color=\"#76dfff\" stop-opacity=\"0\"/>\n        </radialGradient>\n        <linearGradient id=\"dsv-login-splash-arc\" x1=\"0\" y1=\"-372\" x2=\"0\" y2=\"372\" gradientUnits=\"userSpaceOnUse\">\n          <stop stop-color=\"#86ddff\" stop-opacity=\"0\"/>\n          <stop offset=\".25\" stop-color=\"#78daff\" stop-opacity=\".42\"/>\n          <stop offset=\".49\" stop-color=\"#8bffff\"/>\n          <stop offset=\".53\" stop-color=\"#b2fffc\"/>\n          <stop offset=\".76\" stop-color=\"#78daff\" stop-opacity=\".5\"/>\n          <stop offset=\"1\" stop-color=\"#86ddff\" stop-opacity=\"0\"/>\n        </linearGradient>\n        <filter id=\"dsv-login-splash-wide-glow\" x=\"-100%\" y=\"-100%\" width=\"300%\" height=\"300%\" color-interpolation-filters=\"sRGB\">\n          <feGaussianBlur stdDeviation=\"31\"/>\n        </filter>\n        <filter id=\"dsv-login-splash-blue-glow\" x=\"-70%\" y=\"-70%\" width=\"240%\" height=\"240%\" color-interpolation-filters=\"sRGB\">\n          <feGaussianBlur stdDeviation=\"14\"/>\n        </filter>\n        <filter id=\"dsv-login-splash-cyan-glow\" x=\"-40%\" y=\"-40%\" width=\"180%\" height=\"180%\" color-interpolation-filters=\"sRGB\">\n          <feGaussianBlur stdDeviation=\"4.5\"/>\n        </filter>\n        <g id=\"dsv-login-splash-arcs\" fill=\"none\">\n          <path d=\"M -145 -342 A 372 372 0 0 0 -145 342\"/>\n          <path d=\"M 145 -342 A 372 372 0 0 1 145 342\"/>\n        </g>\n      </defs>\n      <rect width=\"1024\" height=\"852\" fill=\"#1a65cf\"/>\n      <ellipse cx=\"83\" cy=\"426\" rx=\"310\" ry=\"365\" fill=\"url(#dsv-login-splash-ambient)\"/>\n      <ellipse cx=\"941\" cy=\"426\" rx=\"310\" ry=\"365\" fill=\"url(#dsv-login-splash-ambient)\"/>\n      <!-- Solo gira la luz; el nombre y el texto permanecen inmóviles. -->\n      <g class=\"dsv-orbit\" aria-hidden=\"true\">\n        <g transform=\"translate(512 426)\" stroke-linecap=\"round\">\n          <use href=\"#dsv-login-splash-arcs\" stroke=\"#76dfff\" stroke-width=\"102\" opacity=\".72\" filter=\"url(#dsv-login-splash-wide-glow)\"/>\n          <use href=\"#dsv-login-splash-arcs\" stroke=\"url(#dsv-login-splash-arc)\" stroke-width=\"38\" opacity=\".85\" filter=\"url(#dsv-login-splash-blue-glow)\"/>\n          <use href=\"#dsv-login-splash-arcs\" stroke=\"url(#dsv-login-splash-arc)\" stroke-width=\"12\" filter=\"url(#dsv-login-splash-cyan-glow)\"/>\n          <use href=\"#dsv-login-splash-arcs\" stroke=\"url(#dsv-login-splash-arc)\" stroke-width=\"1.25\" opacity=\".95\"/>\n        </g>\n      </g>\n      <!-- Letras vectoriales dibujadas con código: no dependen de una fuente ni de una imagen. -->\n      <g class=\"dsv-wordmark\" transform=\"translate(282 363)\">\n        <path d=\"M 8 68 V 4 H 24 C 47 4 53 15 53 36 C 53 58 45 68 24 68 Z\"/>\n        <path d=\"M 102 42 C 102 25 94 17 80 17 C 65 17 59 27 59 43 C 59 59 67 69 81 69 C 95 69 102 59 102 42 Z\"/>\n        <path d=\"M 149 24 C 144 19 139 17 132 17 C 116 17 109 28 109 43 C 109 59 118 69 133 69 C 141 69 146 66 151 61\"/>\n        <path d=\"M 186 19 H 165 M 165 4 V 58 C 165 77 176 85 190 85 C 209 85 224 70 236 58\"/>\n        <path d=\"M 282 41 C 282 25 274 17 260 17 C 246 17 238 27 238 43 C 238 59 246 68 260 68 C 275 68 282 57 282 41 Z\"/>\n        <path d=\"M 260 40 V 44\" stroke-width=\"13\"/>\n        <path d=\"M 301 68 V 39 C 301 24 309 17 324 17\"/>\n        <path d=\"M 379 10 C 374 4 367 1 358 1 C 343 1 335 9 335 20 C 335 31 346 35 359 38 C 373 42 380 46 380 56 C 380 67 371 72 358 72 C 347 72 339 68 333 62\"/>\n        <path d=\"M 388 2 L 414 69 L 444 2\"/>\n      </g>\n      <text x=\"519\" y=\"520\" fill=\"#e0efff\" font-family=\"Segoe UI,Arial,sans-serif\" font-size=\"29\" font-weight=\"600\" letter-spacing=\"15\" text-anchor=\"middle\">CAMPO</text>\n    </svg>","splash":"<svg class=\"dsv-scene\" viewBox=\"90 75 844 702\" xmlns=\"http://www.w3.org/2000/svg\" role=\"img\" aria-labelledby=\"dsv-splash-splash-logo-title dsv-splash-splash-logo-desc\">\n      <title id=\"dsv-splash-splash-logo-title\">DoctorSV Campo</title>\n      <desc id=\"dsv-splash-splash-logo-desc\">Logo blanco rodeado por dos luces azules y turquesas que giran en círculo.</desc>\n      <defs>\n        <radialGradient id=\"dsv-splash-splash-background\" cx=\"50%\" cy=\"50%\" r=\"72%\">\n          <stop offset=\"0\" stop-color=\"#1a65cf\"/>\n          <stop offset=\".53\" stop-color=\"#1a65cf\"/>\n          <stop offset=\"1\" stop-color=\"#1a65cf\"/>\n        </radialGradient>\n        <radialGradient id=\"dsv-splash-splash-ambient\">\n          <stop stop-color=\"#76dfff\" stop-opacity=\".38\"/>\n          <stop offset=\"1\" stop-color=\"#76dfff\" stop-opacity=\"0\"/>\n        </radialGradient>\n        <linearGradient id=\"dsv-splash-splash-arc\" x1=\"0\" y1=\"-372\" x2=\"0\" y2=\"372\" gradientUnits=\"userSpaceOnUse\">\n          <stop stop-color=\"#86ddff\" stop-opacity=\"0\"/>\n          <stop offset=\".25\" stop-color=\"#78daff\" stop-opacity=\".42\"/>\n          <stop offset=\".49\" stop-color=\"#8bffff\"/>\n          <stop offset=\".53\" stop-color=\"#b2fffc\"/>\n          <stop offset=\".76\" stop-color=\"#78daff\" stop-opacity=\".5\"/>\n          <stop offset=\"1\" stop-color=\"#86ddff\" stop-opacity=\"0\"/>\n        </linearGradient>\n        <filter id=\"dsv-splash-splash-wide-glow\" x=\"-100%\" y=\"-100%\" width=\"300%\" height=\"300%\" color-interpolation-filters=\"sRGB\">\n          <feGaussianBlur stdDeviation=\"31\"/>\n        </filter>\n        <filter id=\"dsv-splash-splash-blue-glow\" x=\"-70%\" y=\"-70%\" width=\"240%\" height=\"240%\" color-interpolation-filters=\"sRGB\">\n          <feGaussianBlur stdDeviation=\"14\"/>\n        </filter>\n        <filter id=\"dsv-splash-splash-cyan-glow\" x=\"-40%\" y=\"-40%\" width=\"180%\" height=\"180%\" color-interpolation-filters=\"sRGB\">\n          <feGaussianBlur stdDeviation=\"4.5\"/>\n        </filter>\n        <g id=\"dsv-splash-splash-arcs\" fill=\"none\">\n          <path d=\"M -145 -342 A 372 372 0 0 0 -145 342\"/>\n          <path d=\"M 145 -342 A 372 372 0 0 1 145 342\"/>\n        </g>\n      </defs>\n      <rect width=\"1024\" height=\"852\" fill=\"#1a65cf\"/>\n      <ellipse cx=\"83\" cy=\"426\" rx=\"310\" ry=\"365\" fill=\"url(#dsv-splash-splash-ambient)\"/>\n      <ellipse cx=\"941\" cy=\"426\" rx=\"310\" ry=\"365\" fill=\"url(#dsv-splash-splash-ambient)\"/>\n      <!-- Solo gira la luz; el nombre y el texto permanecen inmóviles. -->\n      <g class=\"dsv-orbit\" aria-hidden=\"true\">\n        <g transform=\"translate(512 426)\" stroke-linecap=\"round\">\n          <use href=\"#dsv-splash-splash-arcs\" stroke=\"#76dfff\" stroke-width=\"102\" opacity=\".72\" filter=\"url(#dsv-splash-splash-wide-glow)\"/>\n          <use href=\"#dsv-splash-splash-arcs\" stroke=\"url(#dsv-splash-splash-arc)\" stroke-width=\"38\" opacity=\".85\" filter=\"url(#dsv-splash-splash-blue-glow)\"/>\n          <use href=\"#dsv-splash-splash-arcs\" stroke=\"url(#dsv-splash-splash-arc)\" stroke-width=\"12\" filter=\"url(#dsv-splash-splash-cyan-glow)\"/>\n          <use href=\"#dsv-splash-splash-arcs\" stroke=\"url(#dsv-splash-splash-arc)\" stroke-width=\"1.25\" opacity=\".95\"/>\n        </g>\n      </g>\n      <!-- Letras vectoriales dibujadas con código: no dependen de una fuente ni de una imagen. -->\n      <g class=\"dsv-wordmark\" transform=\"translate(282 363)\">\n        <path d=\"M 8 68 V 4 H 24 C 47 4 53 15 53 36 C 53 58 45 68 24 68 Z\"/>\n        <path d=\"M 102 42 C 102 25 94 17 80 17 C 65 17 59 27 59 43 C 59 59 67 69 81 69 C 95 69 102 59 102 42 Z\"/>\n        <path d=\"M 149 24 C 144 19 139 17 132 17 C 116 17 109 28 109 43 C 109 59 118 69 133 69 C 141 69 146 66 151 61\"/>\n        <path d=\"M 186 19 H 165 M 165 4 V 58 C 165 77 176 85 190 85 C 209 85 224 70 236 58\"/>\n        <path d=\"M 282 41 C 282 25 274 17 260 17 C 246 17 238 27 238 43 C 238 59 246 68 260 68 C 275 68 282 57 282 41 Z\"/>\n        <path d=\"M 260 40 V 44\" stroke-width=\"13\"/>\n        <path d=\"M 301 68 V 39 C 301 24 309 17 324 17\"/>\n        <path d=\"M 379 10 C 374 4 367 1 358 1 C 343 1 335 9 335 20 C 335 31 346 35 359 38 C 373 42 380 46 380 56 C 380 67 371 72 358 72 C 347 72 339 68 333 62\"/>\n        <path d=\"M 388 2 L 414 69 L 444 2\"/>\n      </g>\n      <text x=\"519\" y=\"520\" fill=\"#e0efff\" font-family=\"Segoe UI,Arial,sans-serif\" font-size=\"29\" font-weight=\"600\" letter-spacing=\"15\" text-anchor=\"middle\">CAMPO</text>\n    </svg>","header":"<svg class=\"header-brand\" viewBox=\"0 0 560 160\" role=\"img\" aria-label=\"DoctorSV Campo\"><defs><linearGradient id=\"dsv-top-header-light\"><stop stop-color=\"#8defff\" stop-opacity=\"0\"/><stop offset=\".5\" stop-color=\"#b1ffff\"/><stop offset=\"1\" stop-color=\"#8defff\" stop-opacity=\"0\"/></linearGradient><filter id=\"dsv-top-header-blur\" x=\"-50%\" y=\"-150%\" width=\"200%\" height=\"400%\"><feGaussianBlur stdDeviation=\"5\"/></filter></defs><g class=\"dsv-mini-lights\" fill=\"none\" stroke=\"url(#dsv-top-header-light)\" stroke-dasharray=\"100 860\"><ellipse cx=\"280\" cy=\"80\" rx=\"267\" ry=\"70\" stroke-width=\"6\" opacity=\".8\" filter=\"url(#dsv-top-header-blur)\"/><ellipse cx=\"280\" cy=\"80\" rx=\"267\" ry=\"70\" stroke-width=\"1.5\" opacity=\".9\"/></g><g class=\"dsv-wordmark\" transform=\"translate(54 24)\">\n        <path d=\"M 8 68 V 4 H 24 C 47 4 53 15 53 36 C 53 58 45 68 24 68 Z\"/>\n        <path d=\"M 102 42 C 102 25 94 17 80 17 C 65 17 59 27 59 43 C 59 59 67 69 81 69 C 95 69 102 59 102 42 Z\"/>\n        <path d=\"M 149 24 C 144 19 139 17 132 17 C 116 17 109 28 109 43 C 109 59 118 69 133 69 C 141 69 146 66 151 61\"/>\n        <path d=\"M 186 19 H 165 M 165 4 V 58 C 165 77 176 85 190 85 C 209 85 224 70 236 58\"/>\n        <path d=\"M 282 41 C 282 25 274 17 260 17 C 246 17 238 27 238 43 C 238 59 246 68 260 68 C 275 68 282 57 282 41 Z\"/>\n        <path d=\"M 260 40 V 44\" stroke-width=\"13\"/>\n        <path d=\"M 301 68 V 39 C 301 24 309 17 324 17\"/>\n        <path d=\"M 379 10 C 374 4 367 1 358 1 C 343 1 335 9 335 20 C 335 31 346 35 359 38 C 373 42 380 46 380 56 C 380 67 371 72 358 72 C 347 72 339 68 333 62\"/>\n        <path d=\"M 388 2 L 414 69 L 444 2\"/>\n      </g><text x=\"284\" y=\"137\" fill=\"#e6f2ff\" font-family=\"Segoe UI,Arial,sans-serif\" font-size=\"20\" font-weight=\"600\" letter-spacing=\"12\" text-anchor=\"middle\">CAMPO</text></svg>","sidebar":"<svg class=\"header-brand\" viewBox=\"0 0 560 160\" role=\"img\" aria-label=\"DoctorSV Campo\"><defs><linearGradient id=\"dsv-side-header-light\"><stop stop-color=\"#8defff\" stop-opacity=\"0\"/><stop offset=\".5\" stop-color=\"#b1ffff\"/><stop offset=\"1\" stop-color=\"#8defff\" stop-opacity=\"0\"/></linearGradient><filter id=\"dsv-side-header-blur\" x=\"-50%\" y=\"-150%\" width=\"200%\" height=\"400%\"><feGaussianBlur stdDeviation=\"5\"/></filter></defs><g class=\"dsv-mini-lights\" fill=\"none\" stroke=\"url(#dsv-side-header-light)\" stroke-dasharray=\"100 860\"><ellipse cx=\"280\" cy=\"80\" rx=\"267\" ry=\"70\" stroke-width=\"6\" opacity=\".8\" filter=\"url(#dsv-side-header-blur)\"/><ellipse cx=\"280\" cy=\"80\" rx=\"267\" ry=\"70\" stroke-width=\"1.5\" opacity=\".9\"/></g><g class=\"dsv-wordmark\" transform=\"translate(54 24)\">\n        <path d=\"M 8 68 V 4 H 24 C 47 4 53 15 53 36 C 53 58 45 68 24 68 Z\"/>\n        <path d=\"M 102 42 C 102 25 94 17 80 17 C 65 17 59 27 59 43 C 59 59 67 69 81 69 C 95 69 102 59 102 42 Z\"/>\n        <path d=\"M 149 24 C 144 19 139 17 132 17 C 116 17 109 28 109 43 C 109 59 118 69 133 69 C 141 69 146 66 151 61\"/>\n        <path d=\"M 186 19 H 165 M 165 4 V 58 C 165 77 176 85 190 85 C 209 85 224 70 236 58\"/>\n        <path d=\"M 282 41 C 282 25 274 17 260 17 C 246 17 238 27 238 43 C 238 59 246 68 260 68 C 275 68 282 57 282 41 Z\"/>\n        <path d=\"M 260 40 V 44\" stroke-width=\"13\"/>\n        <path d=\"M 301 68 V 39 C 301 24 309 17 324 17\"/>\n        <path d=\"M 379 10 C 374 4 367 1 358 1 C 343 1 335 9 335 20 C 335 31 346 35 359 38 C 373 42 380 46 380 56 C 380 67 371 72 358 72 C 347 72 339 68 333 62\"/>\n        <path d=\"M 388 2 L 414 69 L 444 2\"/>\n      </g><text x=\"284\" y=\"137\" fill=\"#e6f2ff\" font-family=\"Segoe UI,Arial,sans-serif\" font-size=\"20\" font-weight=\"600\" letter-spacing=\"12\" text-anchor=\"middle\">CAMPO</text></svg>","shield":"<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.7\" aria-hidden=\"true\"><path d=\"m12 3 7 3v6c0 4-3 7-7 9-4-2-7-5-7-9V6z\"/><path d=\"m8.5 12 2.5 2.5 4.5-5\"/></svg>","person":"<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.7\" aria-hidden=\"true\"><circle cx=\"12\" cy=\"7\" r=\"4\"/><path d=\"M4 22v-3a8 8 0 0 1 16 0v3\"/></svg>","restore":"<svg class=\"dsv-scene\" viewBox=\"90 75 844 702\" xmlns=\"http://www.w3.org/2000/svg\" role=\"img\" aria-labelledby=\"dsv-restore-splash-logo-title dsv-restore-splash-logo-desc\">\n      <title id=\"dsv-restore-splash-logo-title\">DoctorSV Campo</title>\n      <desc id=\"dsv-restore-splash-logo-desc\">Logo blanco rodeado por dos luces azules y turquesas que giran en círculo.</desc>\n      <defs>\n        <radialGradient id=\"dsv-restore-splash-background\" cx=\"50%\" cy=\"50%\" r=\"72%\">\n          <stop offset=\"0\" stop-color=\"#1a65cf\"/>\n          <stop offset=\".53\" stop-color=\"#1a65cf\"/>\n          <stop offset=\"1\" stop-color=\"#1a65cf\"/>\n        </radialGradient>\n        <radialGradient id=\"dsv-restore-splash-ambient\">\n          <stop stop-color=\"#76dfff\" stop-opacity=\".38\"/>\n          <stop offset=\"1\" stop-color=\"#76dfff\" stop-opacity=\"0\"/>\n        </radialGradient>\n        <linearGradient id=\"dsv-restore-splash-arc\" x1=\"0\" y1=\"-372\" x2=\"0\" y2=\"372\" gradientUnits=\"userSpaceOnUse\">\n          <stop stop-color=\"#86ddff\" stop-opacity=\"0\"/>\n          <stop offset=\".25\" stop-color=\"#78daff\" stop-opacity=\".42\"/>\n          <stop offset=\".49\" stop-color=\"#8bffff\"/>\n          <stop offset=\".53\" stop-color=\"#b2fffc\"/>\n          <stop offset=\".76\" stop-color=\"#78daff\" stop-opacity=\".5\"/>\n          <stop offset=\"1\" stop-color=\"#86ddff\" stop-opacity=\"0\"/>\n        </linearGradient>\n        <filter id=\"dsv-restore-splash-wide-glow\" x=\"-100%\" y=\"-100%\" width=\"300%\" height=\"300%\" color-interpolation-filters=\"sRGB\">\n          <feGaussianBlur stdDeviation=\"31\"/>\n        </filter>\n        <filter id=\"dsv-restore-splash-blue-glow\" x=\"-70%\" y=\"-70%\" width=\"240%\" height=\"240%\" color-interpolation-filters=\"sRGB\">\n          <feGaussianBlur stdDeviation=\"14\"/>\n        </filter>\n        <filter id=\"dsv-restore-splash-cyan-glow\" x=\"-40%\" y=\"-40%\" width=\"180%\" height=\"180%\" color-interpolation-filters=\"sRGB\">\n          <feGaussianBlur stdDeviation=\"4.5\"/>\n        </filter>\n        <g id=\"dsv-restore-splash-arcs\" fill=\"none\">\n          <path d=\"M -145 -342 A 372 372 0 0 0 -145 342\"/>\n          <path d=\"M 145 -342 A 372 372 0 0 1 145 342\"/>\n        </g>\n      </defs>\n      <rect width=\"1024\" height=\"852\" fill=\"#1a65cf\"/>\n      <ellipse cx=\"83\" cy=\"426\" rx=\"310\" ry=\"365\" fill=\"url(#dsv-restore-splash-ambient)\"/>\n      <ellipse cx=\"941\" cy=\"426\" rx=\"310\" ry=\"365\" fill=\"url(#dsv-restore-splash-ambient)\"/>\n      <!-- Solo gira la luz; el nombre y el texto permanecen inmóviles. -->\n      <g class=\"dsv-orbit\" aria-hidden=\"true\">\n        <g transform=\"translate(512 426)\" stroke-linecap=\"round\">\n          <use href=\"#dsv-restore-splash-arcs\" stroke=\"#76dfff\" stroke-width=\"102\" opacity=\".72\" filter=\"url(#dsv-restore-splash-wide-glow)\"/>\n          <use href=\"#dsv-restore-splash-arcs\" stroke=\"url(#dsv-restore-splash-arc)\" stroke-width=\"38\" opacity=\".85\" filter=\"url(#dsv-restore-splash-blue-glow)\"/>\n          <use href=\"#dsv-restore-splash-arcs\" stroke=\"url(#dsv-restore-splash-arc)\" stroke-width=\"12\" filter=\"url(#dsv-restore-splash-cyan-glow)\"/>\n          <use href=\"#dsv-restore-splash-arcs\" stroke=\"url(#dsv-restore-splash-arc)\" stroke-width=\"1.25\" opacity=\".95\"/>\n        </g>\n      </g>\n      <!-- Letras vectoriales dibujadas con código: no dependen de una fuente ni de una imagen. -->\n      <g class=\"dsv-wordmark\" transform=\"translate(282 363)\">\n        <path d=\"M 8 68 V 4 H 24 C 47 4 53 15 53 36 C 53 58 45 68 24 68 Z\"/>\n        <path d=\"M 102 42 C 102 25 94 17 80 17 C 65 17 59 27 59 43 C 59 59 67 69 81 69 C 95 69 102 59 102 42 Z\"/>\n        <path d=\"M 149 24 C 144 19 139 17 132 17 C 116 17 109 28 109 43 C 109 59 118 69 133 69 C 141 69 146 66 151 61\"/>\n        <path d=\"M 186 19 H 165 M 165 4 V 58 C 165 77 176 85 190 85 C 209 85 224 70 236 58\"/>\n        <path d=\"M 282 41 C 282 25 274 17 260 17 C 246 17 238 27 238 43 C 238 59 246 68 260 68 C 275 68 282 57 282 41 Z\"/>\n        <path d=\"M 260 40 V 44\" stroke-width=\"13\"/>\n        <path d=\"M 301 68 V 39 C 301 24 309 17 324 17\"/>\n        <path d=\"M 379 10 C 374 4 367 1 358 1 C 343 1 335 9 335 20 C 335 31 346 35 359 38 C 373 42 380 46 380 56 C 380 67 371 72 358 72 C 347 72 339 68 333 62\"/>\n        <path d=\"M 388 2 L 414 69 L 444 2\"/>\n      </g>\n      <text x=\"519\" y=\"520\" fill=\"#e0efff\" font-family=\"Segoe UI,Arial,sans-serif\" font-size=\"29\" font-weight=\"600\" letter-spacing=\"15\" text-anchor=\"middle\">CAMPO</text>\n    </svg>"};
 const root=document.documentElement;
 root.classList.add('dsv-brand');
 let meta=document.querySelector('meta[name=viewport]');
 if(meta&&!meta.content.includes('viewport-fit=cover'))meta.content+=',viewport-fit=cover';
 for(const [name,content] of [['theme-color','#1a65cf'],['apple-mobile-web-app-capable','yes'],['apple-mobile-web-app-title','DoctorSV Campo']]){
  let node=document.querySelector('meta[name="'+name+'"]');if(!node){node=document.createElement('meta');node.name=name;document.head.append(node);}node.content=content;
 }
 document.getElementById('dsv-brand-style')?.remove();
 const style=document.createElement('style');style.id='dsv-brand-style';style.textContent=ASSETS.css;document.head.append(style);
 let prepared=false,lastBusy=false,currentRate=1,speedFrame=0,splashTimer=0,focusBefore=null,lastDark=null;
 const signedIn=()=>typeof state!=='undefined'&&!!state?.user;
 const loggedIn=()=>signedIn()&&!document.getElementById('app')?.classList.contains('hidden');
 function logo(kind){return ASSETS[kind];}
 function credit(parent){if(!parent||parent.querySelector('.dsv-caption-credit'))return;const label=document.createElement('small');label.className='dsv-caption-credit';label.textContent='Mesa Monitoreo - Doctor SV';parent.append(label);}
 function speed(target){
  cancelAnimationFrame(speedFrame);const element=document.querySelector('#dsv-login-hero .dsv-orbit'),animation=element?.getAnimations?.()[0];
  if(!animation||matchMedia('(prefers-reduced-motion:reduce)').matches)return;
  const initial=currentRate,started=performance.now();
  function tick(now){const t=Math.min(1,(now-started)/500);currentRate=initial+(target-initial)*t*t*(3-2*t);animation.updatePlaybackRate(currentRate);if(t<1)speedFrame=requestAnimationFrame(tick);}
  speedFrame=requestAnimationFrame(tick);
 }
 function fitViewport(){
  const height=window.visualViewport?.height||innerHeight;
  root.style.setProperty('--dsv-vh',height+'px');
 }
 function hideSplash(){const splash=document.getElementById('dsv-splash');if(splash&&!splash.hidden){splash.classList.add('dsv-splash-finished');clearTimeout(splashTimer);splashTimer=setTimeout(()=>{splash.hidden=true;},300);}}
 function busyLogin(){
  const busy=typeof qaLoginSending!=='undefined'&&qaLoginSending;
  const form=document.getElementById('qa-login-form');if(form){form.setAttribute('aria-busy',String(busy));form.classList.toggle('dsv-login-busy',busy);}
  if(busy!==lastBusy){lastBusy=busy;speed(busy?6:1);}
 }
 function decorateLogin(){
  const restore=document.getElementById('session-restore');if(restore&&!restore.querySelector('.dsv-restore-logo')){const brand=document.createElement('div');brand.className='dsv-restore-logo';brand.innerHTML=logo('restore');restore.prepend(brand);}
  const box=document.querySelector('#login .login-box');if(!box)return;
  box.classList.add('dsv-login-box');
  if(!document.getElementById('dsv-login-hero')){
   const hero=document.createElement('div');hero.id='dsv-login-hero';hero.innerHTML=logo('hero');box.prepend(hero);
   const line=document.createElement('p');line.className='dsv-login-eyebrow';line.textContent='TU EQUIPO. SIEMPRE CONECTADO.';hero.after(line);
   const h=box.querySelector('h2');if(h){h.textContent='Te damos la bienvenida';const intro=document.createElement('p');intro.className='dsv-login-intro';intro.textContent='Ingresa para comenzar tu jornada.';h.after(intro);}
   const secure=document.createElement('p');secure.className='dsv-login-secure';secure.innerHTML=ASSETS.shield+'<span>Acceso seguro a DoctorSV Campo</span>';box.append(secure);
  }
  const form=document.getElementById('qa-login-form');
  const hero=document.getElementById('dsv-login-hero');if(hero&&!hero.querySelector('.dsv-hero-caption')){const caption=document.createElement('div');caption.className='dsv-hero-caption';caption.innerHTML='<p>Tu equipo. Siempre conectado.</p>';credit(caption);hero.append(caption);}
  const eyebrow=box.querySelector('.dsv-login-eyebrow');if(eyebrow&&!box.querySelector('.dsv-login-credit')){const label=document.createElement('small');label.className='dsv-login-credit';label.textContent='Mesa Monitoreo - Doctor SV';eyebrow.after(label);}
  if(!box.querySelector('.dsv-login-fields')){const fields=document.createElement('div');fields.className='dsv-login-fields';for(const child of [...box.childNodes])if(child!==document.getElementById('dsv-login-hero'))fields.append(child);box.append(fields);}
  if(form&&!form.dataset.dsvObserved){form.dataset.dsvObserved='true';form.querySelector('[name=username]')?.setAttribute('placeholder','Ingresa tu ID o usuario');new MutationObserver(busyLogin).observe(form,{childList:true,subtree:true,attributes:true,attributeFilter:['disabled']});busyLogin();}
 }
 function accountName(){
  const host=document.getElementById('dsv-account-name');if(!host)return;
  const user=signedIn()?state.user:null;
  const label=user?.name||'';if(host.textContent!==label)host.textContent=label;
  const role=document.getElementById('dsv-account-role'),value=user?[user.code||user.employeeId,user.accessRole||user.role].filter(Boolean).join(' · '):'';if(role&&role.textContent!==value)role.textContent=value;
 }
 function decorateShell(){
  const sidebar=document.getElementById('sidebar');
  for(const node of sidebar?.querySelectorAll('.logo,.brand,.doctor-rail-brand')||[]){if(node.closest('#dsv-sidebar-brand')||node.dataset.dsvLegacyHidden)continue;node.dataset.dsvLegacyHidden='true';node.hidden=true;node.style.setProperty('display','none','important');}
  if(sidebar&&!document.getElementById('dsv-side-account')){
   const account=document.createElement('div');account.id='dsv-side-account';account.innerHTML='<span class="dsv-account-avatar" aria-hidden="true">'+ASSETS.person+'</span><div><strong id="dsv-account-name"></strong><small id="dsv-account-role"></small></div>';
   sidebar.prepend(account);
   if(window.DoctorAndroid || window.DoctorAPK){
    const brand=document.createElement('div');brand.id='dsv-sidebar-brand';brand.innerHTML=logo('sidebar');
    sidebar.prepend(brand);
   }
  }
  const nav=document.getElementById('nav');if(nav){let sign=document.getElementById('dsv-side-signoff');if(!sign){sign=document.createElement('footer');sign.id='dsv-side-signoff';sign.innerHTML='<p>Tu equipo. Siempre conectado.</p><p>Mesa Monitoreo - Doctor SV</p><small id="dsv-footer-version"></small>';nav.append(sign);}if(sign!==nav.lastElementChild)nav.append(sign);const v=document.getElementById('dsv-footer-version'),text='Versión '+(typeof qaInstalledVersionName==='function'?qaInstalledVersionName():globalThis.APP_VERSION?.name||'');if(v.textContent!==text)v.textContent=text;}
  const top=document.querySelector('#app .topbar');
  if(top&&!document.getElementById('dsv-header-brand')){const host=document.createElement('div');host.id='dsv-header-brand';host.innerHTML=logo('header');top.prepend(host);}
  accountName();
  if(typeof installManagementBell==='function'&&loggedIn())installManagementBell();
  const row=top?.querySelector(':scope>.row');if(row){row.classList.add('dsv-top-actions');for(const child of row.children)if(child.querySelector?.('#username'))child.classList.add('dsv-user-details');}
  top?.querySelector('.desktop-title')?.parentElement?.classList.add('dsv-top-context');
 }
 function sync(){
  decorateLogin();decorateShell();busyLogin();syncTheme();
  const active=loggedIn();root.classList.toggle('dsv-authenticated',active);
  if(active||document.getElementById('qa-login-form')&&!root.classList.contains('qa-preparing'))hideSplash();
  if(active&&typeof paintFieldNavigation==='function')paintFieldNavigation();
  if(!active){document.body.classList.remove('doctor-has-field-tabs');document.getElementById('doctor-field-tabs')?.remove();}
 }
 function prepare(){
  if(prepared||!document.body)return;prepared=true;
  document.getElementById('dsv-splash')?.remove();
  const splash=document.createElement('div');splash.id='dsv-splash';splash.setAttribute('aria-hidden','true');splash.innerHTML='<div class="dsv-splash-name">DOCTOR SV · CAMPO</div><div class="dsv-splash-logo">'+logo('splash')+'<p>Tu equipo. Siempre conectado.</p></div><p class="dsv-splash-status">Preparando tu espacio<span aria-hidden="true"> ···</span></p>';document.body.append(splash);
  credit(splash.querySelector('.dsv-splash-logo'));
  // El arranque refleja la preparación real; no impone una espera al login ni al servidor.
  sync();
  const login=document.getElementById('login');if(login)new MutationObserver(sync).observe(login,{attributes:true,attributeFilter:['class']});
  const app=document.getElementById('app');if(app)new MutationObserver(sync).observe(app,{attributes:true,attributeFilter:['class']});
  let wasPreparing=root.classList.contains('qa-preparing');new MutationObserver(()=>{const preparing=root.classList.contains('qa-preparing');if(preparing!==wasPreparing){wasPreparing=preparing;sync();}}).observe(root,{attributes:true,attributeFilter:['class']});
  const nav=document.getElementById('nav');if(nav)new MutationObserver(()=>{decorateShell();}).observe(nav,{childList:true,subtree:true});
  new MutationObserver(syncTheme).observe(document.body,{attributes:true,attributeFilter:['class']});
  setTimeout(()=>{if(!loggedIn())hideSplash();},6500);
  fitViewport();
 }
 function fieldTabsAllowed(){
  if(!signedIn()||typeof token==='undefined'||!token||state.user.mustChangePassword)return false;
  return ['visitador','supervisor'].includes(state.user.accessRole||state.user.role)&&(!!window.DoctorAndroid?.postMessage||matchMedia('(max-width:900px),(pointer:coarse)').matches);
 }
 function syncTheme(){
  const dark=root.classList.contains('theme-dark')||document.body?.classList.contains('hub-dark');
  if(root.classList.contains('dsv-dark')!==!!dark)root.classList.toggle('dsv-dark',!!dark);
  if(lastDark!==!!dark){lastDark=!!dark;const theme=document.querySelector('meta[name="theme-color"]');if(theme)theme.content=dark?'#000000':'#1a65cf';try{window.DoctorAndroid?.setTheme?.(!!dark);}catch(_){}}
 }
 window.DoctorSVBrand={version:22,sync,fieldTabsAllowed,hideSplash,syncTheme};
 new MutationObserver(syncTheme).observe(root,{attributes:true,attributeFilter:['class']});
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',prepare,{once:true});else prepare();
 window.addEventListener('resize',()=>{fitViewport();if(typeof paintFieldNavigation==='function'&&signedIn())paintFieldNavigation();},{passive:true});
 window.visualViewport?.addEventListener('resize',fitViewport,{passive:true});
 document.addEventListener('visibilitychange',()=>{
  for(const el of document.querySelectorAll('.dsv-orbit,.dsv-mini-lights ellipse'))for(const a of el.getAnimations?.()||[])document.hidden?a.pause():a.play();
 });
 document.addEventListener('click',event=>{
  if(event.target.closest('#menu-toggle'))focusBefore=event.target.closest('button');
  if(event.target.closest('#menu-shade'))focusBefore?.focus();
 },true);
})();

// Se ejecuta después de la interfaz existente: conserva handlers y permisos por rol.
if(window.DoctorSVBrand){
 const dsvRenderBefore=render;render=function(...args){const result=dsvRenderBefore(...args);window.DoctorSVBrand.sync();return result;};
 const dsvNavBefore=renderNav;renderNav=function(...args){const result=dsvNavBefore(...args);window.DoctorSVBrand.sync();return result;};
 const dsvLoginBefore=qaInstallLogin;qaInstallLogin=function(...args){const result=dsvLoginBefore(...args);window.DoctorSVBrand.sync();return result;};
 const dsvLogoutBefore=logoutUI;logoutUI=function(...args){const result=dsvLogoutBefore(...args);window.DoctorSVBrand.sync();return result;};
 fieldTabsAllowed=window.DoctorSVBrand.fieldTabsAllowed;
 window.DoctorSVBrand.sync();
 if(state?.user)paintFieldNavigation();
}


// El módulo legado de operaciones es un conteo de pacientes para campo.
// Se aplica después de los menús heredados de Apps Script, también en web móvil.
function fieldPatientCountRestricted(){
 const role=state?.user?.accessRole||state?.user?.role;
 return role==='visitador'||role==='supervisor';
}
function removeFieldPatientCountNavigation(){
 if(!fieldPatientCountRestricted())return;
 const nav=document.getElementById('nav');if(!nav)return;
 for(const link of nav.querySelectorAll('[data-view="operaciones"]'))link.remove();
 for(const group of nav.querySelectorAll('details.ordered-module')){
  if(!group.querySelector('[data-view]'))group.remove();
 }
}
const fieldPatientCountNavBefore=renderNav;
renderNav=function(...args){const result=fieldPatientCountNavBefore(...args);removeFieldPatientCountNavigation();return result;};
const fieldPatientCountRenderBefore=render;
render=function(...args){
 if(fieldPatientCountRestricted()&&view==='operaciones')view='home';
 const result=fieldPatientCountRenderBefore(...args);removeFieldPatientCountNavigation();return result;
};
document.addEventListener('click',event=>{
 if(!fieldPatientCountRestricted()||!event.target.closest('[data-view="operaciones"]'))return;
 event.preventDefault();event.stopImmediatePropagation();view='home';render();
},true);
removeFieldPatientCountNavigation();


{const style=document.createElement('style');style.id='route-flow25-style';style.textContent="#route-flow25 .route-flow25-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px}\n#route-flow25 label{display:block;min-width:0}\n#route-flow25 .route-sites-scroll{max-height:340px;overflow-y:auto;overflow-x:hidden;overscroll-behavior:contain;touch-action:pan-y;-webkit-overflow-scrolling:touch;border:1px solid var(--line,#dce5ef);border-radius:14px;padding:8px}\n#route-flow25 .site-check{min-width:0;overflow-wrap:anywhere}\n#route-flow25 .route-basket20>div{display:flex;align-items:center;justify-content:space-between;gap:12px}\n#route-flow25 .route-basket20 span{min-width:0;overflow-wrap:anywhere}\n#route-flow25 .route-basket20 small{display:block}\n#route-flow25 .route-basket20 button{flex:none}\n@media(max-width:760px){#route-flow25 .route-flow25-grid{grid-template-columns:minmax(0,1fr)}#route-flow25 .route-sites-scroll{max-height:300px}}\n\r\n";document.head.append(style);}

{const style=document.createElement("style");style.id="route-order26-style";style.textContent="#route-flow25 .route-flow25-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px}\n#route-flow25 label{display:block;min-width:0}\n#route-flow25 .route-sites-scroll{max-height:340px;overflow-y:auto;overflow-x:hidden;overscroll-behavior:contain;touch-action:pan-y;-webkit-overflow-scrolling:touch;border:1px solid var(--line,#dce5ef);border-radius:14px;padding:8px}\n#route-flow25 .site-check{min-width:0;overflow-wrap:anywhere}\n#route-flow25 .route-basket20>div{display:flex;align-items:center;justify-content:space-between;gap:12px}\n#route-flow25 .route-basket20 span{min-width:0;overflow-wrap:anywhere}\n#route-flow25 .route-basket20 small{display:block}\n#route-flow25 .route-basket20 button{flex:none}\n@media(max-width:760px){#route-flow25 .route-flow25-grid{grid-template-columns:minmax(0,1fr)}#route-flow25 .route-sites-scroll{max-height:300px}}\n\nhtml body #app #content #route-selection20{display:block!important;visibility:visible!important;height:auto!important;max-height:none!important;overflow:visible!important;margin:18px 0;padding:18px;border:2px solid #73a7d7;border-radius:14px;background:var(--card,#fff)}\n#route-selection20 h3{display:flex;align-items:center;gap:10px;color:var(--text,#17334d);font-size:17px} .route-selected-total26{display:inline-flex;align-items:center;justify-content:center;min-width:30px;height:30px;border-radius:9px;background:#175fce;color:white;padding:0 6px} .route-selection-summary26{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap}.route-selection-summary26 p{margin:0}.route-basket20>div{padding:12px 0}\n";document.head.append(style);}


// El encabezado claro se aplica exclusivamente al navegador web.


if(!window.DoctorAndroid&&!window.DoctorAPK){
 document.documentElement.classList.add('dsv-web-sidebar28');
 const style=document.createElement('style');style.id='web-sidebar28-style';
 style.textContent=`
html.doctor-pearl.dsv-brand.dsv-web-sidebar28 body #app #sidebar #nav :is(button,a),html.doctor-pearl.dsv-brand.dsv-web-sidebar28 body #app #sidebar .doctor-side-footer button{font-size:14px!important;font-weight:550!important;line-height:1.45!important;color:#fff!important;opacity:1!important;min-height:46px!important;padding:11px 13px!important;text-shadow:none!important;white-space:normal!important;overflow-wrap:anywhere!important}
html.doctor-pearl.dsv-brand.dsv-web-sidebar28 body #app #sidebar #nav :is(button,a)>span{color:inherit!important;opacity:1!important}
html.doctor-pearl.dsv-brand.dsv-web-sidebar28 body #app #sidebar #nav :is(button,a)>svg{color:#fff!important;opacity:1!important}
html.doctor-pearl.dsv-brand.dsv-web-sidebar28 body #app #sidebar #nav .ordered-module>summary{font-size:10px!important;font-weight:700!important;line-height:1.5!important;color:#edf5ff!important;opacity:1!important;letter-spacing:.8px!important;padding:17px 12px 7px!important}
html.doctor-pearl.dsv-brand.dsv-web-sidebar28 body #app #sidebar #nav :is(button,a):is(.active,[aria-current=page]),html.doctor-pearl.dsv-brand.dsv-web-sidebar28 body #app #sidebar #doctor-rail-nav :is(button,a):is(.active,[aria-current=page]){color:#fff!important;background:rgba(255,255,255,.18)!important;background-image:none!important;font-weight:750!important;box-shadow:inset 4px 0 0 #fff!important;border-color:transparent!important;padding-left:17px!important}
html.doctor-pearl.dsv-brand.dsv-web-sidebar28 body #app #sidebar #nav :is(button,a):hover{color:#fff!important;background:rgba(255,255,255,.10)!important}
html.doctor-pearl.dsv-brand.dsv-web-sidebar28.dsv-dark body #app #sidebar #nav :is(button,a){color:#fff!important;opacity:1!important}
html.doctor-pearl.dsv-brand.dsv-web-sidebar28.dsv-dark body #app #sidebar #nav :is(button,a):is(.active,[aria-current=page]){background:#202020!important;color:#fff!important;box-shadow:inset 4px 0 0 #fff!important}
html.doctor-pearl.dsv-brand.dsv-web-sidebar28 body #app #sidebar #nav :is(button,a):focus-visible{outline:2px solid #fff!important;outline-offset:-3px!important}
html.doctor-pearl.dsv-brand.dsv-web-sidebar28 body #app #sidebar :is(#dsv-account-role,#dsv-side-signoff){color:#edf5ff!important;opacity:1!important}
html.doctor-pearl.dsv-brand.dsv-web-sidebar28 :is(body,body.nav-open) #app #sidebar{max-height:100dvh!important;overflow-y:auto!important;overflow-x:hidden!important;overscroll-behavior:contain!important;touch-action:pan-y;-webkit-overflow-scrolling:touch}
@media(max-width:900px){
 html.doctor-pearl.dsv-brand.dsv-web-sidebar28 body #app #sidebar,html.doctor-pearl.dsv-brand.dsv-web-sidebar28 body.nav-open #app #sidebar{width:min(288px,calc(100vw - 48px))!important;max-width:calc(100vw - 48px)!important}
 html.doctor-pearl.dsv-brand.dsv-web-sidebar28 body.nav-open #app>#menu-toggle{left:calc(min(288px,calc(100vw - 48px)) - 50px)!important;color:#fff!important}
}
html.doctor-pearl.dsv-brand.dsv-web-sidebar28 :is(body,body.nav-open) #app .main{margin-left:0!important;width:100%!important;min-width:0!important;padding-top:76px!important}
html.doctor-pearl.dsv-brand.dsv-web-sidebar28 :is(body,body.nav-open) #app .main .topbar{position:fixed!important;inset:0 0 auto 0!important;left:0!important;right:0!important;width:100%!important;height:76px!important;min-height:76px!important;display:flex!important;align-items:center!important;justify-content:flex-start!important;box-sizing:border-box!important;gap:16px!important;padding:7px 18px 7px 82px!important;background:#0b3f94!important;background-image:none!important;color:#fff!important;border:0!important;box-shadow:0 4px 18px #082d6b22!important;z-index:120!important}
html.doctor-pearl.dsv-brand.dsv-web-sidebar28 :is(body,body.nav-open) #app .main .topbar #dsv-header-brand{position:static!important;inset:auto!important;transform:none!important;display:flex!important;align-items:center!important;flex:0 1 180px!important;width:180px!important;height:60px!important;margin:0!important;line-height:0!important;opacity:1!important}
html.doctor-pearl.dsv-brand.dsv-web-sidebar28 :is(body,body.nav-open) #app .main .topbar #dsv-header-brand svg{display:block!important;width:min(100%,174px)!important;height:58px!important;max-width:100%!important;opacity:1!important;filter:drop-shadow(0 1px 2px #001a49)!important}
html.doctor-pearl.dsv-brand.dsv-web-sidebar28 body #app .main .topbar :is(.desktop-title,.muted,#connection,#userrole,#username,.user-name){color:#e5f0ff!important}
html.doctor-pearl.dsv-brand.dsv-web-sidebar28 #app .main .topbar .dsv-top-context{flex:1 1 auto!important;min-width:0!important}
html.doctor-pearl.dsv-brand.dsv-web-sidebar28 #app .main .topbar .dsv-top-actions{display:flex!important;align-items:center!important;margin-left:auto!important;gap:10px!important;flex-wrap:nowrap!important}
html.doctor-pearl.dsv-brand.dsv-web-sidebar28 #app .main .topbar #avatar{background:#ffffff20!important;color:#fff!important;border:1px solid #ffffff3d!important}
html.doctor-pearl.dsv-brand.dsv-web-sidebar28 body #app>#menu-toggle,html.doctor-pearl.dsv-brand.dsv-web-sidebar28 body.nav-open #app>#menu-toggle{position:fixed!important;top:13px!important;left:14px!important;right:auto!important;z-index:130!important;display:grid!important;place-items:center!important;width:48px!important;min-width:48px!important;height:48px!important;min-height:48px!important;padding:0!important;border:1px solid #ffffff40!important;border-radius:13px!important;background:#fff!important;color:#0b3f94!important;box-shadow:0 3px 12px #001a4933!important}
html.doctor-pearl.dsv-brand.dsv-web-sidebar28 body #app>#menu-toggle .doctor-menu-label{display:none!important}
html.doctor-pearl.dsv-brand.dsv-web-sidebar28 :is(body,body.nav-open) #app #sidebar{position:fixed!important;display:flex!important;flex-direction:column!important;top:76px!important;bottom:0!important;left:0!important;width:min(320px,calc(100vw - 48px))!important;max-width:calc(100vw - 48px)!important;height:calc(100dvh - 76px)!important;max-height:calc(100dvh - 76px)!important;transform:translateX(-105%)!important;visibility:hidden!important;overflow:hidden!important;border:0!important;padding:10px 12px 12px!important;box-sizing:border-box!important;border-radius:0 0 16px 0!important;background:#f7faff!important;background-image:none!important;box-shadow:10px 0 28px #102f581e!important;z-index:110!important}
html.doctor-pearl.dsv-brand.dsv-web-sidebar28 body.nav-open #app #sidebar{transform:translateX(0)!important;visibility:visible!important}
html.doctor-pearl.dsv-brand.dsv-web-sidebar28 body #app #sidebar :is(#dsv-sidebar-brand,.logo,.brand,.doctor-rail-brand){display:none!important}
html.doctor-pearl.dsv-brand.dsv-web-sidebar28 body #app #sidebar #nav{display:flex!important;flex:1 1 auto!important;min-height:0!important;overflow-x:hidden!important;overflow-y:auto!important;overscroll-behavior:contain!important;padding:8px 10px 20px!important;background:transparent!important}
html.doctor-pearl.dsv-brand.dsv-web-sidebar28 body #app #menu-shade{position:fixed!important;inset:76px 0 0!important;z-index:100!important}
html.doctor-pearl.dsv-brand.dsv-web-sidebar28:is(.theme-dark,.dsv-dark,:has(body.hub-dark)) :is(body,body.nav-open) #app :is(.main .topbar,#sidebar){background:#000!important;background-image:none!important;color:#fff!important}
html.doctor-pearl.dsv-brand.dsv-web-sidebar28:is(.theme-dark,.dsv-dark,:has(body.hub-dark)) body #app :is(#sidebar #nav,#menu-toggle){background:#000!important;color:#fff!important}
html.doctor-pearl.dsv-brand.dsv-web-sidebar28:is(.theme-dark,.dsv-dark,:has(body.hub-dark)) :is(body,body.nav-open) #app>#menu-toggle{color:#fff!important;background:#000!important;border-color:#575757!important}
html.doctor-pearl.dsv-brand.dsv-web-sidebar28:is(.theme-dark,.dsv-dark,:has(body.hub-dark)) body #app #sidebar :is(#dsv-side-account,.doctor-side-account){background:#000!important;color:#fff!important;border-color:#424242!important}
html.doctor-pearl.dsv-brand.dsv-web-sidebar28:is(.theme-dark,.dsv-dark,:has(body.hub-dark)) body #app #sidebar :is(#dsv-account-name,#dsv-account-role){color:#efefef!important}
@media(max-width:700px){
 html.doctor-pearl.dsv-brand.dsv-web-sidebar28 :is(body,body.nav-open) #app .main{padding-top:70px!important}
 html.doctor-pearl.dsv-brand.dsv-web-sidebar28 :is(body,body.nav-open) #app .main .topbar{height:70px!important;min-height:70px!important;padding:6px 10px 6px 70px!important;gap:8px!important}
 html.doctor-pearl.dsv-brand.dsv-web-sidebar28 :is(body,body.nav-open) #app .main .topbar #dsv-header-brand{flex:0 1 150px!important;width:150px!important;height:54px!important}
 html.doctor-pearl.dsv-brand.dsv-web-sidebar28 :is(body,body.nav-open) #app .main .topbar #dsv-header-brand svg{width:min(100%,150px)!important;height:52px!important}
 html.doctor-pearl.dsv-brand.dsv-web-sidebar28 body #app>#menu-toggle,html.doctor-pearl.dsv-brand.dsv-web-sidebar28 body.nav-open #app>#menu-toggle{top:11px!important;left:10px!important;width:46px!important;min-width:46px!important;height:46px!important;min-height:46px!important}
 html.doctor-pearl.dsv-brand.dsv-web-sidebar28 :is(body,body.nav-open) #app #sidebar{top:70px!important;height:calc(100dvh - 70px)!important;max-height:calc(100dvh - 70px)!important;width:min(310px,calc(100vw - 40px))!important;max-width:calc(100vw - 40px)!important}
 html.doctor-pearl.dsv-brand.dsv-web-sidebar28 body #app #menu-shade{inset:70px 0 0!important}
 html.doctor-pearl.dsv-brand.dsv-web-sidebar28 #app .main .topbar .dsv-top-context,html.doctor-pearl.dsv-brand.dsv-web-sidebar28 #app .main .topbar .dsv-user-details,html.doctor-pearl.dsv-brand.dsv-web-sidebar28 #app .main .topbar #avatar{display:none!important}
 html.doctor-pearl.dsv-brand.dsv-web-sidebar28 #app .main .topbar .dsv-top-actions{margin-left:auto!important;gap:4px!important}
}

html.dsv-web-sidebar28 body {
 --web-bar:#0b3f94; --web-side:#f4f7fc; --web-panel:#fff; --web-text:#183252;
 --web-muted:#506583; --web-line:#dce4ef; --web-exit:#a3233c; --web-exit-bg:#fff0f2;
 --web-slide:260ms cubic-bezier(.22,.72,.25,1); --web-offset:0px; --web-toggle:178px; --web-logo:18px;
}
html.dsv-web-sidebar28:is(.theme-dark,.dsv-dark) body,html.dsv-web-sidebar28 body.hub-dark {
 --web-bar:#000; --web-side:#06080c; --web-panel:#10141b; --web-text:#edf2fa;
 --web-muted:#acbad0; --web-line:#29323f; --web-exit:#ffa7b7; --web-exit-bg:#28151c;
}
@media(min-width:901px){
 html.dsv-web-sidebar28 body.nav-open {--web-offset:300px;--web-toggle:320px;--web-logo:79px}
}
@media(prefers-reduced-motion:reduce){html.dsv-web-sidebar28 body{--web-slide:0s}}
html.dsv-web-sidebar28 #app#app .main {
 margin-left:var(--web-offset)!important;width:calc(100% - var(--web-offset))!important;
 transition:margin-left var(--web-slide),width var(--web-slide)!important;
}
html.dsv-web-sidebar28 #app#app .main .topbar {
 background:var(--web-bar)!important;left:0!important;width:100%!important;
 padding-left:calc(var(--web-offset) + 76px)!important;border:0!important;box-shadow:none!important;
 transition:padding-left var(--web-slide)!important;
}
html.dsv-web-sidebar28 #app#app .main .topbar #dsv-header-brand {
 display:flex!important;position:absolute!important;left:var(--web-logo)!important;top:50%!important;
 transform:translateY(-50%)!important;width:142px!important;height:100%!important;
 visibility:visible!important;transition:left var(--web-slide)!important;
}
html.dsv-web-sidebar28 #app#app .main .topbar #dsv-header-brand svg{width:100%!important;height:94%!important;max-height:70px!important}
html.dsv-web-sidebar28 #app#app .topbar :is(.mobile-logo,.dsv-top-context){display:none!important}
html.dsv-web-sidebar28 #app#app #menu-toggle{
 left:var(--web-toggle)!important;top:15px!important;width:46px!important;height:46px!important;
 color:white!important;background:#ffffff12!important;border:1px solid #ffffff52!important;box-shadow:none!important;
 transition:left var(--web-slide),background .18s!important;
}
html.dsv-web-sidebar28 #app#app #menu-toggle:hover{background:#ffffff29!important}
html.dsv-web-sidebar28 #app#app #menu-toggle svg{color:white!important;stroke:currentColor!important}
html.dsv-web-sidebar28 #app#app #sidebar {
 width:min(300px,calc(100vw - 32px))!important;background:var(--web-side)!important;
 border-radius:0!important;box-shadow:none!important;padding:0!important;border-right:1px solid var(--web-line)!important;
 transition:transform var(--web-slide),visibility var(--web-slide)!important;
}
html.dsv-web-sidebar28 #app#app #sidebar #dsv-side-account{
 display:flex!important;flex:none!important;margin:0!important;padding:12px 18px!important;border-radius:0!important;
 background:var(--web-panel)!important;border:0!important;border-bottom:1px solid var(--web-line)!important;box-shadow:none!important;
}
html.dsv-web-sidebar28 #app#app #sidebar #dsv-side-account #dsv-account-name{color:var(--web-text)!important}
html.dsv-web-sidebar28 #app#app #sidebar #dsv-side-account #dsv-account-role{color:var(--web-muted)!important}
html.dsv-web-sidebar28 #app#app #sidebar #nav{background:var(--web-side)!important;padding:10px 12px 0!important;gap:10px!important;scroll-padding-bottom:125px}
html.dsv-web-sidebar28 #app#app #sidebar #nav .ordered-module{
 flex:none!important;margin:0!important;background:var(--web-panel)!important;
}
html.dsv-web-sidebar28 #app#app #sidebar #nav .ordered-module>summary{background:var(--dsv-tint)!important;min-height:62px!important;gap:9px!important;padding:9px 10px!important}
html.dsv-web-sidebar28 #app#app #sidebar #nav .dsv-module-heading strong{font-size:15px!important;color:var(--dsv-ink)!important}
html.dsv-web-sidebar28 #app#app #sidebar #nav .dsv-module-heading small{font-size:11px!important;color:var(--web-muted)!important}
html.dsv-web-sidebar28 #app#app #sidebar #nav .dsv-module-chevron{color:var(--dsv-accent)!important;flex-basis:20px!important}
html.dsv-web-sidebar28 #app#app #sidebar #nav .dsv-module-icon{width:38px!important;height:38px!important;flex-basis:38px!important}
html.dsv-web-sidebar28 #app#app #sidebar #nav .ordered-module>button{color:var(--web-text)!important;background:transparent!important;min-height:43px!important;font-size:14px!important}
html.dsv-web-sidebar28 #app#app #sidebar #nav .ordered-module>button:is(.active,:hover,[aria-current=page]){background:var(--dsv-icon-bg)!important;color:var(--dsv-ink)!important}
html.dsv-web-sidebar28 #app#app #sidebar #nav button :is(svg,span){color:inherit!important;opacity:1!important;filter:none!important;text-shadow:none!important}
html.dsv-web-sidebar28 #app#app #sidebar #nav .ordered-footer{
 position:sticky!important;bottom:0!important;z-index:4!important;display:grid!important;flex:none!important;
 margin:auto 0 0!important;padding:10px 0!important;gap:7px!important;background:var(--web-side)!important;border-top:1px solid var(--web-line)!important;
}
html.dsv-web-sidebar28 #app#app #sidebar #nav .ordered-footer button{
 color:var(--web-text)!important;background:var(--web-panel)!important;border:1px solid var(--web-line)!important;
 margin:0!important;width:100%!important;min-height:43px!important;display:flex!important;gap:12px!important;align-items:center!important;border-radius:10px!important;
}
html.dsv-web-sidebar28 #app#app #sidebar #nav .ordered-footer button[data-cmd=logout]{background:var(--web-exit-bg)!important;color:var(--web-exit)!important}
@media(max-height:480px){html.dsv-web-sidebar28 #app#app #sidebar #nav .ordered-footer{position:static!important}}
@media(max-width:700px){html.dsv-web-sidebar28 #app#app #menu-toggle{top:12px!important}}
@media(prefers-reduced-motion:no-preference){
 html.dsv-web-sidebar28 #app #menu-toggle svg{
  transition:transform 260ms cubic-bezier(.22,.72,.25,1);
 }
 html.dsv-web-sidebar28 body.nav-open #app #menu-toggle svg{transform:rotate(180deg)}
 html.dsv-web-sidebar28 #app #sidebar #nav :is(summary,button){
  transition:background-color .18s,color .18s,box-shadow .18s!important;
 }
 html.dsv-web-sidebar28 #app #sidebar #nav button>svg{
  transition:transform .2s ease-out;
 }
 @media(hover:hover){
  html.dsv-web-sidebar28 #app #sidebar #nav button:hover>svg{transform:translateX(3px)}
 }
 @supports selector(details::details-content) and (interpolate-size:allow-keywords){
  html.dsv-web-sidebar28 #sidebar #nav details.ordered-module::details-content{
   interpolate-size:allow-keywords;
   block-size:0;
   overflow:clip;
   opacity:0;
   transition:block-size var(--web-slide),opacity .18s ease,content-visibility .26s allow-discrete;
  }
  html.dsv-web-sidebar28 #sidebar #nav details.ordered-module[open]::details-content{
   block-size:auto;
   opacity:1;
  }
 }
}

html.dsv-web-sidebar28 body{--compact-width:76px}
html.dsv-web-sidebar28 body:not(.nav-open){
 --web-offset:var(--compact-width);--web-toggle:15px;--web-logo:105px;
}
html.dsv-web-sidebar28 #app #compact-menu{
 position:fixed;inset:76px auto 0 0;width:var(--compact-width);z-index:105;
 display:flex;flex-direction:column;align-items:center;gap:7px;padding:12px 0;
 box-sizing:border-box;background:var(--web-panel);border-right:1px solid var(--web-line);
 transition:opacity .16s .16s,visibility .16s .16s;
}
html.dsv-web-sidebar28 body.nav-open #app #compact-menu{
 opacity:0;visibility:hidden;pointer-events:none;transition:opacity .12s,visibility .12s;
}
#compact-links{display:flex;flex-direction:column;gap:5px;min-height:0;overflow:auto;scrollbar-width:none;margin-bottom:auto}
html.dsv-web-sidebar28 #app #compact-menu button{
 display:grid!important;place-items:center;width:46px!important;height:46px!important;min-height:46px!important;
 padding:0!important;margin:0!important;flex:none;border:0!important;border-radius:13px!important;
 color:var(--web-muted)!important;background:transparent!important;box-shadow:none!important;
 transition:background-color .18s,color .18s;
}
html.dsv-web-sidebar28 #app #compact-menu button:is(:hover,:focus-visible,[aria-current]){
 background:color-mix(in srgb,#5785e5 16%,var(--web-panel))!important;
 color:color-mix(in srgb,#4982ed 55%,var(--web-text))!important;
}
html.dsv-web-sidebar28 #app #compact-menu button[aria-current]{box-shadow:inset 3px 0 #4374d4!important}
html.dsv-web-sidebar28 #app #compact-menu button.exit{background:var(--web-exit-bg)!important;color:var(--web-exit)!important}
html.dsv-web-sidebar28 #app #compact-menu svg{width:22px!important;height:22px!important;fill:none!important;stroke:currentColor!important;color:inherit!important;pointer-events:none}
#compact-links hr{width:30px;border:none;border-top:1px solid var(--web-line);margin:5px auto;flex:none}
#compact-tip{position:fixed;left:calc(var(--compact-width) - 5px);transform:translateY(-50%);z-index:150;
 background:#162e50;color:white;border-radius:8px;padding:9px 13px;font:600 14px "Segoe UI",sans-serif;
 max-width:calc(100vw - 100px);pointer-events:none;box-shadow:0 5px 15px #0c1e3830}
@media(max-width:900px){
 html.dsv-web-sidebar28 body.nav-open{--web-toggle:15px;--web-logo:105px}
}
@media(max-width:700px){
 html.dsv-web-sidebar28 body{--compact-width:58px}
 html.dsv-web-sidebar28 #app #compact-menu{top:70px}
 html.dsv-web-sidebar28 body:is(.nav-open,:not(.nav-open)){--web-toggle:7px;--web-logo:83px}
 html.dsv-web-sidebar28 #app#app .main .topbar #dsv-header-brand{width:124px!important}
}
@media(min-width:901px) and (prefers-reduced-motion:no-preference){
 @keyframes compact-logo-enter{
  from{opacity:0;translate:-12px 0}
  to{opacity:1;translate:0 0}
 }
 html.dsv-web-sidebar28 body:not(.nav-open) #app #dsv-header-brand svg{
  animation:compact-logo-enter .22s .2s backwards;
 }
}
@media(prefers-reduced-motion:reduce){html.dsv-web-sidebar28 #app #compact-menu{transition:none!important}}

html.dsv-web-sidebar28 .dsv-loading-logo{
 position:fixed;inset:0;z-index:1500;width:auto;height:auto;max-width:none;max-height:none;
 margin:0;padding:0;border:0;display:grid;place-items:center;align-content:center;gap:15px;
 color:var(--web-text);background:radial-gradient(ellipse at center,#fafcffed,#e5edf185 75%);
 backdrop-filter:blur(8px);pointer-events:none;text-align:center;
}
html.dsv-web-sidebar28:is(.theme-dark,.dsv-dark) .dsv-loading-logo,
html.dsv-web-sidebar28 body.hub-dark .dsv-loading-logo{background:radial-gradient(ellipse at center,#0b121dec,#070a10a0 76%)}
html.dsv-web-sidebar28 .dsv-loading-logo[hidden]{display:none!important}
html.dsv-web-sidebar28 .dsv-loading-logo svg{display:block;width:min(250px,66vw);height:auto;filter:drop-shadow(0 1px 2px #16325266)}
html.dsv-web-sidebar28 .dsv-loading-logo small{font-size:14px;color:var(--web-text)}
@media(prefers-reduced-motion:no-preference){
 html.dsv-web-sidebar28 .dsv-loading-logo{animation:dsv-loading-veil .24s ease both}
 html.dsv-web-sidebar28 .dsv-loading-logo svg{mask-image:linear-gradient(to right,#000 46%,transparent 52%);
  mask-size:230% 100%;mask-repeat:no-repeat;animation:dsv-clean-logo 4.3s linear infinite}
 html.dsv-web-sidebar28 #modal[open]{animation:none!important}
 @keyframes dsv-loading-veil{from{opacity:0}to{opacity:1}}
 @keyframes dsv-clean-logo{
  0%{mask-position:100% 0;opacity:1}
  75%,90%{mask-position:0 0;opacity:1}
  100%{mask-position:0 0;opacity:0}
 }
}
`;
 document.head.append(style);

 const nav=document.getElementById('nav');
 const rail=document.createElement('div');
 rail.id='compact-menu';
 rail.setAttribute('role','navigation');
 rail.setAttribute('aria-label','Accesos rápidos');
 const links=document.createElement('div');
 links.id='compact-links';
 const tip=document.createElement('div');
 tip.id='compact-tip';
 tip.hidden=true;
 document.getElementById('app').append(rail,tip);
 function hideTip(){tip.hidden=true}
 links.addEventListener('scroll',hideTip);
 document.getElementById('menu-toggle')?.addEventListener('click',hideTip);
 // El mismo pictograma identifica la opción en el menú abierto y en la barra compacta.
 const paths={
  hubHome:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  home:'M3 10l9-7 9 7v11h-6v-7H9v7H3z',
  personalDashboard:'M4 5h16v14H4zM8 9h3v6H8zm6 1h3m-3 4h3',
  miDashboard:'M3 12a9 9 0 1 0 18 0a9 9 0 1 0-18 0m9-4v4l3 2',
  incidencias:'M12 3 2 20h20L12 3Zm0 6v5m0 3h.01',
  hubHistory:'M3 11a9 9 0 1 1 2 7m-2-7V5m0 6h6m3-4v5l3 2',
  hubAnalytics:'M3 3v18h18M6 16l5-5 4 2 6-7',
  v76Reports:'M5 3h10l4 4v14H5zM14 3v5h5M8 12h8m-8 4h8',
  reportes:'M4 4h16v16H4zM8 16v-3m4 3V9m4 7v-5',
  registros:'M3 5h18v14H3zM7 5v14m4-9h6m-6 4h6',
  escalados:'M5 19L19 5m-8 0h8v8',
  hubPeople:'M3 20v-2a5 5 0 0 1 10 0v2M8 5a3 3 0 1 0 0 6 3 3 0 0 0 0-6m8 11 2 2 4-5',
  equipo:'M3 20v-2a5 5 0 0 1 10 0v2m2-7a5 5 0 0 1 6 5v2M8 4a3 3 0 1 0 0 6 3 3 0 0 0 0-6m7 0a3 3 0 1 1 0 6',
  hubMap:'m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3V6Zm6-3v15m6-12v15',
  hubTrack:'M5 8a2 2 0 1 0 0-4 2 2 0 0 0 0 4Zm14 12a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM5 8v4h14v4m-7-7 3 3-3 3',
  adminTracking:'M3 17h3l4-10 4 11 3-6h4M3 21h18',
  tracking:'M12 2v4m0 12v4M2 12h4m12 0h4M6 12a6 6 0 1 0 12 0a6 6 0 1 0-12 0m6 0h.01',
  rutas:'M4 16v4h16v-4M12 15V4m-4 4 4-4 4 4',
  staffHistory:'M4 4h16v16H4zM8 4v16m4-10h4m-4 4h4',
  fieldReport:'M3 6h18v14H3zM8 6V3h8v3m-9 7h4m3 0h3m-10 3h4',
  sitios:'M12 22S4 14 4 9a8 8 0 1 1 16 0c0 5-8 13-8 13ZM12 6a3 3 0 1 0 0 6 3 3 0 1 0 0-6',
  formularios:'M4 5h16v14H4zM7 9h2m3 0h5m-10 4h2m3 0h5m-10 3h2',
  p4Marks:'M4 4h16v16H4zM4 9h16m-13 5 2 2 4-4m2 4h2',
  hubMarks:'M4 6h16v14H4zM8 3v6m8-6v6m-8 5h8',
  adminAttendance:'M6 3h12v18H6zM9 7h6m-6 4h6m-6 4h3',
  jornada:'M5 4h14v16H5zM8 2v4m8-4v4M5 9h14m-9 4h4v4h-4z',
  horasJornada:'M7 3h10M7 21h10m-9-18v3l4 5 4-5V3m-8 18v-3l4-5 4 5v3',
  v30Weekend:'M4 5h16v16H4zM8 3v4m8-4v4M4 10h16m-5 3h2v4h-2z',
  v30Closures:'M6 3h11v18H6zm7 9h.01M3 21h18',
  solicitarCierre:'M4 19h7m3 0h6M6 3h10v12m-5-3h.01m3 7 3-3-3-3m3 3h4',
  v76PermitsDate:'M3 17h18m-15 0a6 6 0 0 1 12 0M12 3v3M4 8l2 2m14-2-2 2M7 21h10',
  hubPermits:'M8 5H5v16h14V5h-3m-8-2h8v5H8zM8 14l2 2 5-5',
  permisos:'M4 6h16v14H4zM4 7l8 6 8-6m-7 7 2 2 4-4',
  hubApprovals:'m12 2 8 4v6c0 5-8 9-8 9s-8-4-8-9V6zm-4 9 3 3 5-6',
  adminPermissions:'M4 11h16v10H4zm4 0V7a4 4 0 1 1 8 0v4m-4 4v2',
  radioMarks:'M4 4h16v16H4zM6 12h3l2-4 3 8 2-4h2',
  radioDay:'M4 7h16v12H4zM8 7V4h8v3m-4 3v6m-3-3h6',
  analiticaPermisosWeb:'M11 3a9 9 0 1 0 10 10H11zM14 3v7h7a8 8 0 0 0-7-7Z',
  ejecutivo:'M3 4h18v12H3zM12 16v5m-5 0h10m-11-8 4-4 3 2 4-4',
  operaciones:'M8 4h8v4H8zM3 16h6v4H3zm12 0h6v4h-6zM12 8v4m-6 4v-4h12v4',
  asistente:'M4 4h16v13H9l-5 4zM8 9h8m-8 4h5',
  planificador:'M4 4h16v16H4zM7 14l4-4 3 2 3-5m-3 0h3v3',
  usuarios:'M4 20v-3a5 5 0 0 1 10 0v3M9 4a3 3 0 1 0 0 6 3 3 0 0 0 0-6m8 7v6m-3-3h6',
  zonas:'M4 5h6v6H4zm10 0h6v6h-6zM4 15h6v5H4zm10 0h6v5h-6z',
  hubBranches:'M3 21h18M5 21V8l7-5 7 5v13m-7-7v7m-4-9h1m6 0h1',
  formulariosAdmin:'M4 4h11v16H4zM8 8h3m-3 4h3m6 5 4-4 1 1-4 4-2 1z',
  v30Links:'m10 13 4-4m-7 6-2-2a3 3 0 0 1 0-4l3-3a3 3 0 0 1 4 0l2 2m-4 8 2 2a3 3 0 0 0 4 0l3-3a3 3 0 0 0 0-4l-2-2',
  p4Logs:'M5 3h14v18H5zM8 7h8m-8 4h8m-8 4h4m4 1 1 1 2-3',
  v30Archive:'M4 8h16v13H4zm-1-5h18v5H3zm6 9h6',
 };
 function setMenuIcon(button,path){
  const previous=button.querySelector(':scope > svg');
  if(previous?.dataset.dsvNavGlyph===path&&previous.dataset.dsvNavGlyph)return;
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('class','ui-icon');
  svg.setAttribute('aria-hidden','true');
  svg.setAttribute('viewBox','0 0 24 24');
  svg.setAttribute('fill','none');
  svg.setAttribute('stroke','currentColor');
  svg.setAttribute('stroke-width','1.8');
  svg.setAttribute('stroke-linecap','round');
  svg.setAttribute('stroke-linejoin','round');
  svg.dataset.dsvNavGlyph=path;
  const glyph=document.createElementNS(svg.namespaceURI,'path');
  glyph.setAttribute('d',path);svg.append(glyph);
  if(previous)previous.replaceWith(svg);else button.prepend(svg);
 }
 function shortcut(source){
  const b=document.createElement('button');
  b.type='button';
  const label=source.getAttribute('aria-label')||source.textContent.trim()||source.title;
  b.setAttribute('aria-label',label);
  if(source.matches('.active,[aria-current=page]'))b.setAttribute('aria-current','page');
  if(source.dataset.cmd==='logout')b.className='exit';
  const key=source.dataset.view||(source.hasAttribute('data-field-home33')?'home':'');
  const path=Object.hasOwn(paths,key)?paths[key]:null;
  if(path)setMenuIcon(source,path);
  const icon=source.querySelector('svg');
  if(icon)b.append(icon.cloneNode(true));
  else setMenuIcon(b,paths.v76Reports);
  b.onmouseenter=b.onfocus=()=>{
   tip.textContent=label;
   tip.style.top=(b.getBoundingClientRect().top+23)+'px';
   tip.hidden=false;
  };
  b.onmouseleave=b.onblur=hideTip;
  // Usar el mismo enrutador de eventos que el menú expandido.
  Object.assign(b.dataset,source.dataset);
  if(b.dataset.view && !b.dataset.cmd && !b.dataset.hub)b.dataset.cmd='nav';
  b.addEventListener('click',hideTip);
  return b;
 }
 let lastMenuState;
 function syncShortcuts(){
  const scroll=links.scrollTop;
  const actions=[],items=[];
  let group;
  for(const source of nav.querySelectorAll('button:not(:disabled)')){
   if(source.closest('[hidden]')||getComputedStyle(source).display==='none')continue;
   if(source.closest('.ordered-footer')){
    actions.push(shortcut(source));
    continue;
   }
   if(!source.dataset.view&&!source.hasAttribute('data-field-home33'))continue;
   const section=source.closest('details');
   if(items.length&&section!==group)items.push(document.createElement('hr'));
   group=section;
   items.push(shortcut(source));
  }
  // Conservar el botón bajo el puntero durante actualizaciones del tablero.
  const nextState=JSON.stringify([...items,...actions].map(b=>[
   b.dataset,b.getAttribute('aria-label'),b.getAttribute('aria-current'),b.querySelector('svg')?.innerHTML
  ]));
  if(nextState===lastMenuState)return;
  lastMenuState=nextState;
  hideTip();
  links.replaceChildren(...items);
  rail.replaceChildren(links,...actions);
  links.scrollTop=scroll;
 }
 if(nav){
  new MutationObserver(syncShortcuts).observe(nav,{childList:true,subtree:true,attributes:true,attributeFilter:['aria-current','disabled','hidden']});
  syncShortcuts();
 }
 const reduceMotion=window.matchMedia('(prefers-reduced-motion: reduce)');
 const sidebar=document.getElementById('sidebar');
 const dialog=document.getElementById('modal');
 const content=document.getElementById('content');
 const modalBody=document.getElementById('modal-body');
 const reveals=new WeakMap();
 const revealDeadlines=new WeakMap();
 let activation;
 document.addEventListener('click',event=>{
  if(!event.isTrusted)return;
  const rect=event.target.closest('button,a,summary')?.getBoundingClientRect();
  if(!event.detail&&!rect)return;
  activation={x:event.detail?event.clientX:rect.left+rect.width/2,
   y:event.detail?event.clientY:rect.top+rect.height/2,time:performance.now()};
 },true);
 function stopReveal(element){
  cancelAnimationFrame(reveals.get(element));
  reveals.delete(element);
  clearTimeout(revealDeadlines.get(element));
  revealDeadlines.delete(element);
  element.style.removeProperty('mask-image');
 }
 function recentActivation(){
  return activation&&performance.now()-activation.time<1200?activation:null;
 }
 function reveal(element,{duration=540,point=recentActivation(),close,horizontal=false}={}){
  if(!element)return;
  stopReveal(element);
  if(reduceMotion.matches||!CSS.supports('mask-image','linear-gradient(black,transparent)')){close?.();return;}
  const start=performance.now();
  const finish=()=>{stopReveal(element);close?.();};
  if(close)revealDeadlines.set(element,setTimeout(finish,duration+40));
  function frame(now){
   const progress=Math.min(1,(now-start)/duration);
   if(progress===1||reduceMotion.matches){finish();return;}
   const rect=element.getBoundingClientRect();
   const phase=close?1-progress:progress;
   const extent=1-Math.pow(1-phase,2.5);
   if(horizontal){
    const fade=Math.min(95,rect.width*.25);
    const edge=(rect.width+fade)*extent;
    element.style.maskImage='linear-gradient(to right,#000 '+Math.max(0,edge-fade)+'px, transparent '+Math.max(1,edge)+'px)';
    reveals.set(element,requestAnimationFrame(frame));
    return;
   }
   const x=point?point.x-rect.left:rect.width/2;
   const y=point?point.y-rect.top:0;
   const distance=Math.hypot(Math.max(Math.abs(x),Math.abs(rect.width-x)),Math.max(Math.abs(y),Math.abs(rect.height-y)));
   const radius=(distance+100)*extent;
   element.style.maskImage='radial-gradient(circle at '+x+'px '+y+'px, #000 '+Math.max(0,radius-95)+'px, transparent '+Math.max(1,radius)+'px)';
   reveals.set(element,requestAnimationFrame(frame));
  }
  if(!close)element.style.maskImage='linear-gradient(transparent,transparent)';
  reveals.set(element,requestAnimationFrame(frame));
 }
 const setMenuBeforeReveal=setMenu;
 setMenu=function(...args){
  const wasOpen=document.body.classList.contains('nav-open');
  const result=setMenuBeforeReveal.apply(this,args);
  const open=document.body.classList.contains('nav-open');
  if(open&&!wasOpen)reveal(sidebar);
  else if(!open&&wasOpen&&sidebar)stopReveal(sidebar);
  return result;
 };
 const modalDuration=1050;
 let modalClosing=false;
 if(dialog){
  const nativeClose=dialog.close.bind(dialog);
  dialog.close=function(...args){
   if(!dialog.open||modalClosing)return;
   modalClosing=true;
   reveal(dialog,{duration:modalDuration,horizontal:true,close:()=>{
    modalClosing=false;
    nativeClose(...args);
    updateLoadLogo();
   }});
  };
  dialog.addEventListener('cancel',event=>{
   event.preventDefault();
   if(!busy)dialog.close();
  });
  dialog.addEventListener('close',()=>{if(!dialog.open){stopReveal(dialog);updateLoadLogo();}});
 }
 const showModalBeforeReveal=showModal;
 showModal=function(...args){
  const opening=!dialog?.open||modalClosing;
  const result=showModalBeforeReveal.apply(this,args);
  if(opening&&dialog?.open){
   modalClosing=false;
   reveal(dialog,{duration:modalDuration,horizontal:true});
  }
  updateLoadLogo();
  return result;
 };
 for(const menu of [nav,rail])menu?.addEventListener('click',event=>{
  if(!event.target.closest('[data-view]')||reduceMotion.matches)return;
  const previous=view;
  requestAnimationFrame(()=>{if(view!==previous)reveal(content);});
 },true);

 const loadLogo=document.createElement('div');
 loadLogo.className='dsv-loading-logo';
 loadLogo.hidden=true;
 loadLogo.setAttribute('role','status');
 const loadLabel=document.createElement('small');
 loadLabel.textContent='Cargando datos…';
 const supportsLoadPopover=typeof loadLogo.showPopover==='function';
 if(supportsLoadPopover)loadLogo.setAttribute('popover','manual');
 let loadTimer,analyticsOverlayTimer;
 let loadView={name:view,pending:0,analyticsOverlayExpired:false};
 function hideLoadLogo(){
  clearTimeout(loadTimer);
  clearTimeout(analyticsOverlayTimer);
  loadTimer=analyticsOverlayTimer=undefined;
  if(supportsLoadPopover&&loadLogo.matches(':popover-open'))loadLogo.hidePopover();
  loadLogo.hidden=true;
 }
 function currentLoadView(){
  if(loadView.name!==view){
   hideLoadLogo();
   loadView={name:view,pending:0,analyticsOverlayExpired:false};
  }
  return loadView;
 }
 window.DoctorWebViewChanged=currentLoadView;
 function hasLoadingMessage(container){
  return [...(container?.querySelectorAll('[role=status]')||[])].some(node=>
   /^(cargando|consultando|preparando)\b/i.test(node.textContent.trim()));
 }
 function makeLoadLogo(){
  const original=document.querySelector('#dsv-header-brand svg[data-logo-mesa35]');
  if(!original)return null;
  const icon=original.cloneNode(true);
  icon.querySelectorAll('.mesa37-cosmos,.mesa35-star,.mesa36-ray,[filter$="-ray-glow)"]').forEach(node=>node.remove());
  icon.setAttribute('aria-hidden','true');
  const names=new Map();
  for(const node of icon.querySelectorAll('[id]')){names.set(node.id,'loading-'+node.id);node.id=names.get(node.id);}
  for(const node of [icon,...icon.querySelectorAll('*')])for(const attr of [...node.attributes]){
   const value=attr.value.replace(/url\(#([^\)]+)\)|^#(.+)$/g,(match,url,id)=>{
    const name=names.get(url||id);
    return name?(url?'url(#'+name+')':'#'+name):match;
   });
   if(value!==attr.value)attr.value=value;
  }
  return icon;
 }
 function dataPending(){
  const screen=currentLoadView();
  if(!state?.user)return false;
  // Reports own their load state; unrelated requests must not cover finished charts.
  if(!dialog?.open&&['hubAnalytics','analiticaPermisosWeb'].includes(view)){
   const pending=view==='hubAnalytics'?
    content?.querySelector('#hub-status')?.getAttribute('aria-busy')==='true':
    /^Consultando (permisos|solicitudes)\b/i.test(content?.querySelector('#pa-status')?.textContent.trim()||'');
   return pending;
  }
  return screen.pending>0||hasLoadingMessage(dialog?.open?modalBody:content);
 }
 function attachLoadLogo(){
  const host=dialog?.open?dialog:document.body;
  if(loadLogo.parentElement!==host){
   if(supportsLoadPopover&&loadLogo.matches(':popover-open'))loadLogo.hidePopover();
   host.append(loadLogo);
  }
  if(supportsLoadPopover&&!loadLogo.matches(':popover-open'))loadLogo.showPopover();
 }
 function updateLoadLogo(){
  const active=dataPending();
  if(!active){hideLoadLogo();return;}
  if(!loadLogo.hidden){attachLoadLogo();return;}
  if(loadTimer!==undefined)return;
  loadTimer=setTimeout(()=>{
   loadTimer=undefined;
   if(!dataPending())return;
   const icon=loadLogo.querySelector('svg')||makeLoadLogo();
   if(!icon)return;
   loadLogo.replaceChildren(icon,loadLabel);
   loadLogo.hidden=false;
   attachLoadLogo();

  },380);
 }
 // Cada promesa termina en la misma pantalla en la que empezó.
 function trackScreenLoad(run){
  const screen=currentLoadView();
  const result=run();
  if(!result||typeof result.then!=='function')return result;
  screen.pending++;
  updateLoadLogo();
  return Promise.resolve(result).finally(()=>{
   screen.pending--;
   if(screen===loadView)updateLoadLogo();
  });
 }
 const apiBeforeLoadLogo=api;
 api=function(...args){return trackScreenLoad(()=>apiBeforeLoadLogo.apply(this,args));};
 const taskBeforeLoadLogo=task;
 task=function(...args){return trackScreenLoad(()=>taskBeforeLoadLogo.apply(this,args));};
 const loadChanges=new MutationObserver(updateLoadLogo);
 for(const target of [content,modalBody])if(target)loadChanges.observe(target,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:['aria-busy']});
}

// Dibuja únicamente coordenadas recibidas; no ajusta puntos a calles ni inventa trayectos.
function gpsDrawingPoints29(points){
 const rows=(points||[]).filter(p=>p.Latitud!=null&&p.Longitud!=null&&p.Latitud!==''&&p.Longitud!==''&&Number.isFinite(+p.Latitud)&&Number.isFinite(+p.Longitud)&&Math.abs(+p.Latitud)<=90&&Math.abs(+p.Longitud)<=180&&Number.isFinite(Date.parse(p.Timestamp))&&(p.Precision_Mts==null||p.Precision_Mts===''||Number.isFinite(+p.Precision_Mts)&&+p.Precision_Mts>=0&&+p.Precision_Mts<=250)).slice().sort((a,b)=>Date.parse(a.Timestamp)-Date.parse(b.Timestamp));
 const result=[];
 for(const p of rows){
  const a=result.at(-1),dt=a?(Date.parse(p.Timestamp)-Date.parse(a.Timestamp))/1000:0;
  if(a&&a.Sesion_ID===p.Sesion_ID){
   if(dt===0&&routeDistance(a,p)<1)continue;
   if(dt>0&&dt<=300&&routeDistance(a,p)>55*dt+(+a.Precision_Mts||0)+(+p.Precision_Mts||0))continue;
  }
  result.push({...p,_routeBreak:!!p._routeBreak||!a||a.Sesion_ID!==p.Sesion_ID||dt<=0||dt>300});
 }
 return result;
}
gpsDrawingPoints=gpsDrawingPoints29;
cleanRoutePoints=gpsDrawingPoints29;
lineSegments=function(points){const lines=[];let current=[];for(const p of gpsDrawingPoints29(points)){if(current.length&&p._routeBreak){lines.push(current);current=[];}current.push(p);}if(current.length)lines.push(current);return lines;};
// Evita fijar el marcador a una posición antigua por exigir siempre ±25 m.
const currentGpsMapBefore29=hubPaintMap;
hubPaintMap=function(...args){if(typeof gpsDisplayAnchors!=='undefined')gpsDisplayAnchors.clear();return currentGpsMapBefore29(...args);};

let closureRequestState29={key:'',reason:'',message:'',sending:false,sent:false};
function closureFieldRole29(){return ['visitador','supervisor'].includes(state?.user?.accessRole||state?.user?.role);}
function fieldMenuOrder32(){
 if(!closureFieldRole29())return;
 for(const id of ['nav','doctor-rail-nav']){
  const nav=document.getElementById(id);if(!nav)continue;
  const home=nav.querySelector('[data-view="home"],[data-field-home33]'),closure=nav.querySelector('[data-view="solicitarCierre"]');
  // La APK25 observa data-view=home y lo mueve detrás de Permisos. Conservar el mismo botón y enrutarlo explícitamente.
  if(home&&window.DoctorAndroid){home.dataset.fieldHome33='home';home.removeAttribute('data-view');home.removeAttribute('data-cmd');}
  if(home&&nav.firstElementChild!==home)nav.prepend(home);
  if(closure){
   const tail=[...nav.children].find(n=>n!==closure&&!n.matches('[data-view]')&&!n.querySelector('[data-view]')&&(n.matches('.ordered-footer,.sidebar-foot,footer')||n.matches('[data-cmd="updates"],[data-cmd="logout"],[data-cmd="theme"],[data-cmd="batterySettings"]')||n.querySelector('[data-cmd="logout"],[data-cmd="updates"],[data-cmd="theme"]')));
   if(tail){if(closure.nextElementSibling!==tail)nav.insertBefore(closure,tail);}else if(nav.lastElementChild!==closure)nav.append(closure);
  }
 }
}
function closureNavigation29(){
 if(!closureFieldRole29())return;
 const nav=document.getElementById('nav');if(!nav)return;
 if(!nav.querySelector('[data-view=solicitarCierre]')){
  const button=document.createElement('button');button.type='button';button.dataset.cmd='nav';button.dataset.view='solicitarCierre';button.className=view==='solicitarCierre'?'active':'';if(view==='solicitarCierre')button.setAttribute('aria-current','page');
  button.innerHTML=(typeof peopleTodayIcon==='function'?peopleTodayIcon('clock'):'')+'<span>Solicitar cierre</span>';nav.append(button);
 }
 fieldMenuOrder32();
}
const closureNavBefore29=renderNav;renderNav=function(...args){const r=closureNavBefore29(...args);closureNavigation29();return r;};
const closureRenderBefore29=render;
render=function(...args){
 if(view!=='solicitarCierre')return closureRenderBefore29(...args);
 if(!closureFieldRole29()){view='home';return closureRenderBefore29(...args);}
 viewEpoch++;stopLive();clearInterval(hubTimer);clearInterval(ownMapTimer);renderNav();
 const active=!!state.track||!!state.jornada?.Inicio_Jornada&&!state.jornada?.Salida;
 const key=token+'|'+(state.jornada?.ID||state.jornada?.Fecha||state.today||'');if(closureRequestState29.key!==key)closureRequestState29={key,reason:'',message:'',sending:false,sent:false};
 document.getElementById('content').innerHTML=header('Solicitar cierre','Solicitud de autorización a Administración.')+'<section class="card"><h2>Cierre de jornada o tracking</h2><p>Utiliza este apartado si necesitas finalizar antes del tiempo establecido o por una emergencia. Enviar la solicitud no detiene tu jornada ni el GPS: Admin revisará el motivo y decidirá qué finalizar.</p>'+(active?'<form id="closure-request-page29"><label>Motivo de la solicitud<textarea name="motivo" minlength="10" maxlength="1500" required placeholder="Explica por qué necesitas el cierre"></textarea></label><p class="tiny muted">Admin recibirá la solicitud vinculada a tu sesión activa.</p><p role="status" data-closure-status29></p><button type="submit">Enviar solicitud a Admin</button></form>':'<p class="notice">No tienes jornada ni tracking activos para solicitar un cierre.</p>')+'</section>';
 const form=document.getElementById('closure-request-page29');if(form){form.elements.motivo.value=closureRequestState29.reason;form.querySelector('[data-closure-status29]').textContent=closureRequestState29.message;const button=form.querySelector('[type=submit]');button.disabled=closureRequestState29.sending||closureRequestState29.sent;button.textContent=closureRequestState29.sent?'Solicitud enviada':closureRequestState29.sending?'Enviando…':'Enviar solicitud a Admin';}
 if(typeof qaDecorate==='function')qaDecorate();if(window.DoctorSVBrand)DoctorSVBrand.sync();
};
document.addEventListener('input',event=>{if(event.target.closest('#closure-request-page29')&&event.target.name==='motivo')closureRequestState29.reason=event.target.value;});
window.addEventListener('submit',event=>{
 const form=event.target;if(form.id!=='closure-request-page29')return;event.preventDefault();event.stopImmediatePropagation();
 const reason=form.elements.motivo.value.trim(),status=form.querySelector('[data-closure-status29]'),button=form.querySelector('[type=submit]');
 if(reason.length<10){status.textContent='Explica el motivo en al menos 10 caracteres.';return;}
 if(button.disabled)return;const requestKey=closureRequestState29.key;closureRequestState29.reason=reason;closureRequestState29.sending=true;closureRequestState29.message='Enviando solicitud…';button.disabled=true;status.textContent=closureRequestState29.message;
 void qaGeoRequest('solicitarCierre',{motivo:reason}).then(result=>{if(closureRequestState29.key!==requestKey)return;closureRequestState29.sending=false;closureRequestState29.sent=true;closureRequestState29.message=result.mensaje||'Solicitud enviada a Admin. La jornada y el tracking continúan hasta la autorización.';if(view==='solicitarCierre')render();}).catch(error=>{if(closureRequestState29.key!==requestKey)return;closureRequestState29.sending=false;closureRequestState29.message=error.message;if(view==='solicitarCierre')render();});
},true);

// Reutiliza únicamente una fijación muy reciente de la misma sesión y una solicitud en curso.
let quickGps29=null,quickGpsPending29=null;
const quickGpsBefore29=getGPS;
getGPS=function(...args){
 const session=token,now=Date.now();
 if(args[0]?.fresh!==true&&quickGps29?.session===session&&now-quickGps29.at<=10000)return Promise.resolve({...quickGps29.point});
 if(quickGpsPending29?.session===session)return quickGpsPending29.promise;
 const promise=Promise.resolve().then(()=>quickGpsBefore29(...args)).then(point=>{
  const at=point.at?Date.parse(point.at):Date.now();
  if(token===session&&Number.isFinite(at)&&Date.now()-at>=-5000&&Date.now()-at<=10000&&Number.isFinite(point.accuracy)&&point.accuracy>=0&&point.accuracy<=50&&point.mock!==true)quickGps29={session,at,point:{...point}};
  return point;
 }).finally(()=>{if(quickGpsPending29?.promise===promise)quickGpsPending29=null;});
 quickGpsPending29={session,promise};return promise;
};


// Las paradas conservan sus marcadores, pero cada fijación válida sigue en la línea.
const fullRouteStopsBefore30=stationaryRoute;
stationaryRoute=function(segments,distance){
 const result=fullRouteStopsBefore30(segments,distance);
 return {...result,lines:segments.map(segment=>segment.slice())};
};
const fullRouteSegmentsBefore30=lineSegments;
lineSegments=function(...args){
 if(window.L?.Polyline?.mergeOptions)L.Polyline.mergeOptions({smoothFactor:0});
 return fullRouteSegmentsBefore30(...args);
};

// Safari registra mientras la página permanece activa; no ofrece servicio nativo en segundo plano.
const webTrackingStartBefore30=startWatch,webTrackingHaltBefore30=haltWatch,webTrackingRecoverBefore30=nativeRecover,webTrackingStopBefore30=nativeStop;
let webTrackingLast30=null;
function webCapture30(p){
 if(!state?.track||!p?.coords||!Number.isFinite(p.timestamp))return;
 const point=position(p),age=Date.now()-p.timestamp;
 if(!Number.isFinite(point.lat)||Math.abs(point.lat)>90||!Number.isFinite(point.lng)||Math.abs(point.lng)>180||!Number.isFinite(point.accuracy)||point.accuracy<=0||point.accuracy>60||age< -3000||age>=15000){updateTrackingStatus('Esperando ubicación reciente con precisión de 60 m o mejor.');return;}
 if(webTrackingLast30?.session===state.track.ID){const elapsed=p.timestamp-webTrackingLast30.at,moved=routeDistance({Latitud:webTrackingLast30.lat,Longitud:webTrackingLast30.lng},{Latitud:point.lat,Longitud:point.lng});if(elapsed<15000||(moved<8&&elapsed<60000))return;}
 if(queue.length>=5000){haltWatch();toast('La cola local alcanzó 5.000 puntos. Conecta internet y sincroniza antes de reanudar.',true);return;}
 webTrackingLast30={session:state.track.ID,at:p.timestamp,lat:point.lat,lng:point.lng};lastCapture=Date.now();
 queue.push({...point,mock:false,id:id(),sessionId:state.track.ID});persistQueue();updateTrackingStatus('Captura web activa. Mantén Safari abierto y la pantalla encendida.');
}
startWatch=async function(...args){
 if(isRealAndroidTracking())return webTrackingStartBefore30(...args);
 if(watch!==null)return;
 if(!state?.track)throw Error('No hay una sesión de tracking activa.');
 if(state.track.Dispositivo_ID&&state.track.Dispositivo_ID!==device)throw Error('Este tracking pertenece a otro dispositivo.');
 if(!navigator.geolocation)throw Error('Abre el enlace en Safari o Chrome y permite Localización.');
 watch=navigator.geolocation.watchPosition(webCapture30,error=>{updateTrackingStatus(gpsError(error));if(error.code===1){haltWatch();toast('Permite Localización para este sitio y vuelve a pulsar Reanudar captura.',true);}},{enableHighAccuracy:true,maximumAge:0,timeout:45000});
 clearInterval(flushTimer);flushTimer=setInterval(()=>{if(queue.length)void flushQueue().catch(error=>updateTrackingStatus('Pendientes conservados: '+error.message));},180000);
 updateTrackingStatus('Captura web activa. Mantén Safari abierto y la pantalla encendida.');
};
haltWatch=function(...args){if(!isRealAndroidTracking()&&watch!==null){navigator.geolocation?.clearWatch(watch);webTrackingLast30=null;}return webTrackingHaltBefore30(...args);};
nativeRecover=async function(...args){if(isRealAndroidTracking())return webTrackingRecoverBefore30(...args);await flushQueue();toast('Puntos web sincronizados.');};
nativeStop=async function(...args){if(isRealAndroidTracking())return webTrackingStopBefore30(...args);await flushQueue();const activeWatch=watch,result=await webTrackingStopBefore30(...args);if(activeWatch!==null)navigator.geolocation?.clearWatch(activeWatch);haltWatch();return result;};
const webTrackingLogoutBefore30=logoutUI;logoutUI=function(...args){if(!isRealAndroidTracking())haltWatch();return webTrackingLogoutBefore30(...args);};

const menuLogoutBefore32=logoutUI;
logoutUI=function(...args){
 const result=menuLogoutBefore32(...args),message=document.getElementById('login-message');
 if(message&&message.textContent.trim()==='Ingresa con tu usuario y contraseña.'){
  message.textContent='';message.classList.remove('qa-login-error');message.removeAttribute('role');
 }
 return result;
};

window.addEventListener('click',event=>{
 const button=event.target.closest('[data-field-home33]');if(!button||!closureFieldRole29())return;
 event.preventDefault();event.stopImmediatePropagation();view='home';setMenu(false);render();window.scrollTo({top:0,behavior:'instant'});
},true);

// El encabezado comparte la altura disponible con el formulario; el aro mantiene su encuadre completo.
(()=>{
 if(document.getElementById('dsv-login-fit34'))return;
 const style=document.createElement('style');style.id='dsv-login-fit34';style.textContent=`
@media(max-width:900px){
html.doctor-pearl.dsv-brand #login{padding:0!important;min-height:var(--dsv-vh,100dvh)!important;overflow:visible!important}
html.doctor-pearl.dsv-brand #login>.login-form{padding:0!important;min-height:0!important;width:100%!important}
html.doctor-pearl.dsv-brand #login .dsv-login-box{display:flex!important;flex-direction:column!important;padding:0!important;min-height:0!important;height:auto!important;max-width:480px!important;box-sizing:border-box!important;overflow:visible!important}
html.doctor-pearl.dsv-brand #login #dsv-login-hero{height:var(--dsv-login-hero-height34,clamp(140px,calc(var(--dsv-vh,100dvh) - 450px),280px))!important;min-height:0!important;width:100%!important;margin:0!important;padding:12px 12px 24px!important;box-sizing:border-box!important;flex:none!important}
html.doctor-pearl.dsv-brand #login #dsv-login-hero .dsv-scene{height:100%!important;width:auto!important;max-width:100%!important;margin:0!important;aspect-ratio:1/1!important}
html.doctor-pearl.dsv-brand #login #dsv-login-hero .dsv-hero-caption{display:none!important}
html.doctor-pearl.dsv-brand #login .dsv-login-fields{padding:14px 24px calc(12px + env(safe-area-inset-bottom,0px))!important;box-sizing:border-box!important;width:100%!important;min-width:0!important}
html.doctor-pearl.dsv-brand #login .dsv-login-eyebrow{font-size:9px!important;line-height:1.45!important;margin:0 0 6px!important}
html.doctor-pearl.dsv-brand #login .dsv-login-credit{font-size:10px!important;line-height:1.4!important;margin:0 0 8px!important}
html.doctor-pearl.dsv-brand #login h2{font-size:24px!important;line-height:1.2!important;margin:0 0 6px!important}
html.doctor-pearl.dsv-brand #login .dsv-login-intro{font-size:12px!important;line-height:1.45!important;margin:0 0 12px!important}
html.doctor-pearl.dsv-brand #login #qa-login-form{gap:6px!important}
html.doctor-pearl.dsv-brand #login #qa-login-form label{font-size:12px!important;line-height:1.4!important;margin:6px 0 0!important}
html.doctor-pearl.dsv-brand #login #qa-login-form input{height:44px!important;min-height:44px!important;font-size:16px!important}
html.doctor-pearl.dsv-brand #login #qa-login-form .qa-password{min-height:44px!important;gap:0!important}
html.doctor-pearl.dsv-brand #login #qa-login-form .qa-password [data-qa-password]{min-height:44px!important;height:44px!important}
html.doctor-pearl.dsv-brand #login #qa-login-form .qa-login-hint{font-size:10px!important;line-height:1.4!important;margin:0!important}
html.doctor-pearl.dsv-brand #login #qa-login-form #login-submit{height:48px!important;min-height:48px!important;margin:8px 0 0!important;font-size:14px!important}
html.doctor-pearl.dsv-brand #login #qa-login-form .qa4-app-version{font-size:10px!important;line-height:1.4!important;margin:8px 0 0!important}
html.doctor-pearl.dsv-brand #login .dsv-login-secure{font-size:10px!important;line-height:1.4!important;margin:10px 0 0!important}
html.doctor-pearl.dsv-brand #login #login-message{margin:8px 0 0!important}
html.doctor-pearl.dsv-brand #login #login-message:empty{display:none!important}
}`;document.head.append(style);
 let observed=null,observer=null,pending=false;
 const fit=()=>{
  pending=false;const login=document.getElementById('login'),fields=login?.querySelector('.dsv-login-fields'),box=login?.querySelector('.dsv-login-box');
  if(!fields||!box)return;
  if(observed!==fields&&typeof ResizeObserver==='function'){observer?.disconnect();observer=new ResizeObserver(schedule);observer.observe(fields);observed=fields;}
  if(!login.getClientRects().length||innerWidth>900)return;
  const available=Math.floor(window.visualViewport?.height||innerHeight),height=Math.max(140,Math.min(280,Math.floor(available-fields.getBoundingClientRect().height-8))),value=height+'px';
  if(box.style.getPropertyValue('--dsv-login-hero-height34')!==value)box.style.setProperty('--dsv-login-hero-height34',value);
 };
 function schedule(){if(!pending){pending=true;requestAnimationFrame(fit);}}
 if(window.DoctorSVBrand){const previous=window.DoctorSVBrand.sync;window.DoctorSVBrand.sync=function(...args){const result=previous.apply(this,args);schedule();return result;};}
 window.addEventListener('resize',schedule,{passive:true});window.visualViewport?.addEventListener('resize',schedule,{passive:true});
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',schedule,{once:true});
 document.fonts?.ready.then(schedule);schedule();
})();

(()=>{
 if(document.getElementById('mesa35-style'))return;
 const assets={"template":"<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 1600 1000\" role=\"img\" aria-label=\"Doctor SV · Mesa Monitoreo\">\n  \n  \n  <defs>\n    <radialGradient id=\"background\" cx=\"49%\" cy=\"48%\" r=\"76%\">\n      <stop stop-color=\"#1252b0\"/>\n      <stop offset=\".48\" stop-color=\"#0b3f94\"/>\n      <stop offset=\"1\" stop-color=\"#03276c\"/>\n    </radialGradient>\n    <radialGradient id=\"ambient\">\n      <stop stop-color=\"#2382dd\" stop-opacity=\".22\"/>\n      <stop offset=\"1\" stop-color=\"#2382dd\" stop-opacity=\"0\"/>\n    </radialGradient>\n    <linearGradient id=\"silver\" x1=\"0\" y1=\"0\" x2=\".2\" y2=\"1\">\n      <stop stop-color=\"#fff\"/>\n      <stop offset=\".43\" stop-color=\"#fcfdff\"/>\n      <stop offset=\".72\" stop-color=\"#e4ecf1\"/>\n      <stop offset=\"1\" stop-color=\"#c1cfd8\"/>\n    </linearGradient>\n    <linearGradient id=\"cyan\" x1=\"0\" y1=\"0\" x2=\".3\" y2=\"1\">\n      <stop stop-color=\"#26ebf1\"/>\n      <stop offset=\".48\" stop-color=\"#0ec5df\"/>\n      <stop offset=\"1\" stop-color=\"#098fc4\"/>\n    </linearGradient>\n    <linearGradient id=\"left-ray\" gradientUnits=\"userSpaceOnUse\" x1=\"-20\" y1=\"393\" x2=\"55\" y2=\"393\">\n      <stop stop-color=\"#26e1ff\" stop-opacity=\"0\"/>\n      <stop offset=\"1\" stop-color=\"#39e8ff\"/>\n    </linearGradient>\n    <linearGradient id=\"right-ray\" gradientUnits=\"userSpaceOnUse\" x1=\"615\" y1=\"393\" x2=\"685\" y2=\"393\">\n      <stop stop-color=\"#39e8ff\"/>\n      <stop offset=\"1\" stop-color=\"#26e1ff\" stop-opacity=\"0\"/>\n    </linearGradient>\n    <filter id=\"shadow\" x=\"-15%\" y=\"-20%\" width=\"140%\" height=\"150%\">\n      <feDropShadow dx=\"1\" dy=\"10\" stdDeviation=\"9\" flood-color=\"#001c51\" flood-opacity=\".55\"/>\n    </filter>\n    <filter id=\"glow\" x=\"-150%\" y=\"-150%\" width=\"400%\" height=\"400%\">\n      <feGaussianBlur stdDeviation=\"12\"/>\n    </filter>\n    <filter id=\"ray-glow\" filterUnits=\"userSpaceOnUse\" x=\"-60\" y=\"365\" width=\"800\" height=\"60\">\n      <feGaussianBlur stdDeviation=\"4\"/>\n    </filter>\n    <filter id=\"grain\" x=\"0\" y=\"0\" width=\"100%\" height=\"100%\">\n      <feTurbulence type=\"fractalNoise\" baseFrequency=\".7\" numOctaves=\"3\" stitchTiles=\"stitch\"/>\n      <feColorMatrix type=\"saturate\" values=\"0\"/>\n    </filter>\n    <!-- Letras construidas con trazados, sin imágenes ni fuentes externas. -->\n    <g id=\"doctor\" fill=\"none\" stroke-linecap=\"round\" stroke-linejoin=\"round\">\n      <path d=\"M 22 213 V 37 H 71 C 133 37 163 69 163 123 C 163 179 134 213 72 213 Z\"/>\n      <path d=\"M 320 153 C 320 115 295 91 259 91 C 222 91 198 116 198 153 C 198 191 223 215 259 215 C 296 215 320 191 320 153 Z\"/>\n      <path d=\"M 470 105 C 456 94 443 90 426 90 C 388 90 363 115 363 153 C 363 192 389 216 427 216 C 445 216 460 209 473 197\"/>\n      <path d=\"M 510 39 V 201 C 510 249 534 278 574 278 C 601 278 624 260 643 236 M 510 94 H 557\"/>\n      <path d=\"M 746 153 C 746 115 721 91 685 91 C 648 91 623 116 623 153 C 623 191 648 215 685 215 C 722 215 746 191 746 153 Z\"/>\n      <path d=\"M 792 213 V 145 C 792 110 811 91 843 92\"/>\n    </g>\n    <g id=\"sv\" fill=\"none\" stroke-linecap=\"round\" stroke-linejoin=\"round\">\n      <path d=\"M 739 310 C 725 291 694 288 675 303 C 652 322 660 346 691 358 L 714 367 C 748 380 750 405 731 425 C 714 443 683 441 665 421\"/>\n      <path d=\"M 773 299 L 817 434 L 863 299\"/>\n    </g>\n  </defs>\n  \n  \n  <rect width=\"1600\" height=\"1000\" filter=\"url(#grain)\" opacity=\".035\"/>\n  <g class=\"mesa37-cosmos\" aria-hidden=\"true\"><circle class=\"mesa35-star\" cx=\"1000.0\" cy=\"465.0\" r=\"6\" style=\"--delay:-0s;--dx:-20px;--dy:-15px\"/><circle class=\"mesa35-star\" cx=\"629.7\" cy=\"547.4\" r=\"3\" style=\"--delay:-0.28s;--dx:21px;--dy:16px\"/><circle class=\"mesa35-star\" cx=\"822.9\" cy=\"316.6\" r=\"3\" style=\"--delay:-0.56s;--dx:-22px;--dy:17px\"/><circle class=\"mesa35-star\" cx=\"978.3\" cy=\"604.7\" r=\"3\" style=\"--delay:-0.8400000000000001s;--dx:23px;--dy:-18px\"/><circle class=\"mesa35-star\" cx=\"481.0\" cy=\"429.6\" r=\"3\" style=\"--delay:-1.12s;--dx:-24px;--dy:19px\"/><circle class=\"mesa35-star\" cx=\"1099.5\" cy=\"341.6\" r=\"3\" style=\"--delay:-1.4000000000000001s;--dx:25px;--dy:20px\"/><circle class=\"mesa35-star\" cx=\"699.8\" cy=\"713.2\" r=\"3\" style=\"--delay:-1.6800000000000002s;--dx:-26px;--dy:-21px\"/><circle class=\"mesa35-star\" cx=\"607.8\" cy=\"380.7\" r=\"6\" style=\"--delay:-1.9600000000000002s;--dx:27px;--dy:22px\"/><circle class=\"mesa35-star\" cx=\"1220.8\" cy=\"506.9\" r=\"3\" style=\"--delay:-2.24s;--dx:-28px;--dy:23px\"/><circle class=\"mesa35-star\" cx=\"357.2\" cy=\"521.9\" r=\"3\" style=\"--delay:-2.5200000000000005s;--dx:29px;--dy:-24px\"/><circle class=\"mesa35-star\" cx=\"1016.2\" cy=\"305.6\" r=\"3\" style=\"--delay:-2.8000000000000003s;--dx:-30px;--dy:25px\"/><circle class=\"mesa35-star\" cx=\"859.9\" cy=\"658.7\" r=\"3\" style=\"--delay:-3.08s;--dx:31px;--dy:26px\"/><circle class=\"mesa35-star\" cx=\"600.1\" cy=\"349.7\" r=\"3\" style=\"--delay:-3.3600000000000003s;--dx:-32px;--dy:-27px\"/><circle class=\"mesa35-star\" cx=\"1055.9\" cy=\"409.8\" r=\"3\" style=\"--delay:-3.6400000000000006s;--dx:33px;--dy:28px\"/><circle class=\"mesa35-star\" cx=\"631.5\" cy=\"542.7\" r=\"6\" style=\"--delay:-3.9200000000000004s;--dx:-34px;--dy:29px\"/><circle class=\"mesa35-star\" cx=\"758.4\" cy=\"344.0\" r=\"3\" style=\"--delay:-4.2s;--dx:35px;--dy:-30px\"/><circle class=\"mesa35-star\" cx=\"1071.5\" cy=\"561.0\" r=\"3\" style=\"--delay:-4.48s;--dx:-36px;--dy:15px\"/><circle class=\"mesa35-star\" cx=\"414.3\" cy=\"472.3\" r=\"3\" style=\"--delay:-4.760000000000001s;--dx:37px;--dy:16px\"/><circle class=\"mesa35-star\" cx=\"1095.6\" cy=\"321.8\" r=\"3\" style=\"--delay:-5.040000000000001s;--dx:-38px;--dy:-17px\"/><circle class=\"mesa35-star\" cx=\"779.3\" cy=\"694.8\" r=\"3\" style=\"--delay:-5.32s;--dx:39px;--dy:18px\"/><circle class=\"mesa35-star\" cx=\"493.1\" cy=\"267.7\" r=\"3\" style=\"--delay:-5.6000000000000005s;--dx:-20px;--dy:19px\"/><circle class=\"mesa35-star\" cx=\"1305.4\" cy=\"477.7\" r=\"6\" style=\"--delay:-5.880000000000001s;--dx:21px;--dy:-20px\"/><circle class=\"mesa35-star\" cx=\"635.8\" cy=\"534.7\" r=\"3\" style=\"--delay:-6.16s;--dx:-22px;--dy:21px\"/><circle class=\"mesa35-star\" cx=\"850.7\" cy=\"319.6\" r=\"3\" style=\"--delay:-6.44s;--dx:23px;--dy:22px\"/><circle class=\"mesa35-star\" cx=\"930.3\" cy=\"617.7\" r=\"3\" style=\"--delay:-6.720000000000001s;--dx:-24px;--dy:-23px\"/><circle class=\"mesa35-star\" cx=\"520.9\" cy=\"403.3\" r=\"3\" style=\"--delay:-7.000000000000001s;--dx:25px;--dy:24px\"/><circle class=\"mesa35-star\" cx=\"1094.1\" cy=\"368.5\" r=\"3\" style=\"--delay:-7.280000000000001s;--dx:-26px;--dy:25px\"/><circle class=\"mesa35-star\" cx=\"663.0\" cy=\"702.1\" r=\"3\" style=\"--delay:-7.5600000000000005s;--dx:27px;--dy:-26px\"/><circle class=\"mesa35-star\" cx=\"669.4\" cy=\"375.6\" r=\"6\" style=\"--delay:-7.840000000000001s;--dx:-28px;--dy:27px\"/><circle class=\"mesa35-star\" cx=\"1169.1\" cy=\"521.8\" r=\"3\" style=\"--delay:-8.120000000000001s;--dx:29px;--dy:28px\"/><circle class=\"mesa35-star\" cx=\"366.8\" cy=\"503.0\" r=\"3\" style=\"--delay:-8.4s;--dx:-30px;--dy:-29px\"/><circle class=\"mesa35-star\" cx=\"1059.1\" cy=\"317.0\" r=\"3\" style=\"--delay:-8.680000000000001s;--dx:31px;--dy:30px\"/><circle class=\"mesa35-star\" cx=\"886.4\" cy=\"665.1\" r=\"3\" style=\"--delay:-8.96s;--dx:-32px;--dy:15px\"/><circle class=\"mesa35-star\" cx=\"641.9\" cy=\"324.2\" r=\"3\" style=\"--delay:-9.24s;--dx:33px;--dy:-16px\"/><circle class=\"mesa35-star\" cx=\"1030.2\" cy=\"443.8\" r=\"3\" style=\"--delay:-9.520000000000001s;--dx:-34px;--dy:17px\"/><circle class=\"mesa35-star\" cx=\"622.1\" cy=\"534.7\" r=\"6\" style=\"--delay:-9.8s;--dx:35px;--dy:18px\"/><circle class=\"mesa35-star\" cx=\"801.4\" cy=\"343.0\" r=\"3\" style=\"--delay:-10.080000000000002s;--dx:-36px;--dy:-19px\"/><circle class=\"mesa35-star\" cx=\"1017.7\" cy=\"575.4\" r=\"3\" style=\"--delay:-10.360000000000001s;--dx:37px;--dy:20px\"/><circle class=\"mesa35-star\" cx=\"446.5\" cy=\"448.8\" r=\"3\" style=\"--delay:-10.64s;--dx:-38px;--dy:21px\"/><circle class=\"mesa35-star\" cx=\"1107.5\" cy=\"342.3\" r=\"3\" style=\"--delay:-10.920000000000002s;--dx:39px;--dy:-22px\"/><circle class=\"mesa35-star\" cx=\"725.4\" cy=\"691.3\" r=\"3\" style=\"--delay:-11.200000000000001s;--dx:-20px;--dy:23px\"/><circle class=\"mesa35-star\" cx=\"561.4\" cy=\"247.5\" r=\"3\" style=\"--delay:-11.48s;--dx:21px;--dy:24px\"/><circle class=\"mesa35-star\" cx=\"1262.0\" cy=\"490.1\" r=\"6\" style=\"--delay:-11.760000000000002s;--dx:-22px;--dy:-25px\"/><circle class=\"mesa35-star\" cx=\"346.3\" cy=\"520.7\" r=\"3\" style=\"--delay:-12.040000000000001s;--dx:23px;--dy:26px\"/><circle class=\"mesa35-star\" cx=\"869.5\" cy=\"325.3\" r=\"3\" style=\"--delay:-12.32s;--dx:-24px;--dy:27px\"/><circle class=\"mesa35-star\" cx=\"887.1\" cy=\"628.0\" r=\"3\" style=\"--delay:-12.600000000000001s;--dx:25px;--dy:-28px\"/><circle class=\"mesa35-star\" cx=\"563.2\" cy=\"378.1\" r=\"3\" style=\"--delay:-12.88s;--dx:-26px;--dy:29px\"/><circle class=\"mesa35-star\" cx=\"1080.0\" cy=\"397.2\" r=\"3\" style=\"--delay:-13.160000000000002s;--dx:27px;--dy:30px\"/><circle class=\"mesa35-star\" cx=\"636.2\" cy=\"686.7\" r=\"3\" style=\"--delay:-13.440000000000001s;--dx:-28px;--dy:-15px\"/><circle class=\"mesa35-star\" cx=\"725.5\" cy=\"372.1\" r=\"6\" style=\"--delay:-13.72s;--dx:29px;--dy:16px\"/><circle class=\"mesa35-star\" cx=\"1114.7\" cy=\"535.7\" r=\"3\" style=\"--delay:-14.000000000000002s;--dx:-30px;--dy:17px\"/><circle class=\"mesa35-star\" cx=\"386.2\" cy=\"483.4\" r=\"3\" style=\"--delay:-14.280000000000001s;--dx:31px;--dy:-18px\"/><circle class=\"mesa35-star\" cx=\"1090.4\" cy=\"331.0\" r=\"3\" style=\"--delay:-14.560000000000002s;--dx:-32px;--dy:19px\"/><circle class=\"mesa35-star\" cx=\"817.5\" cy=\"667.9\" r=\"3\" style=\"--delay:-14.840000000000002s;--dx:33px;--dy:20px\"/><circle class=\"mesa35-star\" cx=\"442.0\" cy=\"301.2\" r=\"3\" style=\"--delay:-15.120000000000001s;--dx:-34px;--dy:-21px\"/><circle class=\"mesa35-star\" cx=\"999.7\" cy=\"478.1\" r=\"3\" style=\"--delay:-15.400000000000002s;--dx:35px;--dy:22px\"/><circle class=\"mesa35-star\" cx=\"621.9\" cy=\"525.5\" r=\"6\" style=\"--delay:-15.680000000000001s;--dx:-36px;--dy:23px\"/><circle class=\"mesa35-star\" cx=\"836.2\" cy=\"344.2\" r=\"3\" style=\"--delay:-15.96s;--dx:37px;--dy:-24px\"/><circle class=\"mesa35-star\" cx=\"966.2\" cy=\"587.7\" r=\"3\" style=\"--delay:-16.240000000000002s;--dx:-38px;--dy:25px\"/><circle class=\"mesa35-star\" cx=\"484.2\" cy=\"425.5\" r=\"3\" style=\"--delay:-16.520000000000003s;--dx:39px;--dy:26px\"/><circle class=\"mesa35-star\" cx=\"1108.9\" cy=\"364.9\" r=\"3\" style=\"--delay:-16.8s;--dx:-20px;--dy:-27px\"/><circle class=\"mesa35-star\" cx=\"680.9\" cy=\"683.8\" r=\"3\" style=\"--delay:-17.080000000000002s;--dx:21px;--dy:28px\"/><circle class=\"mesa35-star\" cx=\"626.9\" cy=\"231.2\" r=\"3\" style=\"--delay:-17.360000000000003s;--dx:-22px;--dy:29px\"/><circle class=\"mesa35-star\" cx=\"1212.4\" cy=\"502.1\" r=\"6\" style=\"--delay:-17.64s;--dx:23px;--dy:-30px\"/></g><g transform=\"translate(415 290) scale(.88)\">\n    <g filter=\"url(#shadow)\">\n      <use href=\"#doctor\" stroke=\"#b6cbdc\" stroke-width=\"36\"/>\n      <use class=\"mesa35-word-face\" href=\"#doctor\" stroke=\"url(#silver)\" stroke-width=\"26\"/>\n    </g>\n    <circle cx=\"685\" cy=\"153\" r=\"31\" fill=\"#00e9ff\" opacity=\".4\" filter=\"url(#glow)\"/>\n    <circle cx=\"685\" cy=\"153\" r=\"20\" fill=\"url(#cyan)\"/>\n    <g filter=\"url(#shadow)\">\n      <use href=\"#sv\" stroke=\"#2ad3e5\" stroke-opacity=\".65\" stroke-width=\"27\"/>\n      <use href=\"#sv\" stroke=\"url(#cyan)\" stroke-width=\"20\"/>\n    </g>\n    <g fill=\"none\" stroke-width=\"6\" opacity=\".6\" filter=\"url(#ray-glow)\">\n      <path d=\"M -20 393 H 55\" class=\"mesa36-ray\" stroke=\"url(#left-ray)\"/>\n      <path d=\"M 615 393 H 685\" class=\"mesa36-ray\" stroke=\"url(#right-ray)\"/>\n    </g>\n    <g fill=\"none\" stroke-width=\"2.6\">\n      <path d=\"M -20 393 H 55\" class=\"mesa36-ray\" stroke=\"url(#left-ray)\"/>\n      <path d=\"M 615 393 H 685\" class=\"mesa36-ray\" stroke=\"url(#right-ray)\"/>\n    </g>\n    <g class=\"mesa36-ray\" fill=\"#37e8f7\">\n      <g opacity=\".8\" filter=\"url(#ray-glow)\">\n        <circle cx=\"55\" cy=\"393\" r=\"7\"/>\n        <circle cx=\"615\" cy=\"393\" r=\"7\"/>\n      </g>\n      <circle cx=\"55\" cy=\"393\" r=\"4.3\"/>\n      <circle cx=\"615\" cy=\"393\" r=\"4.3\"/>\n    </g>\n    <text x=\"337\" y=\"408\" text-anchor=\"middle\" fill=\"#e7d9b7\" font-family=\"Segoe UI,Arial,sans-serif\" font-size=\"52\" font-weight=\"500\" letter-spacing=\"2.6\">MESA MONITOREO</text>\n  </g>\n</svg>\n","css":"\n.mesa35-logo{display:block;overflow:visible}\n.mesa35-trail,.dsv-brand .mesa35-trail{fill:none;stroke-linecap:round;stroke-dasharray:90 910;animation:mesa35-flow 7s linear infinite;transform:none!important;stroke-dashoffset:var(--phase,0)}\n.mesa35-halo{stroke:#19dffa;stroke-width:10;opacity:.22}.mesa35-core{stroke:#40efff;stroke-width:2.3;opacity:.8}.mesa35-head{stroke:#d8ffff;stroke-width:4;stroke-dasharray:1 999;opacity:.95}\n@keyframes mesa35-flow{from{stroke-dashoffset:var(--phase,0)}to{stroke-dashoffset:calc(var(--phase,0) - 1000)}}\n.mesa35-star{animation:mesa35-drift 5s ease-in-out infinite;animation-delay:var(--delay,0s);fill:#65edff;opacity:.6}\n@keyframes mesa35-drift{0%,100%{opacity:.12;transform:translate(0,0)}50%{opacity:.8;transform:translate(var(--dx,5px),var(--dy,-8px))}}\n.mesa35-beacon{animation:mesa35-beacon 3s ease-in-out infinite}@keyframes mesa35-beacon{0%,100%{opacity:.7}50%{opacity:1;filter:drop-shadow(0 0 6px #25e5ff)}}\n.mesa35-paused :is(.mesa35-trail,.mesa35-star,.mesa35-beacon){animation-play-state:paused!important}\nhtml.doctor-pearl.dsv-brand #login #dsv-login-hero .mesa35-logo{width:100%!important;height:100%!important;max-width:100%!important;max-height:100%!important;aspect-ratio:16/9!important;margin:0!important}\nhtml.doctor-pearl.dsv-brand #login:has(.dsv-login-busy) .mesa35-trail{animation-duration:1.4s}\nhtml.doctor-pearl.dsv-brand #login:has(.dsv-login-busy) .mesa35-beacon{animation-duration:1.1s}\nhtml.doctor-pearl.dsv-brand #dsv-header-brand .mesa35-logo{width:174px!important;height:52px!important}\nhtml.doctor-pearl.dsv-brand #dsv-sidebar-brand .mesa35-logo{width:min(100%,210px)!important;height:100px!important;margin:auto!important}\nhtml.doctor-pearl.dsv-brand :is(#session-restore,#dsv-splash) .mesa35-logo{width:100%!important;height:auto!important;max-height:45vh!important;aspect-ratio:16/9!important}\nhtml.doctor-pearl.dsv-brand.dsv-web-light-header:not(.dsv-dark):not(.theme-dark) #dsv-header-brand .mesa35-word-face{stroke:#175fce}\nhtml.doctor-pearl.dsv-brand.dsv-dark .mesa35-logo>rect{fill:#000!important}\n@media(min-width:901px){html.doctor-pearl.dsv-brand #login #dsv-login-hero .mesa35-logo{height:auto!important;max-width:650px!important;max-height:none!important}}\n@media(prefers-reduced-motion:reduce){.mesa35-trail,.mesa35-star,.mesa35-beacon{animation:none!important}}\n\n.mesa36-ray{animation:mesa36-glow 3.5s ease-in-out infinite}@keyframes mesa36-glow{0%,100%{opacity:.65}50%{opacity:1;filter:drop-shadow(0 0 3px #32e7ff)}}\n.mesa35-paused .mesa36-ray{animation-play-state:paused!important}\nhtml.doctor-pearl.dsv-brand #login:has(.dsv-login-busy) :is(.mesa35-star,.mesa36-ray){animation-duration:1s}\n@media(prefers-reduced-motion:reduce){.mesa36-ray{animation:none!important}}\n\n.mesa37-cosmos{transform-origin:800px 465px;animation:mesa37-cosmos 36s linear infinite}\n@keyframes mesa37-cosmos{to{transform:rotate(360deg)}}\n.mesa35-star{animation-duration:3s;fill:#80f3ff}\n.mesa35-paused .mesa37-cosmos{animation-play-state:paused!important}\nhtml.doctor-pearl.dsv-brand #login:has(.dsv-login-busy) .mesa37-cosmos{animation-duration:9s}\nhtml.doctor-pearl.dsv-brand #login:has(.dsv-login-busy) .mesa35-star{animation-duration:.85s}\n@media(prefers-reduced-motion:reduce){.mesa37-cosmos{animation:none!important}}\n\nhtml.doctor-pearl.dsv-brand :is(#dsv-login-hero,#dsv-splash,#session-restore),#doctor-first-frame18{background:radial-gradient(ellipse at 50% 46%,#1252b0 0%,#0b3f94 58%,#03276c 100%)!important}\n#doctor-first-frame18 .ff18-content,#doctor-first-frame18 .ff18-scene{background:transparent!important;border:0!important;box-shadow:none!important}\nhtml.doctor-pearl.dsv-brand.dsv-dark :is(#dsv-login-hero,#dsv-splash,#session-restore),html.theme-dark #doctor-first-frame18{background:#000!important}\n\nhtml.doctor-pearl.dsv-brand{--dsv-blue:#0b3f94;--dsv-brand-blue40:#0b3f94}\nhtml.doctor-pearl.dsv-brand body :is(.topbar,#sidebar,#apk-bottom-nav,.apk-bottom-nav,.mobile-tabbar,.dsv-bottom-nav){background:#0b3f94!important}\nhtml.doctor-pearl.dsv-brand body #app .main .topbar{background:#0b3f94!important;border-color:#0b3f94!important;color:#fff!important}\nhtml.doctor-pearl.dsv-brand body #app .main .topbar :is(button,a,.muted,.tiny){color:#fff!important}\nhtml.doctor-pearl.dsv-brand :is(#dsv-login-hero,#dsv-splash,#session-restore),#doctor-first-frame18{background:radial-gradient(ellipse 50% 42% at 50% 52%,#1252b0 0%,#0b3f94 100%)!important}\nhtml.doctor-pearl.dsv-brand #app #dsv-header-brand .mesa35-word-face{stroke:url(#mesa35-header-silver)!important}\nhtml.doctor-pearl.dsv-brand :is(#dsv-header-brand,#dsv-sidebar-brand) .mesa35-logo{overflow:hidden}\nhtml.doctor-pearl.dsv-brand :is(#dsv-header-brand,#dsv-sidebar-brand) .mesa37-cosmos{animation-duration:18s}\nhtml.doctor-pearl.dsv-brand :is(#dsv-header-brand,#dsv-sidebar-brand) .mesa35-star{r:5px;animation-duration:2.3s}\n@media(max-width:900px){html.doctor-pearl.dsv-brand #app #dsv-header-brand{display:flex!important;visibility:visible!important;align-items:center;flex:0 1 auto;min-width:0}}\n@keyframes mesa40-beacon{0%,100%{opacity:.5;transform:scale(.85)}50%{opacity:1;transform:scale(1.12)}}\n.mesa35-beacon{transform-box:fill-box;transform-origin:center;animation:mesa40-beacon 2s ease-in-out infinite}\n@media(prefers-reduced-motion:reduce){.mesa35-beacon{animation:none!important}}\nhtml.doctor-pearl.dsv-brand.dsv-dark body :is(.topbar,#sidebar,#apk-bottom-nav,.apk-bottom-nav,.mobile-tabbar,.dsv-bottom-nav){background:#000!important}\nhtml.doctor-pearl.dsv-brand.dsv-dark body #app .main .topbar{background:#000!important;border-color:#222!important}\n","motion":""};
 const style=document.createElement('style');style.id='mesa35-style';style.textContent=assets.css;document.head.append(style);
 const cache=new Map();
 function logo(kind){
  if(cache.has(kind))return cache.get(kind);
  const compact=['header','sidebar'].includes(kind),prefix='mesa35-'+kind+'-';
  let svg=assets.template.replace('viewBox="0 0 1600 1000"','viewBox="'+(compact?'390 300 825 405':'240 150 1120 630')+'" preserveAspectRatio="xMidYMid meet" data-logo-mesa35="'+kind+'" class="'+(kind==='first'?'ff18-scene ':'dsv-scene ')+'mesa35-logo"');
  svg=svg.replace('<rect width="1600" height="1000" filter="url(#grain)" opacity=".035"/>','');
  if(compact)svg=svg.replace('<rect width="1600" height="1000" fill="url(#background)"/>','').replace(/<ellipse cx="790"[^>]*\/>/,'');
  else svg=svg.replace('</svg>',assets.motion+'</svg>');
  svg=svg.replace('<circle cx="685" cy="153" r="20"','<circle class="mesa35-beacon" cx="685" cy="153" r="20"');
  svg=svg.replace(/id="([^"]+)"/g,(_,id)=>'id="'+prefix+id+'"').replace(/url\(#([^)]+)\)/g,(_,id)=>'url(#'+prefix+id+')').replace(/href="#([^"]+)"/g,(_,id)=>'href="#'+prefix+id+'"').replace('aria-labelledby="title description"','aria-labelledby="'+prefix+'title '+prefix+'description"');
  cache.set(kind,svg);return svg;
 }
 const observed=new WeakSet();
 const observer=typeof IntersectionObserver==='function'?new IntersectionObserver(()=>schedule()):null;
 const changes=typeof MutationObserver==='function'?new MutationObserver(()=>schedule()):null;
 const watch=node=>{if(!node||observed.has(node))return;observed.add(node);observer?.observe(node);changes?.observe(node,{attributes:true,attributeFilter:['class','style','hidden']});};
 const places=[['dsv-login-hero','hero',':scope>svg'],['dsv-header-brand','header',':scope>svg'],['dsv-sidebar-brand','sidebar',':scope>svg'],['dsv-splash','splash','.dsv-splash-logo>svg'],['session-restore','restore','.dsv-restore-logo>svg'],['doctor-first-frame18','first','.ff18-scene']];
 function sync(){
  const root=document.documentElement,dark=root.classList.contains('theme-dark')||root.classList.contains('dsv-dark')||document.body?.classList.contains('hub-dark');
  let meta=document.querySelector('meta[name="theme-color"]');if(!meta){meta=document.createElement('meta');meta.name='theme-color';document.head.append(meta);}const color=dark?'#000000':'#0b3f94';if(meta.content!==color)meta.content=color;
  for(const[id,kind,selector]of places){const host=document.getElementById(id);if(!host)continue;watch(host);const current=host.querySelector(selector);if(current&&!current.hasAttribute('data-logo-mesa35')){const holder=document.createElement('template');holder.innerHTML=logo(kind);current.replaceWith(holder.content.firstElementChild);}
   const visible=!document.hidden&&host.getClientRects().length>0;host.classList.toggle('mesa35-paused',!visible);
  }
 }
 let pending=false;const schedule=()=>{if(pending)return;pending=true;requestAnimationFrame(()=>{pending=false;sync();});};
 if(window.DoctorSVBrand){const previous=window.DoctorSVBrand.sync;window.DoctorSVBrand.sync=function(...args){const result=previous.apply(this,args);sync();return result;};}
 if(typeof render==='function'){const previous=render;render=function(...args){const result=previous(...args);sync();return result;};}
 if(typeof logoutUI==='function'){const previous=logoutUI;logoutUI=function(...args){const result=previous(...args);sync();return result;};}
 document.addEventListener('visibilitychange',schedule);window.addEventListener('resize',schedule,{passive:true});
 document.addEventListener('click',event=>{if(event.target.closest('#menu-toggle,#menu-shade'))schedule();},true);
 [document.documentElement,document.body,document.getElementById('login'),document.getElementById('app')].forEach(watch);
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',schedule,{once:true});sync();schedule();
})();

/* Shared navigation palette. Must run even when Android has already installed mesa35-style. */
(()=>{
 const css=`
html.doctor-pearl.dsv-brand body #app #sidebar,
html.doctor-pearl.dsv-brand body #doctor-field-tabs,
html.doctor-pearl.dsv-brand body #app .main .topbar{
 background:#0b3f94!important;background-image:none!important;color:#fff!important;
}
html.doctor-pearl.dsv-brand.dsv-dark body #app #sidebar,
html.doctor-pearl.dsv-brand.dsv-dark body #doctor-field-tabs,
html.doctor-pearl.dsv-brand.dsv-dark body #app .main .topbar{
 background:#000!important;background-image:none!important;
}
`;
 let style=document.getElementById('doctor-menu-blue41');
 if(!style){style=document.createElement('style');style.id='doctor-menu-blue41';document.head.append(style);}
 if(style.textContent!==css)style.textContent=css;
})();

// Reconcile only permission entries affected by the missing acknowledgement defect. Keep their original request IDs.
(()=>{
 if(typeof directPending!=='function'||typeof directStore!=='function')return;
 const pendingBefore=directPending;
 directPending=async function(...args){
  const entries=await pendingBefore(...args);
  for(const entry of entries){
   if(entry.action!=='permission'||entry.cancelRequested||entry.owner!==state?.user?.id||
      !/Respuesta Android incompleta: falta el resultado/i.test(String(entry.error||'')))continue;
   entry.blocked=false;entry.nextAttempt=0;entry.error='';entry.status='Pendiente de confirmación';await directStore('put',entry);
  }
  return entries;
 };
 if(state?.user&&!state.user.mustChangePassword&&typeof directFlush==='function')void directFlush();
})();

// Reintentar una sola vez certificados conservados por la validación de horas en permisos por días.
(()=>{
 const beforeMedicalRetry=directPending;
 directPending=async function(...args){
  const entries=await beforeMedicalRetry(...args);
  for(const entry of entries){
   if(entry.action!=='permission'||entry.cancelRequested||entry.owner!==state?.user?.id||entry.medicalDaysRetry81||
      !/Revisa el tipo, las fechas y las horas del permiso\./.test(String(entry.error||''))||
      !/ENFERMEDAD|certificaci[oó]n m[eé]dica/i.test(String(entry.data?.type||'')))continue;
   entry.medicalDaysRetry81=true;entry.blocked=false;entry.nextAttempt=0;entry.error='';entry.status='Pendiente de confirmación';
   await directStore('put',entry);
  }
  return entries;
 };
})();


(()=>{const before=managementRequest;managementRequest=function(action,data={}){if(action==="managementNotifications"&&(!state?.user||state.user.mustChangePassword))return Promise.resolve({pendientes:0,rows:[]});return before(action,data);};})();



document.addEventListener('input',event=>{const form=event.target.closest('#user-form');if(form&&event.target.name==='personalId')updatePersonalIdInput(form);});


// A notification must belong to this authenticated account before display or navigation.
function ownNotification46(n){return !!state?.user&&n?.destinatario_id===state.user.employeeId&&n?.cuenta_destinataria===state.user.id;}
const notificationRequest46Before=managementRequest;
managementRequest=async function(action,data={}){const session=token,result=await notificationRequest46Before(action,data);if(action!=='managementNotifications')return result;if(session!==token)return {pendientes:0,rows:[]};const rows=(result?.rows||[]).filter(ownNotification46);return {...result,rows,pendientes:rows.filter(n=>!n.leido_en).length};};
const notificationAlert46Before=dsvNoticeAlert;
dsvNoticeAlert=function(notices=[]){const own=notices.filter(ownNotification46);if(own.length)return notificationAlert46Before(own);};
let notificationOpen46=0;
const incidentApi46Before=api;
api=async function(action,data={}){const session=token,result=await incidentApi46Before(action,data);if(action!=='incidentDetail')return result;if(session!==token)throw Error('La sesión cambió. Abre la incidencia nuevamente.');if(String(result?.incident?.ID)!==String(data.id))throw Error('El detalle recibido no corresponde a esta incidencia. Vuelve a abrirla.');return {...result,messages:(result.messages||[]).filter(m=>String(m.Incidencia_ID)===String(data.id))};};
async function openNotification46(item){
 if(!ownNotification46(item))return;
 const session=token,seq=++notificationOpen46,role=state.user.accessRole||state.user.role;
 try{
  if(item.tipo==='PERMISO'){
   view=['admin','monitoreo'].includes(role)?'hubPermits':'permisos';permitShowAnalytics=false;render();
   if(['admin','monitoreo','supervisor'].includes(role)){
    const result=await managementRequest('permissionQueue',{query:item.referencia}),row=(result.rows||[]).find(r=>r.folio===item.referencia);
    if(session!==token||seq!==notificationOpen46)return;if(!row)throw Error('El permiso no está disponible para tu usuario.');permitQueueRows.set(row.folio,row);
    showModal(row.folio,'<h3>'+esc(row.nombre)+'</h3><p>'+esc(row.tipo_nombre)+' · '+esc(row.desde)+' a '+esc(row.hasta)+'</p><p>'+badge(row.estado)+'</p><p>'+permitComment47(row.observaciones)+'</p><div class="permit-queue-actions">'+permitActionButtons(row)+'</div>');
   }else await detail('Permisos_RRHH',item.referencia);
  }else if(item.tipo==='CIERRE'&&String(item.referencia).startsWith('AUT-')){view='jornada';render();toast(item.titulo||'Cierre anticipado autorizado');}else if(item.tipo==='CIERRE'){
   if(!['admin','monitoreo'].includes(role))throw Error('La solicitud de cierre corresponde a Admin y Monitoreo.');view='v30Closures';render();
  }else if(['ACTUALIZACION','ESCALAMIENTO','RESOLUCION'].includes(item.tipo)){
   view=item.tipo==='ESCALAMIENTO'?'escalados':'incidencias';render();await openIncident(item.referencia);
   if(incidentDetail?.incident?.ID!==item.referencia)throw Error('No se pudo abrir la incidencia solicitada.');
  }else throw Error('Tipo de notificación no reconocido.');
  if(session===token&&seq===notificationOpen46){await loadManagementBell('leer',item);return true;}
  return false;
 }catch(error){if(session===token)toast(error.message,true);return false;}
}
const consumeNotification46Before=window.doctorConsumeIncident;
window.doctorConsumeIncident=async function(){
 if(!state?.user||!token||state.user.mustChangePassword)return;
 let pending;try{pending=JSON.parse(window.DoctorAndroid?.pendingIncident?.()||'{}');}catch(_){return;}
 if(!/^(PER-|CIE-)/.test(String(pending.id||'')))return consumeNotification46Before?.();
 if(pending.recipient!==state.user.id){window.DoctorAndroid.clearIncident();return;}
 const result=await managementRequest('managementNotifications',{op:'listar'}),item=result.rows.find(n=>n.referencia===pending.id);
 if(item&&await openNotification46(item))window.DoctorAndroid.clearIncident();
};


function permitComment47(value){return '<strong>Comentario de la solicitud</strong><span style="display:block;white-space:pre-wrap;overflow-wrap:anywhere">'+esc(String(value||'').trim()||'No se registró un comentario en esta solicitud.')+'</span>';}


function permitDuration48(hours){const n=Number(hours);if(!Number.isFinite(n))return 'Sin dato';const m=Math.round(n*60);return Math.floor(m/60)+' h '+String(m%60).padStart(2,'0')+' min';}
function permitSchedule48(form){const e=form?.elements;if(!e?.startTime||!e.endTime)return null;const start=e.startTime.value,end=e.endTime.value;if(!/^\d{2}:\d{2}$/.test(start)||!/^\d{2}:\d{2}$/.test(end))return null;const minutes=t=>Number(t.slice(0,2))*60+Number(t.slice(3));const h=(minutes(end)-minutes(start))/60,days=(Date.parse(e.endDate.value+'T00:00:00Z')-Date.parse(e.startDate.value+'T00:00:00Z'))/86400000+1;if(h<=0||!Number.isFinite(days)||days<1)return null;return {daily:h,days,total:h*days};}
function permitTotal48(form){const x=permitSchedule48(form);let box=form.querySelector('[data-permit-total48]');if(!box){box=document.createElement('p');box.dataset.permitTotal48='1';box.setAttribute('role','status');(form.querySelector('#leave-preview')||form).before(box);}const text=x?'Total del horario solicitado: '+permitDuration48(x.total)+' · '+x.days+' día(s)':'Selecciona fechas y un horario de fin posterior al inicio.';if(box.textContent!==text)box.textContent=text;const input=form.elements.hoursPerDay;if(input&&x){input.value=String(x.daily);input.readOnly=true;input.setAttribute('aria-label','Horas por día calculadas según el horario');}return x;}
const permitPreview48Before=leaveUpdatePreview;
leaveUpdatePreview=async function(form,...args){permitTotal48(form);return permitPreview48Before(form,...args);};
window.addEventListener('input',event=>{const form=event.target.closest('#permission-form');if(form&&['startTime','endTime','startDate','endDate','type'].includes(event.target.name))permitTotal48(form);},true);
window.addEventListener('change',event=>{const form=event.target.closest('#permission-form');if(form&&['startTime','endTime','startDate','endDate','type'].includes(event.target.name)){permitTotal48(form);clearTimeout(leavePreviewTimer);leavePreviewTimer=setTimeout(()=>leaveUpdatePreview(form),120);}},true);
function permitDetailHtml48(r){
 const unit=r.unidad==='HORAS'?'horas':r.unidad==='DIAS'?'días':'eventos',who=r.resuelto_nombre||r.resuelto_por||'',decision=r.estado==='APROBADO'?'Aprobado por':r.estado==='PREAPROBADO'?'Preaprobado por':String(r.estado).startsWith('RECHAZADO')?'Rechazado por':'Revisión';
 return '<section data-permit-detail48><h3>'+esc(r.nombre||'')+'</h3><p>'+esc(r.tipo_nombre||'')+'</p><p>'+badge(r.estado)+'</p><p>'+esc(r.desde)+' '+esc(r.hora_inicio||'')+' → '+esc(r.hasta)+' '+esc(r.hora_fin||'')+'</p><p><strong>Total solicitado: '+esc(permitDuration48(r.total_horas))+'</strong> · '+esc(r.cantidad)+' '+unit+'</p>'+((Number(r.horas_horario)!==Number(r.total_horas))?'<p>Horario registrado: '+esc(permitDuration48(r.horas_horario))+'</p>':'')+'<p>'+permitComment47(r.observaciones)+'</p>'+(who?'<p><strong>'+decision+':</strong> '+esc(who)+' · '+esc(pretty(r.resuelto_rol||''))+'<br>'+esc(fmt(r.resuelto_en))+'</p>':'<p>Pendiente de revisión.</p>')+(r.motivo_resolucion?'<p><strong>Comentario de revisión</strong><br>'+esc(r.motivo_resolucion)+'</p>':'')+'<section><h3>Saldo disponible de este permiso</h3>'+((r.saldos||[]).map(b=>'<p><strong>'+esc(b.periodo)+'</strong><br>Cupo: '+(b.cupo==null?'Sin cupo numérico configurado':esc(b.cupo)+' '+unit)+'<br>Aprobado: '+esc(b.aprobado)+' · Reservado: '+esc(b.reservado)+'<br><strong>Disponible: '+(b.disponible==null?'Sin cupo numérico configurado':esc(b.disponible)+' '+unit)+'</strong></p>').join('')||'<p>No hay consumo registrado para calcular el saldo de este permiso.</p>')+'</section><div class="permit-queue-actions">'+permitActionButtons(r)+'</div></section>';
}
function permitLegacy48(r){const start=String(r.Fecha_Inicio||'').slice(0,10),end=String(r.Fecha_Fin||'').slice(0,10),form={elements:{startDate:{value:start},endDate:{value:end},startTime:{value:r.Hora_Inicio||'08:00'},endTime:{value:r.Hora_Fin||'16:00'}}},hours=permitSchedule48(form)?.total;return {folio:r.Folio,nombre:r.Empleado,tipo_nombre:r.Tipo_Permiso,desde:start,hasta:end,hora_inicio:r.Hora_Inicio,hora_fin:r.Hora_Fin,cantidad:r.Total_Tiempo,unidad:r.Unidad,estado:r.Estado,observaciones:r.Observaciones,motivo_resolucion:r.Motivo_Resolucion,total_horas:r.Unidad==='HORAS'?r.Total_Tiempo:hours,horas_horario:hours,resuelto_por:r.Resuelto_Por,resuelto_nombre:r.Resuelto_Nombre||r.Revisor_Origen||r.Resuelto_Por,resuelto_rol:r.Resuelto_Rol,resuelto_en:r.Resuelto_En,acciones:[],saldos:[]};}
async function openPermitDetail48(folio){const session=token;showModal(folio,'<p role="status">Cargando permiso, saldo y revisión…</p>');const revision=modalRevision;try{let r;if(['admin','monitoreo','supervisor'].includes(permitManagementRole())){try{r=await managementRequest('permissionQueue',{accion:'detalle',folio});}catch(error){r=permitLegacy48(await api('detail',{table:'Permisos_RRHH',id:folio}));}}else r=permitLegacy48(await api('detail',{table:'Permisos_RRHH',id:folio}));if(session!==token||revision!==modalRevision)return false;permitQueueRows.set(folio,r);showModal(folio,permitDetailHtml48(r));return true;}catch(error){if(session===token&&revision===modalRevision)showModal(folio,'<p role="alert">'+esc(error.message)+'</p>');return false;}}
// Use one complete detail for row clicks, generic detail buttons and notification taps.
const permitDetail48Before=detail;
detail=async function(table,id,...args){if(table==='Permisos_RRHH')return openPermitDetail48(id);return permitDetail48Before(table,id,...args);};
window.addEventListener('click',event=>{const button=event.target.closest('[data-permit-detail]');if(!button)return;event.preventDefault();event.stopImmediatePropagation();void openPermitDetail48(button.dataset.permitDetail);},true);
const permitNotice48Before=openNotification46;
openNotification46=async function(item){if(item?.tipo!=='PERMISO'||!ownNotification46(item))return permitNotice48Before(item);view=['admin','monitoreo'].includes(permitManagementRole())?'hubPermits':'permisos';render();if(await openPermitDetail48(item.referencia)){await loadManagementBell('leer',item);return true;}return false;};
const permitList48Before=loadPermitManagement;
loadPermitManagement=async function(...args){const result=await permitList48Before(...args);for(const button of document.querySelectorAll('#permit-management-result [data-permit-detail]')){const r=permitQueueRows.get(button.dataset.permitDetail),tr=button.closest('tr');if(!r||!tr||tr.querySelector('[data-permit-list48]'))continue;const form={elements:{startDate:{value:r.desde},endDate:{value:r.hasta},startTime:{value:r.hora_inicio||'08:00'},endTime:{value:r.hora_fin||'16:00'}}},total=r.unidad==='HORAS'?r.cantidad:permitSchedule48(form)?.total;const label=document.createElement('small');label.dataset.permitList48='1';label.textContent='Total: '+permitDuration48(total);tr.cells[3]?.append(label);if(r.resuelto_por){const who=document.createElement('small');who.textContent=(r.estado==='PREAPROBADO'?'Preaprobado por ':r.estado==='APROBADO'?'Aprobado por ':'Revisado por ')+(r.resuelto_nombre||r.resuelto_por)+' · '+fmt(r.resuelto_en);tr.cells[4]?.append(who);}}return result;};


// Paint the total as soon as the form exists, even if an older bundled opener holds the preview callback.
(()=>{let pending=false;const paint=()=>{pending=false;const f=document.getElementById('permission-form');if(f&&f.querySelector('#leave-preview'))permitTotal48(f);};new MutationObserver(()=>{if(!pending){pending=true;requestAnimationFrame(paint);}}).observe(document.getElementById('modal-body'),{childList:true,subtree:true});})();


// Carga50: compartir lecturas simultáneas por sesión; nunca memorizar escrituras.
(()=>{
 const cache=new Map(),pending=new Map(),ttl={boot:15000,routeVersion:30000,incidentAlerts:10000,managementNotifications:15000};
 const signature=(action,data)=>String(token)+'|'+action+'|'+JSON.stringify(data||{});
 const refreshBefore=uiLiveInvalidate;uiLiveInvalidate=function(scope){cache.clear();return refreshBefore(scope);};
 const requestBefore=managementRequest;
 managementRequest=function(action,data={}){
  const duration=ttl[action],read=duration&&(action!=='managementNotifications'||!data.op||data.op==='listar');
  if(!read){if(!['hubOverview','hubMonitor','hubMap','hubTrack','incidentDetail','resumenJornadas','attendanceDay','permissionQueue','operaciones'].includes(action))cache.clear();return requestBefore(action,data);}
  const key=signature(action,data),old=cache.get(key);if(old&&Date.now()<old.until)return Promise.resolve(structuredClone(old.value));
  if(pending.has(key))return pending.get(key).then(structuredClone);
  const session=token,started=Date.now();const task=Promise.resolve().then(()=>requestBefore(action,data)).then(value=>{if(session===token)cache.set(key,{value:structuredClone(value),until:started+duration});return value;}).finally(()=>pending.delete(key));
  pending.set(key,task);return task.then(structuredClone);
 };
 const rpcBefore=window.doctorManagementRpc,bootPending=new Map();
 window.doctorManagementRpc=function(method,...args){
  if(method!=='api'||!['boot','routeVersion'].includes(args[1]))return rpcBefore(method,...args);
  const key=String(args[0])+'|'+args[1]+'|'+JSON.stringify(args[2]||{});if(bootPending.has(key))return bootPending.get(key).then(structuredClone);
  const task=Promise.resolve().then(()=>rpcBefore(method,...args)).finally(()=>bootPending.delete(key));bootPending.set(key,task);return task.then(structuredClone);
 };
})();

// Estado propio de tracking: no vuelve a descargar catálogos, permisos ni historial.
async function refreshFieldStatus51(session,which){
 const data=await qaGeoRequest('estado');if(session!==token||which!==view||data.fecha!==state.today)return;
 const j=data.jornada,t=data.tracking;
 const step=!j?.inicio?0:!j.inicio_almuerzo?1:!j.fin_almuerzo?2:!j.fin?3:4;
 const track=t?{ID:'v2:'+t.id,Empleado_ID:t.personal_id,Inicio:t.inicio,Fin:t.fin,Dispositivo_ID:t.dispositivo_id,Estado:'ACTIVO'}:null;
 const signature=(mark,tr)=>JSON.stringify([mark?.Inicio_Jornada,mark?.Inicio_Almuerzo,mark?.Fin_Almuerzo,mark?.Salida].map(v=>v?Date.parse(v):null).concat(tr?.ID||null));
 const jornada=j?{...(state.jornada||{}),ID:String(j.id),Fecha:j.fecha,Empleado_ID:j.personal_id,Inicio_Jornada:j.inicio,Inicio_Almuerzo:j.inicio_almuerzo,Fin_Almuerzo:j.fin_almuerzo,Salida:j.fin}:null;
 if(signature(state.jornada,state.track)===signature(jornada,track))return;
 state={...state,jornada,track,step};render();
}




const renderBeforeBranchVisits=render;
render=function(...args){
 const result=renderBeforeBranchVisits(...args);
 if(!window.DoctorAPK&&!window.DoctorAndroid&&view==='hubTrack'&&['admin','monitoreo'].includes(state?.user?.accessRole||state?.user?.role)){
  const anchor=document.getElementById('hub-status');
  if(anchor&&!document.getElementById('branch-visits')){
   anchor.insertAdjacentHTML('beforebegin',hubCard('Visitas por sucursal','<form id="branch-visits" class="row"><label>Sucursal<input name="branch" list="branch-visit-options" placeholder="Busca por nombre o código" autocomplete="off" required></label><datalist id="branch-visit-options"></datalist><label>Fecha<input type="date" name="date" required value="'+esc(state.today)+'"></label><button type="submit">Consultar</button></form><div id="branch-visit-results" aria-live="polite"></div>'));
   const options=document.getElementById('branch-visit-options');
   for(const branch of state.branches||[]){
    const id=String(branch.key||'').split(':').pop();
    if(!id)continue;
    const option=document.createElement('option');
    option.value=[branch.Nombre,branch.zone||branch.Departamento,branch.Codigo||id].filter(Boolean).join(' · ');
    option.dataset.id=id;
    options.append(option);
   }
  }
 }
 return result;
};
document.addEventListener('submit',async event=>{
 const form=event.target;
 if(form.id!=='branch-visits')return;
 event.preventDefault();
 const results=document.getElementById('branch-visit-results');
 const field=form.elements.branch,date=form.elements.date.value,session=token;
 const option=Array.from(field.list.options).find(item=>item.value===field.value);
 if(!option){results.textContent='Selecciona una sucursal de la lista.';field.focus();return;}
 const button=form.querySelector('button');
 button.disabled=true;
 results.textContent='Consultando visitas…';
 try{
  const rows=await api('branchVisitMarks',{branchId:option.dataset.id,date});
  if(!form.isConnected||session!==token)return;
  results.innerHTML=rows.length?hubTable(['Código','Nombre','Rol','Hora de marcación'],rows.map(row=>'<tr><td>'+esc(row.codigo)+'</td><td>'+esc(row.nombre)+'</td><td>'+(row.rol==='supervisor'?'Supervisor':'Visitador')+'</td><td>'+esc(row.hora)+'</td></tr>')):'<p>No hay visitas marcadas para esta sucursal en la fecha seleccionada.</p>';
 }catch(error){
  if(form.isConnected&&session===token)results.textContent=error.message||'No se pudieron consultar las visitas. Intenta de nuevo.';
 }finally{button.disabled=false;}
});
