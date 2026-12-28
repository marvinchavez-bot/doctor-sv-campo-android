(() => {
'use strict';
const catalogQuestions=[{"id":"f1_hora_llegada","form":"F1","servicio":"TODOS","label":"Hora de llegada del equipo","tipo":"time","opciones":"","req":"SI","ayuda":""},{"id":"f1_hora_oficial","form":"F1","servicio":"TODOS","label":"Hora oficial de apertura (catálogo)","tipo":"time","opciones":"","req":"SI","ayuda":""},{"id":"f1_hora_real","form":"F1","servicio":"TODOS","label":"Hora real de apertura al público","tipo":"time","opciones":"","req":"SI","ayuda":"Observada en la puerta, no preguntada."},{"id":"f1_abrio_tiempo","form":"F1","servicio":"TODOS","label":"¿Abrió a tiempo?","tipo":"select","opciones":"Sí|Retraso de 1–15 min|Retraso de más de 15 min|No abrió","req":"SI","ayuda":""},{"id":"f1_personal_pres","form":"F1","servicio":"TODOS","label":"Personal presente a la apertura","tipo":"number","opciones":"","req":"SI","ayuda":"Solo cantidad."},{"id":"f1_personal_turno","form":"F1","servicio":"TODOS","label":"¿El personal corresponde al turno?","tipo":"select","opciones":"Completo|Incompleto|No sé","req":"SI","ayuda":""},{"id":"f1_contacto","form":"F1","servicio":"TODOS","label":"Persona del aliado que nos recibe (nombre y cargo)","tipo":"text","opciones":"","req":"SI","ayuda":""},{"id":"f1_receptividad","form":"F1","servicio":"TODOS","label":"Receptividad del aliado (1 = muy mal · 5 = excelente)","tipo":"select","opciones":"1 - Obstaculiza|2 - Poco receptivo|3 - Neutral|4 - Colaborador|5 - Colabora y acuerda acciones","req":"SI","ayuda":""},{"id":"f1_apoyo","form":"F1","servicio":"TODOS","label":"¿Pudo acceder al apoyo operativo del aliado?","tipo":"select","opciones":"Sí|Parcial|No","req":"SI","ayuda":""},{"id":"f1_sistema","form":"F1","servicio":"TODOS","label":"Sistema funcionando a la apertura (LIS / portal / agenda)","tipo":"select","opciones":"Sí|Con fallas|No funciona|No aplica","req":"SI","ayuda":""},{"id":"f1_notas","form":"F1","servicio":"TODOS","label":"Notas de apertura","tipo":"textarea","opciones":"","req":"NO","ayuda":""},{"id":"f2_franja","form":"F2","servicio":"TODOS","label":"Franja horaria","tipo":"select","opciones":"5:00–5:30|5:30–6:00|6:00–6:30|6:30–7:00|7:00–7:30|7:30–8:00|8:00–8:30|8:30–9:00|9:00–9:30|9:30–10:00|10:00–10:30|10:30–11:00|11:00–11:30|11:30–12:00|12:00–12:30|12:30–13:00|13:00–13:30|13:30–14:00|14:00–14:30|14:30–15:00|15:00–15:30|15:30–16:00|16:00–16:30|16:30–17:00|17:00–17:30|17:30–18:00|18:00–18:30|18:30–19:00|19:00–19:30|19:30–20:00","req":"SI","ayuda":""},{"id":"f2_llegaron","form":"F2","servicio":"TODOS","label":"Pacientes que llegaron en la hora","tipo":"number","opciones":"","req":"SI","ayuda":"Farmacia: clientes que llegaron al mostrador."},{"id":"f2_fila00","form":"F2","servicio":"TODOS","label":"Personas en fila a los :00","tipo":"number","opciones":"","req":"SI","ayuda":""},{"id":"f2_fila30","form":"F2","servicio":"TODOS","label":"Personas en fila a los :30","tipo":"number","opciones":"","req":"SI","ayuda":""},{"id":"f2_espera","form":"F2","servicio":"TODOS","label":"Espera medida a 3 pacientes consecutivos (promedio, min)","tipo":"number","opciones":"","req":"SI","ayuda":"Desde que llega hasta que lo atienden. Sin nombres."},{"id":"f2_fifo","form":"F2","servicio":"TODOS","label":"¿Se respetó el orden de llegada (FIFO)?","tipo":"select","opciones":"Sí|No|No aplica (cita con hora)","req":"SI","ayuda":""},{"id":"f2_sincupo","form":"F2","servicio":"TODOS","label":"\"No hay cupo\" o reprogramados","tipo":"number","opciones":"","req":"SI","ayuda":"Según informe el front."},{"id":"f2_sefueron","form":"F2","servicio":"TODOS","label":"Se fueron sin ser atendidos","tipo":"number","opciones":"","req":"SI","ayuda":""},{"id":"f2_trato_dif","form":"F2","servicio":"TODOS","label":"Pacientes DoctorSV con trato distinto al de otros","tipo":"select","opciones":"No|Sí (explicar en notas)|No pude observarlo","req":"SI","ayuda":""},{"id":"f2_quejas","form":"F2","servicio":"TODOS","label":"Quejas o reclamos expresados en la hora","tipo":"number","opciones":"","req":"SI","ayuda":"Solo cantidad; el detalle va en F3."},{"id":"f2_personal","form":"F2","servicio":"TODOS","label":"Personal atendiendo en la hora","tipo":"number","opciones":"","req":"SI","ayuda":""},{"id":"f2_notas","form":"F2","servicio":"TODOS","label":"Notas de la franja","tipo":"textarea","opciones":"","req":"NO","ayuda":""},{"id":"f3_hora_cierre","form":"F3","servicio":"TODOS","label":"Hora real de cierre","tipo":"time","opciones":"","req":"SI","ayuda":""},{"id":"f3_citados_no","form":"F3","servicio":"TODOS","label":"Citados que no llegaron","tipo":"number","opciones":"","req":"SI","ayuda":"Si no aplica, colocar 0."},{"id":"f3_espera_dia","form":"F3","servicio":"TODOS","label":"Espera promedio del día (minutos)","tipo":"number","opciones":"","req":"SI","ayuda":""},{"id":"f3_lab_muestras","form":"F3","servicio":"Laboratorio","label":"Muestras tomadas hoy (aproximado)","tipo":"number","opciones":"","req":"SI","ayuda":""},{"id":"f3_lab_lis","form":"F3","servicio":"Laboratorio","label":"Muestras del día anterior con resultado ya cargado en el LIS","tipo":"select","opciones":"Todas|Algunas|Ninguna|El LIS no está en uso","req":"SI","ayuda":""},{"id":"f3_lab_atrasados","form":"F3","servicio":"Laboratorio","label":"Resultados atrasados más de lo ofrecido (cantidad)","tipo":"number","opciones":"","req":"SI","ayuda":""},{"id":"f3_lab_sla","form":"F3","servicio":"Laboratorio","label":"Órdenes fuera de SLA vistas","tipo":"number","opciones":"","req":"SI","ayuda":""},{"id":"f3_lab_digitacion","form":"F3","servicio":"Laboratorio","label":"¿Se revisa el resultado antes de entregarlo (digitación)?","tipo":"select","opciones":"Sí, siempre|A veces|No","req":"SI","ayuda":""},{"id":"f3_lab_trato","form":"F3","servicio":"Laboratorio","label":"Trato en recepción y toma de muestra (1 a 5)","tipo":"select","opciones":"5 - Excelente|4 - Bueno|3 - Regular|2 - Malo|1 - Muy mal","req":"SI","ayuda":""},{"id":"f3_lab_bioseg","form":"F3","servicio":"Laboratorio","label":"Rotulación, identificación del paciente y bioseguridad","tipo":"select","opciones":"Cumple|Cumple parcial|No cumple","req":"SI","ayuda":""},{"id":"f3_img_estudios","form":"F3","servicio":"Imágenes","label":"Estudios realizados hoy","tipo":"number","opciones":"","req":"SI","ayuda":""},{"id":"f3_img_agenda","form":"F3","servicio":"Imágenes","label":"Citados en agenda vs capacidad del radiólogo","tipo":"select","opciones":"Cuadra|Sobrecitado|Subutilizado","req":"SI","ayuda":""},{"id":"f3_img_horario","form":"F3","servicio":"Imágenes","label":"Radiólogo/médico: hora de llegada y salida (ej. 8:05–12:00)","tipo":"text","opciones":"","req":"SI","ayuda":""},{"id":"f3_img_fuera","form":"F3","servicio":"Imágenes","label":"Pacientes con cita atendidos fuera de hora (más de 30 min)","tipo":"number","opciones":"","req":"SI","ayuda":""},{"id":"f3_img_informes","form":"F3","servicio":"Imágenes","label":"Informes entregados el mismo día / pendientes (ej. 12 / 3)","tipo":"text","opciones":"","req":"SI","ayuda":""},{"id":"f3_img_sinres","form":"F3","servicio":"Imágenes","label":"Pacientes que reportan no haber recibido su resultado","tipo":"number","opciones":"","req":"SI","ayuda":""},{"id":"f3_img_equipo","form":"F3","servicio":"Imágenes","label":"Equipo operativo","tipo":"select","opciones":"Sí|Con fallas|No","req":"SI","ayuda":""},{"id":"f3_proc_atenciones","form":"F3","servicio":"Procedimientos","label":"Atenciones realizadas hoy (ECG, ecocardiograma, Holter y demás)","tipo":"number","opciones":"","req":"SI","ayuda":""},{"id":"f3_proc_catalogo","form":"F3","servicio":"Procedimientos","label":"¿Hay servicios del catálogo que NO realiza?","tipo":"select","opciones":"No|Sí (anotar cuáles en la descripción)","req":"SI","ayuda":""},{"id":"f3_proc_medico","form":"F3","servicio":"Procedimientos","label":"Médico o técnico presente según agenda","tipo":"select","opciones":"Sí|Parcial|No","req":"SI","ayuda":""},{"id":"f3_proc_resultados","form":"F3","servicio":"Procedimientos","label":"Resultados entregados a tiempo","tipo":"select","opciones":"Sí|Algunos atrasados|No","req":"SI","ayuda":""},{"id":"f3_proc_cupos","form":"F3","servicio":"Procedimientos","label":"Cupos disponibles para pacientes DoctorSV","tipo":"select","opciones":"Suficientes|Limitados|Ninguno","req":"SI","ayuda":""},{"id":"f2_far_clientes","form":"F2","servicio":"Farmacia","label":"Clientes con receta DoctorSV atendidos en la hora","tipo":"number","opciones":"","req":"SI","ayuda":""},{"id":"f2_far_sindisp","form":"F2","servicio":"Farmacia","label":"Medicamentos de receta DoctorSV sin disponibilidad","tipo":"number","opciones":"","req":"SI","ayuda":"Revisar al menos 5 recetas en la hora."},{"id":"f2_far_faltantes","form":"F2","servicio":"Farmacia","label":"Medicamentos faltantes más frecuentes (hasta 5; solo nombre)","tipo":"text","opciones":"","req":"SI","ayuda":"Si no hubo faltantes, escribir Ninguno."},{"id":"f2_far_nego","form":"F2","servicio":"Farmacia","label":"¿Se negó o condicionó la entrega de medicamento?","tipo":"select","opciones":"No|Sí (cantidad en notas)","req":"SI","ayuda":""},{"id":"f2_far_conoce","form":"F2","servicio":"Farmacia","label":"El dependiente conoce el proceso de dispensación DoctorSV","tipo":"select","opciones":"Sí|Parcial|No","req":"SI","ayuda":""},{"id":"f2_far_portal","form":"F2","servicio":"Farmacia","label":"Portal de dispensación funcionando y con registro correcto","tipo":"select","opciones":"Sí|Con fallas|No","req":"SI","ayuda":""},{"id":"f2_far_erroneas","form":"F2","servicio":"Farmacia","label":"Entregas erróneas observadas en la hora","tipo":"number","opciones":"","req":"SI","ayuda":""},{"id":"f2_far_trato","form":"F2","servicio":"Farmacia","label":"Trato al cliente (1 a 5)","tipo":"select","opciones":"5 - Excelente|4 - Bueno|3 - Regular|2 - Malo|1 - Muy mal","req":"SI","ayuda":""},{"id":"f2_far_espera","form":"F2","servicio":"Farmacia","label":"Espera en mostrador en la hora (minutos)","tipo":"number","opciones":"","req":"SI","ayuda":""},{"id":"f3_problema","form":"F3","servicio":"TODOS","label":"Principal problema observado hoy","tipo":"select","opciones":"Sin problemas relevantes|Mala atención (recepción / toma / técnico)|Servicio lento / espera con cita|No hay cupo o cupos no disponibles|No le llegaron los resultados / demora en entrega|Error en resultados (digitación)|NO FIFO (no respeta orden de llegada)|Trato diferencial a pacientes DoctorSV|Catálogo contra lo que realmente hace|Agenda vs capacidad del radiólogo/médico|Falla de LIS, equipo o sistema|Medicamento no disponible|Dependiente no conocía el proceso de dispensación|Entrega errónea de medicamento|Otra","req":"SI","ayuda":""},{"id":"f3_severidad","form":"F3","servicio":"TODOS","label":"Severidad","tipo":"select","opciones":"1 Crítico|2 Importante|3 Menor","req":"SI","ayuda":""},{"id":"f3_descripcion","form":"F3","servicio":"TODOS","label":"Descripción de lo encontrado (hechos, sin nombres de pacientes)","tipo":"textarea","opciones":"","req":"SI","ayuda":"Qué, dónde, a qué hora, cuántas veces."},{"id":"f3_resuelto","form":"F3","servicio":"TODOS","label":"¿Se resolvió en la visita?","tipo":"select","opciones":"Sí|Parcial|No","req":"SI","ayuda":""},{"id":"f3_accion","form":"F3","servicio":"TODOS","label":"Acción acordada con el aliado","tipo":"textarea","opciones":"","req":"NO","ayuda":"Obligatoria si no se resolvió."},{"id":"f3_responsable","form":"F3","servicio":"TODOS","label":"Responsable del aliado (nombre y cargo)","tipo":"text","opciones":"","req":"NO","ayuda":""},{"id":"f3_fecha_comp","form":"F3","servicio":"TODOS","label":"Fecha compromiso (máx. 7 días)","tipo":"date","opciones":"","req":"NO","ayuda":""},{"id":"f3_escalar","form":"F3","servicio":"TODOS","label":"¿Requiere escalar a Gabriela / Jefatura?","tipo":"select","opciones":"No|Sí, mismo día|Sí, esta semana","req":"SI","ayuda":""},{"id":"f3_semaforo","form":"F3","servicio":"TODOS","label":"Semáforo de la sala tras la visita","tipo":"select","opciones":"Verde: sin hallazgos|Amarillo: hallazgos menores|Rojo: problema que afecta a pacientes hoy","req":"SI","ayuda":""}];
const parts=[['F1','Apertura'],['F2','Conteo por franja'],['F3','Hallazgos y cierre']];
const names={Farmacia:'Farmacia',Laboratorio:'Laboratorio',Imagenes:'Imágenes',PROC:'Procedimientos'};
const glyph='M3 9V4h5m8 0h5v5m0 6v5h-5m-8 0H3v-5M17 11c0 3-5 7-5 7s-5-4-5-7a5 5 0 0 1 10 0Zm-5 0h.01';
const style=document.createElement('style');
style.textContent='.salas-foco details{margin:10px 0;padding:12px;border:1px solid #8eaac366;border-radius:12px}.salas-foco summary{font-weight:700;cursor:pointer;padding:5px}.salas-foco label{display:block;margin:8px 0}.salas-foco .foco-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px 14px}.salas-foco .foco-preview{display:block;margin-top:8px;max-width:min(100%,280px);max-height:180px;object-fit:contain}.salas-foco .foco-preview[hidden]{display:none}.salas-foco .foco-status{white-space:pre-line}.salas-foco small{display:block}@media(max-width:620px){.salas-foco .foco-grid{grid-template-columns:1fr}.salas-foco button{width:100%}}';
document.head.append(style);
function focoColor(catalog){
 const color=catalog?.serviceTypes?.find(entry=>entry.id==='VSF')?.color;
 return savedColor||(/^#[0-9a-f]{6}$/i.test(color||'')?color:'#a87940');
}
let savedColor='';
function styleFocoCard(card,color){
 const rgb=[1,3,5].map(index=>parseInt(color.slice(index,index+2),16)/255);
 const lum=rgb.reduce((sum,value,i)=>sum+[.2126,.7152,.0722][i]*(value<=.04045?value/12.92:((value+.055)/1.055)**2.4),0);
 const ink=lum>.179?'#111111':'#ffffff';
 card.style.setProperty('background',color,'important');
 card.style.setProperty('--service-ink',ink);
 card.querySelectorAll('strong,.arrow,span:not(.symbol)').forEach(e=>e.style.setProperty('color',ink,'important'));
 const icon=card.querySelector('.symbol');
 if(icon){icon.style.background='#fff6e6';icon.style.color='#795222';}
}
function renderFocoColorEditor(){
 if(view!=='formulariosAdmin'||state?.user?.role!=='admin'||state.user.accessRole==='gerencia')return;
 const content=document.getElementById('content');
 if(!content||content.querySelector('[data-foco-color-editor]')||!content.querySelector('#sv-form-builder'))return;
 const section=document.createElement('section');
 section.className='card';section.dataset.focoColorEditor='';
 section.innerHTML='<h2>Visitas Salas Foco</h2><form><label>Color de la tarjeta <input name="color" type="color"></label><button type="submit">Guardar color</button><p role="status" aria-live="polite"></p></form><button type="button" class="service-card"><span class="symbol"><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="'+glyph+'"/></svg></span><strong>Visitas Salas Foco</strong><span class="arrow">→</span></button>';
 const builder=content.querySelector('#sv-form-builder');
 builder.before(section);
 const session=token,form=section.querySelector('form'),input=form.elements.color,preview=section.querySelector('.service-card'),status=section.querySelector('[role=status]'),save=form.querySelector('button');
 const paint=()=>styleFocoCard(preview,input.value);
 input.value=focoColor(null);paint();
 input.oninput=paint;
 input.disabled=save.disabled=true;
 planningCall('serviciosCatalogo').then(catalog=>{if(session===token&&section.isConnected){input.value=focoColor(catalog);paint();}}).catch(error=>{status.textContent=error.message;}).finally(()=>{input.disabled=save.disabled=false;});
 form.onsubmit=async event=>{
  event.preventDefault();event.stopPropagation();
  if(session!==token)return;
  input.disabled=save.disabled=true;
  try{
   const direct=window.DoctorDirect;
   direct.setToken(session);
   savedColor=await direct.rpc('doctor_salas_foco_color',{p_token:session,p_color:input.value});
   input.value=savedColor;paint();status.textContent='Color guardado.';
  }catch(error){status.textContent=error.message;}
  finally{input.disabled=save.disabled=false;}
 };
}
const adminContent=document.getElementById('content');
if(adminContent)new MutationObserver(renderFocoColorEditor).observe(adminContent,{childList:true,subtree:true});

const originalCatalog=servicesFromCatalog;
servicesFromCatalog=function(...args){return originalCatalog.apply(this,args).filter(service=>service.prefix!=='VSF');};
const baseLoad=loadVisitorExtraForms;
loadVisitorExtraForms=async function(){
 await baseLoad();
 if(view!=='formularios'||!['visitador','supervisor','admin','monitoreo'].includes(state?.user?.role))return;
 const grid=document.querySelector('#visitor-services-catalog .service-grid');
 if(!grid||grid.querySelector('[data-foco]'))return;
 const card=document.createElement('button');
 card.type='button';
 card.className='service-card';
 card.dataset.foco='';
 card.innerHTML='<span class="symbol"><svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="'+glyph+'"/></svg></span><strong>Visitas Salas Foco</strong><span>Apertura, conteo por franja y cierre</span><span class="arrow">→</span>';
 card.onclick=()=>open().catch(error=>toast(error.message,true));
 grid.append(card);
 styleFocoCard(card,focoColor(null));
 void planningCall('serviciosCatalogo').then(catalog=>{if(card.isConnected)styleFocoCard(card,focoColor(catalog));}).catch(()=>{});
};
const day=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/El_Salvador'}).format(new Date());
const read=file=>new Promise((ok,bad)=>{
 const reader=new FileReader();
 reader.onload=()=>ok(String(reader.result).split(',')[1]);
 reader.onerror=()=>bad(Error('No se pudo leer la foto.'));
 reader.readAsDataURL(file);
});
async function photo(file){
 if(!file||file.size>20971520||!/^image\/(jpeg|png|webp)$/.test(file.type))throw Error('Adjunta una foto JPG, PNG o WebP de hasta 20 MB.');
 const bitmap=await createImageBitmap(file);
 try{
  const factor=Math.min(1,1200/Math.max(bitmap.width,bitmap.height));
  const canvas=document.createElement('canvas');
  canvas.width=Math.max(1,Math.round(bitmap.width*factor));
  canvas.height=Math.max(1,Math.round(bitmap.height*factor));
  const context=canvas.getContext('2d',{alpha:false});
  context.fillStyle='#fff';context.fillRect(0,0,canvas.width,canvas.height);
  context.drawImage(bitmap,0,0,canvas.width,canvas.height);
  const compressed=await new Promise(ok=>canvas.toBlob(ok,'image/jpeg',.79));
  if(!compressed)throw Error('No se pudo preparar la foto.');
  return {name:file.name.replace(/\.[^.]+$/,'').slice(0,145)+'.jpg',base64:await read(compressed)};
 } finally {bitmap.close();}
}
function submitToServer(data){
 if(window.DoctorAndroid&&window.doctorNative)return window.doctorNative('salasFoco',data);
 if(window.google?.script?.run)return new Promise((ok,bad)=>google.script.run
  .withSuccessHandler(ok).withFailureHandler(error=>bad(Error(error?.message||'No se pudo enviar.')))
  .guardarSalasFocoWeb(data));
 throw Error('Abre Doctor SV desde el enlace institucional de Apps Script para enviar este formulario.');
}
function field(q){
 const label=document.createElement('label');
 label.textContent=q.label+(q.req==='SI'?' *':'');
 const input=document.createElement(q.tipo==='select'?'select':q.tipo==='textarea'?'textarea':'input');
 input.dataset.answer=q.id;
 input.required=q.req==='SI';
 if(q.tipo==='select')input.replaceChildren(new Option('Selecciona…',''),...q.opciones.split('|').map(value=>new Option(value,value)));
 else if(q.tipo!=='textarea')input.type=q.tipo;
 if(q.tipo==='number'){input.min='0';input.step=q.id.includes('espera')?'any':'1';}
 else input.maxLength=3000;
 label.append(input);
 if(q.ayuda){const note=document.createElement('small');note.textContent=q.ayuda;label.append(note);}
 return label;
}
async function open(){
 const session=token, catalog=await planningCall('serviciosCatalogo');
 if(session!==token||view!=='formularios')return;
 const departmentNames=new Map((catalog.departments||[]).map(d=>[String(d.id),d.nombre]));
 const siteList=catalog.sites.filter(site=>Object.hasOwn(names,site.tipo)).map(site=>{
  const departmentName=String(site.departamento||departmentNames.get(String(site.departamento_id))||'').trim();
  return {...site,departmentName,departmentKey:String(site.departamento_id||departmentName)};
 });
 const reporter=catalog.reporter?.name||state.user.name||state.user.employeeId;
 const serviceOptions=Object.entries(names).filter(([key])=>siteList.some(site=>site.tipo===key));
 showModal('Visitas Salas Foco','<form class="salas-foco" novalidate><div class="foco-grid"><label>Fecha de visita<input readonly name="date"></label><label>Visitador<input readonly name="reporter"></label><label>Servicio evaluado<select name="service"></select></label><label>Departamento<select name="department" required></select></label><label>Sitio / Sucursal<select name="site" required disabled></select><small data-site-help aria-live="polite"></small></label></div><div data-foco-parts></div><p class="foco-status" role="status" aria-live="polite"></p><button type="submit">Enviar partes seleccionadas</button></form>');
 const form=document.querySelector('.salas-foco');
 const service=form.elements.service,department=form.elements.department,site=form.elements.site;
 const status=form.querySelector('.foco-status');
 const container=form.querySelector('[data-foco-parts]');
 form.elements.date.value=day();
 form.elements.reporter.value=reporter;
 service.replaceChildren(...serviceOptions.map(([id,name])=>new Option(name,id)));
 let retry,busy=false;
 const updateSites=()=>{
  const previous=site.value;
  const sites=department.value?siteList.filter(s=>s.tipo===service.value&&s.departmentKey===department.value):[];
  site.disabled=!sites.length;
  site.replaceChildren(new Option('Busca o selecciona una sucursal',''),...sites.map(s=>new Option(s.id+' · '+s.nombre,s.id)));
  form.querySelector('[data-site-help]').textContent=!department.value?'Elige primero el departamento.':sites.length?'':'Este departamento no tiene sucursales disponibles para el servicio.';
  if(sites.some(s=>s.id===previous))site.value=previous;
  if(typeof decorateSearches==='function')decorateSearches();
 };
 function paint(){
  const departments=[...new Map(siteList.filter(s=>s.tipo===service.value&&s.departmentName).map(s=>[s.departmentKey,s.departmentName]))].sort((a,b)=>a[1].localeCompare(b[1],'es'));
  const prior=department.value;
  department.replaceChildren(new Option('Selecciona un departamento',''),...departments.map(([id,name])=>new Option(name,id)));
  if(departments.length===1)department.value=departments[0][0];
  else if(departments.some(([id])=>id===prior))department.value=prior;
  updateSites();
  container.replaceChildren();
  for(const [code,title] of parts){
   const box=document.createElement('details');
   box.dataset.part=code;
   box.innerHTML='<summary>'+code+' · '+title+'</summary><label><input type="checkbox" data-include> Incluir '+code+' en el envío</label><div class="foco-grid"></div>'+(code==='F3'?'<label><input type="checkbox" data-privacy required> Confirmo que no incluí datos personales de pacientes.</label>':'')+'<label>Foto de evidencia obligatoria<input type="file" accept="image/jpeg,image/png,image/webp" required><img class="foco-preview" alt="Vista previa de la foto" hidden></label><button type="button" data-foco-send>Enviar solo '+code+'</button>';
   const grid=box.querySelector('.foco-grid');
   grid.append(...catalogQuestions.filter(q=>q.form===code&&(q.servicio==='TODOS'||q.servicio===names[service.value])&&!(service.value==='Laboratorio'&&q.id==='f2_sincupo')).map(field));
   const input=box.querySelector('input[type=file]'), preview=box.querySelector('img');
   input.onchange=()=>{
    if(preview.src.startsWith('blob:'))URL.revokeObjectURL(preview.src);
    if(input.files[0])preview.src=URL.createObjectURL(input.files[0]);else preview.removeAttribute('src');
    preview.hidden=!input.files[0];
   };
   box.querySelector('button').onclick=()=>send([box]);
   container.append(box);
  }
 }
 function lock(locked){
  for(const field of form.querySelectorAll('input,textarea,select'))field.disabled=locked;
  site.disabled=locked||site.options.length<2;
  for(const button of form.querySelectorAll('button'))button.disabled=busy||!!retry&&button.type!=='submit';
  form.querySelector('[type=submit]').textContent=retry?'Reintentar el envío':'Enviar partes seleccionadas';
 }
 async function send(selected){
  if(busy||session!==token)return;
  if(!retry){
   if(!department.reportValidity())return;
   if(site.disabled){status.textContent='No hay sucursales disponibles para el departamento y servicio elegidos.';return;}
   if(!site.reportValidity())return;
   if(!selected.length){status.textContent='Marca al menos una parte.';return;}
   for(const box of selected){
    const invalid=box.querySelector(':invalid');
    if(invalid){box.open=true;status.textContent='Completa los datos y la foto de '+box.dataset.part+'.';invalid.reportValidity();return;}
   }
  }
  busy=true;lock(!!retry);
  try{
   if(!retry){
    const sections=[];
    for(const box of selected){
     const answers=Object.fromEntries(Array.from(box.querySelectorAll('[data-answer]'),i=>[i.dataset.answer,i.value]));
     const evidence=await photo(box.querySelector('input[type=file]').files[0]);
     sections.push({code:box.dataset.part,answers,evidence,privacy:box.querySelector('[data-privacy]')?.checked===true});
    }
    retry={token:session,requestId:crypto.randomUUID(),site:site.value,service:service.value,sections};
   }
   lock(true);
   status.textContent='Enviando visita y evidencia…';
   const result=await submitToServer(retry);
   if(!result?.folio)throw Error('El servidor no confirmó el folio. Reintenta el mismo envío.');
   const sent=new Set(retry.sections.map(section=>section.code));
   retry=null;
   for(const box of container.querySelectorAll('[data-part]')){
    if(!sent.has(box.dataset.part))continue;
    for(const input of box.querySelectorAll('[data-answer],input[type=file]'))input.value='';
    for(const input of box.querySelectorAll('input[type=checkbox]'))input.checked=false;
    box.querySelector('input[type=file]').onchange();
   }
   if(typeof readCache!=='undefined')readCache.clear();
   status.textContent='Visita registrada con folio '+result.folio+'.';
   form.elements.date.value=day();
  }catch(error){
   status.textContent=error.message+(retry?' Reintenta el mismo envío para evitar duplicados.':'');
  }finally{busy=false;lock(!!retry);}
 }
 service.onchange=paint;
 department.onchange=updateSites;
 form.onsubmit=event=>{event.preventDefault();event.stopPropagation();send([...container.querySelectorAll('[data-part]')].filter(box=>box.querySelector('[data-include]').checked));};
 paint();
}
})();