import {createClient} from '@supabase/supabase-js';

const URL_BASE='https://ypkfumskgcdfhofzjjbm.supabase.co';
const API_KEY='sb_publishable_YqFXER7HccI5MkP3Mzw00g_4YNcsCwg';
const clients=new Map();
function client(jwt=''){
 if(clients.has(jwt))return clients.get(jwt);
 const instance=createClient(URL_BASE,API_KEY,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},global:{headers:jwt?{Authorization:'Bearer '+jwt}:{},fetch:async(input,options={})=>{
  const headers=new Headers(options.headers);if(headers.get('Authorization')==='Bearer '+API_KEY)headers.delete('Authorization');
  const detail=String(input).includes('/rpc/panel_v30_incidencia');const abort=new AbortController(),timer=setTimeout(()=>abort.abort(new DOMException('La consulta agotó su tiempo de espera.','TimeoutError')),detail?30000:15000);const cancel=()=>abort.abort(options.signal?.reason);
  if(options.signal?.aborted)abort.abort();else options.signal?.addEventListener('abort',cancel,{once:true});
  try{return await window.fetch(input,{...options,headers,signal:abort.signal,credentials:'omit'});}finally{clearTimeout(timer);options.signal?.removeEventListener('abort',cancel);}
 }}});
 if(clients.size>2)clients.clear();clients.set(jwt,instance);return instance;
}
const incidentDetailPending=new Map();
async function rpcTransport(name,args,jwt=''){
 const detail=name==='panel_v30_incidencia',key=detail?JSON.stringify([jwt,args]):null;
 if(detail&&incidentDetailPending.has(key))return incidentDetailPending.get(key);
 const run=async()=>{for(let attempt=0;attempt<(detail?2:1);attempt++){
  const {data,error,status}=await client(jwt).rpc(name,args);
  if(!error)return data;
  const transient=/abort|timeout|timed out|failed to fetch|fetch failed|network|canceling statement/i.test(error.message||'')||status>=500;
  if(detail&&attempt===0&&transient){await new Promise(resolve=>setTimeout(resolve,500));continue;}
  const message=transient?'No se pudo completar la consulta en este momento. Pulsa Reintentar.':error.message||'No se pudo completar la consulta';
  throw Object.assign(Error(message),{status,details:error.details});
 }};
 const task=run().finally(()=>{if(detail)incidentDetailPending.delete(key);});if(detail)incidentDetailPending.set(key,task);return task;
}

const COLUMNS=['IDENTIFICADOR INTERNO SUCURSAL','SUCURSAL','TIPO DE VISITA','FECHA VISITA IDEAL','NÚMERO DE VISITADOR','IDENTIFICACIÓN DEL SUPERVISOR'];
const norm=v=>String(v??'').trim().toUpperCase();
const siteName=v=>norm(v).normalize('NFD').replace(/[\u0300-\u036f]/g,'').replaceAll('FARMACIAS','FARMACIA').replace(/\s+/g,' ');
function excelDate(value,date1904=false){
 let text;
 if(typeof value==='number'){
  if(!Number.isFinite(value)||value<0||value>2958465)throw Error('Serial de fecha Excel inválido');
  const p=window.XLSX.SSF.parse_date_code(value,{date1904});if(!p)throw Error('Fecha Excel inválida');
  text=String(p.y).padStart(4,'0')+'-'+String(p.m).padStart(2,'0')+'-'+String(p.d).padStart(2,'0');
 }else text=String(value??'').trim();
 if(!/^\d{4}-\d{2}-\d{2}$/.test(text))throw Error('Fecha requerida YYYY-MM-DD o serial Excel');
 const d=new Date(text+'T00:00:00Z');if(!Number.isFinite(d.getTime())||d.toISOString().slice(0,10)!==text)throw Error('La fecha no existe');return text;
}
function validateRoute(row,ctx){
 const errors=[];const user=ctx.personal.find(p=>norm(p.id)===row.visitador_id);let matches=ctx.sitios.filter(s=>norm(s.id)===norm(row.sitio_id)||(s.codigos_externos||[]).some(c=>norm(c)===norm(row.sitio_id)));const service=siteName(row.servicio);if(service)matches=matches.filter(s=>siteName(s.servicio)===service||(s.servicio==='PROC'&&service==='PROCEDIMIENTOS'));if(matches.length>1&&row.sucursal)matches=matches.filter(s=>norm(s.id)===norm(row.sitio_id)||[s.nombre,...(s.nombres_alias||[])].some(n=>siteName(n)===siteName(row.sucursal)));const site=matches.length===1?matches[0]:null;const sup=ctx.personal.find(p=>norm(p.id)===row.supervisor_id&&p.rol==='supervisor');
 if(matches.length>1)errors.push('Código compartido entre servicios; completa la columna SERVICIO. Sitios posibles: '+matches.map(s=>s.id).join(' / '));
 else if(!site)errors.push('Código de sucursal inexistente o inactivo');
 else {
  if(row.sucursal&&![site.nombre,...(site.nombres_alias||[])].some(n=>siteName(n)===siteName(row.sucursal)))errors.push('SUCURSAL no corresponde al identificador interno');
  row.codigo_original??=row.sitio_id;row.sitio_id=site.id;
 }
 if(!user||!['visitador','supervisor'].includes(user.rol))errors.push('Personal inexistente o sin rol de rutas');
 if(!sup)errors.push('Supervisor inexistente o inactivo');
 if(user?.rol==='visitador'&&sup&&user.supervisor_id!==sup.id)errors.push('El supervisor no corresponde al visitador');
 if(ctx.actor.rol==='supervisor'&&user){
  if(user.id!==ctx.actor.id&&user.supervisor_id!==ctx.actor.id)errors.push('Personal fuera del alcance del supervisor');
 }
 if(!row.tipo_visita||row.tipo_visita.length>120)errors.push('TIPO DE VISITA requerido, máximo 120 caracteres');
 return errors;
}
function parseRoutesWorkbook(bytes,ctx){
 const wb=window.XLSX.read(bytes,{type:'array',cellDates:false,cellHTML:false,sheetRows:503});
 const sheetName=wb.SheetNames[0];if(!sheetName)throw Error('El libro no tiene hojas');
 const table=window.XLSX.utils.sheet_to_json(wb.Sheets[sheetName],{header:1,defval:'',raw:true,blankrows:true});
 if(!table.length)throw Error('La primera hoja está vacía');const headers=table[0].map(norm);
 for(const h of COLUMNS){if(headers.filter(x=>x===h).length!==1)throw Error('Falta o está duplicada la columna: '+h);}
 const serviceColumn=headers.indexOf("SERVICIO"),indices=COLUMNS.map(h=>headers.indexOf(h)),rows=[],keys=new Set();
 for(let i=1;i<table.length;i++){
  const source=table[i];if(!source.some(v=>String(v??'').trim()))continue;if(rows.length===500)throw Error('Divide el archivo en lotes de hasta 500 filas');
  const cells=indices.map(j=>source[j]);const row={excelRow:i+1,sitio_id:norm(cells[0]),sucursal:String(cells[1]).trim(),servicio:source[serviceColumn],tipo_visita:norm(cells[2]),fecha_visita:'',visitador_id:norm(cells[4]),supervisor_id:norm(cells[5]),errors:[]};
  try{row.fecha_visita=excelDate(cells[3],wb.Workbook?.WBProps?.date1904===true);}catch(e){row.errors.push(e.message);}
  row.errors.push(...validateRoute(row,ctx));const key=[row.visitador_id,row.fecha_visita,row.sitio_id].join('|');if(keys.has(key))row.errors.push('Sitio repetido para el mismo personal y fecha en este archivo');keys.add(key);rows.push(row);
 }
 if(!rows.length)throw Error('No hay filas de rutas en la primera hoja');return {sheetName,rows};
}
let sheetLoading;
function loadSheetJS(){if(window.XLSX)return Promise.resolve();if(!sheetLoading)sheetLoading=new Promise((resolve,reject)=>{const s=document.createElement('script');s.src='vendor/web-v30/xlsx.full.min.js';s.onload=()=>resolve();s.onerror=()=>{sheetLoading=null;reject(Error('No se pudo cargar el lector Excel'));};document.head.append(s);});return sheetLoading;}
window.DoctorV30={rpcTransport,excelDate,parseRoutesWorkbook,validateRoute,loadSheetJS,COLUMNS,client};
