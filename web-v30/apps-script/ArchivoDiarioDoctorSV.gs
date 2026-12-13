function diarioOperativo_(){
 var p=diarioConfig_().p,day=Utilities.formatDate(new Date(),'America/El_Salvador','yyyy-MM-dd');
 if(p.getProperty('DIARIO_OPERATIVO_FECHA')===day)return;
 var r=diarioRpc_('archivo_diario_operativo_extraer',{});
 if(!r.ya_verificado){
 var bytes=Utilities.newBlob(r.json_canonico,'application/json').getBytes();
 if(diarioHash_(bytes)!==r.sha256)throw Error('Snapshot operativo alterado');
 var file=diarioWrite_(diarioDay_(r.fecha),'operativo_'+r.sha256+'.json.gz',Utilities.gzip(Utilities.newBlob(bytes,'application/json')),r.sha256,true);
 diarioRpc_('archivo_diario_operativo_confirmar',{p_fecha:r.fecha,p_sha256:r.sha256,p_drive_file_id:file.getId(),p_peso_bytes:file.getSize()});
 }p.setProperty('DIARIO_OPERATIVO_FECHA',day);
 }
/** DoctorSV — archivo diario privado v30, PostgREST y Storage directos. */
var DIARIO_VERSION='doctorsv-diario-v30';
var DIARIO_TIPOS=['RUTAS_GPS','JORNADAS_MARCACIONES','INCIDENCIAS','LOGS'];
function diarioConfig_(){
 var p=PropertiesService.getScriptProperties(),key=p.getProperty('SUPABASE_SERVICE_ROLE_KEY')||p.getProperty('SUPABASE_SECRET_KEY')||p.getProperty('SUPABASE_SECRET_KEY');
 var url=p.getProperty('SUPABASE_URL')||'https://ypkfumskgcdfhofzjjbm.supabase.co';
 if(!key||!/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(url))throw Error('Configura las propiedades privadas de Supabase');
 return{p:p,key:key,url:url};
}
function diarioOwner_(){if(String(Session.getEffectiveUser().getEmail()).toLowerCase()!=='marvin.chavez@doctorsv.gob.sv')throw Error('Se requiere la cuenta institucional propietaria');}
function diarioFetch_(path,method,body,binary){var c=diarioConfig_(),o={method:method,headers:c.key.startsWith('sb_secret_')?{apikey:c.key}:{apikey:c.key,Authorization:'Bearer '+c.key},muteHttpExceptions:true,followRedirects:true};if(body!==undefined){o.contentType='application/json';o.payload=JSON.stringify(body);}var r=UrlFetchApp.fetch(c.url+path,o);if(r.getResponseCode()<200||r.getResponseCode()>=300){var er={};try{er=JSON.parse(r.getContentText());}catch(ignore){}throw Error('SUPABASE_HTTP_'+r.getResponseCode()+' '+String(er.code||'')+' '+String(er.message||'').slice(0,300));};return binary?r.getBlob():JSON.parse(r.getContentText()||'null');}
function diarioEndpoint_(){return String(ScriptApp.getService().getUrl()||'').replace(/^https:\/\/script\.google\.com\/a\/[^/]+\/macros\//,'https://script.google.com/macros/');}
function diarioRpc_(name,args){return diarioFetch_('/rest/v1/rpc/'+name,'post',args||{});}
function diarioHash_(bytes){return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,bytes).map(function(b){return('0'+((b+256)%256).toString(16)).slice(-2);}).join('');}
function diarioPrivado_(file){if(file.isTrashed()||!file.getOwner()||String(file.getOwner().getEmail()).toLowerCase()!=='marvin.chavez@doctorsv.gob.sv'||file.getSharingAccess()!==DriveApp.Access.PRIVATE)throw Error('El archivo debe ser privado y de la cuenta institucional');return file;}
function diarioFolder_(parent,name){var it=parent.getFoldersByName(name);return it.hasNext()?diarioPrivado_(it.next()):diarioPrivado_(parent.createFolder(name));}
function diarioRoot_(){var c=diarioConfig_(),id=c.p.getProperty('ARCHIVO_RAIZ_ID')||'199gEN2oCeyozz_6sHA0-og6MLqADxg35';return diarioPrivado_(DriveApp.getFolderById(id));}
function diarioDay_(date){var parts=date.split('-');if(parts.length!==3||!/^\d{4}-\d{2}-\d{2}$/.test(date))throw Error('Fecha de carpeta inválida');return diarioFolder_(diarioFolder_(diarioFolder_(diarioRoot_(),parts[0]),parts[1]),parts[2]);}
function diarioWrite_(folder,name,blob,sha,gzip){
 var files=folder.getFilesByName(name),file;
 while(files.hasNext()){file=diarioPrivado_(files.next());var original=gzip?Utilities.ungzip(file.getBlob()):file.getBlob();if(diarioHash_(original.getBytes())===sha)return file;}
 file=folder.createFile(blob.setName(name));diarioPrivado_(file);
 var read=gzip?Utilities.ungzip(file.getBlob()):file.getBlob();if(diarioHash_(read.getBytes())!==sha)throw Error('No se confirmó la integridad de la copia Drive');
 file.setDescription(DIARIO_VERSION+' SHA256 '+sha);return file;
}
function diarioPhotos_(node,result){
 if(!node||typeof node!=='object')return;
 if(Array.isArray(node)){node.forEach(function(x){diarioPhotos_(x,result);});return;}
 var bucket=node.bucket||node.storage_bucket,path=node.storage_path||node.ruta;
 if(bucket&&path&&node.sha256&&/^[a-f0-9]{64}$/.test(node.sha256))result[bucket+'|'+path]={bucket:bucket,path:path,sha256:node.sha256,mime:node.mime||'application/octet-stream',nombre:node.nombre||path.split('/').pop()};
 Object.keys(node).forEach(function(k){if(typeof node[k]==='object')diarioPhotos_(node[k],result);});
}
function diarioCopyPhoto_(folder,photo){
 var path='/storage/v1/object/authenticated/'+encodeURIComponent(photo.bucket)+'/'+photo.path.split('/').map(encodeURIComponent).join('/');
 var blob=diarioFetch_(path,'get',undefined,true),bytes=blob.getBytes(),hash=diarioHash_(bytes);
 if(hash!==photo.sha256)throw Error('La fotografía no coincide con su huella de origen');
 var name=hash+'_'+photo.nombre.replace(/[^A-Za-z0-9._-]/g,'_');var file=diarioWrite_(folder,name,blob,hash,false);
 diarioRpc_('archivo_diario_confirmar_foto',{p_bucket:photo.bucket,p_path:photo.path,p_drive_file_id:file.getId(),p_sha256_releido:hash,p_peso_bytes:bytes.length});
}
function diarioCopyBatch_(batch,deadline){
 var text=batch.json_canonico,doc=JSON.parse(text);if(doc.formato!==DIARIO_VERSION||doc.id!==batch.lote_id)throw Error('Lote diario inválido');
 var bytes=Utilities.newBlob(text,'application/json').getBytes();if(diarioHash_(bytes)!==batch.sha256)throw Error('La respuesta no coincide con el lote');
 var folder=diarioDay_(doc.fecha_hasta),blob=Utilities.gzip(Utilities.newBlob(bytes,'application/json'),doc.id+'.json.gz');
 var file=diarioWrite_(folder,doc.id+'.json.gz',blob,batch.sha256,true);
 var photos={};diarioPhotos_(doc,photos);var photoFolder=diarioFolder_(folder,'Evidencias_Fotos');
 var props=diarioConfig_().p,cursorKey='DIARIO_FOTO_'+batch.lote_id,keys=Object.keys(photos),cursor=Number(props.getProperty(cursorKey)||0);
 for(var i=cursor;i<keys.length;i++){
  if(deadline&&Date.now()>deadline)return{pending:true};
  diarioCopyPhoto_(photoFolder,photos[keys[i]]);props.setProperty(cursorKey,String(i+1));
 }
 diarioRpc_('archivo_diario_confirmar',{p_lote:batch.lote_id,p_drive_file_id:file.getId(),p_sha256_releido:diarioHash_(Utilities.ungzip(file.getBlob()).getBytes()),p_peso_bytes:file.getSize()});
 props.deleteProperty(cursorKey);return{file:file.getId(),photos:keys.length};
}
function diarioContinuador_(enabled){var triggers=ScriptApp.getProjectTriggers().filter(function(t){return t.getHandlerFunction()==='continuarArchivoDiarioDoctorSV_';});if(enabled&&!triggers.length)ScriptApp.newTrigger('continuarArchivoDiarioDoctorSV_').timeBased().everyMinutes(5).create();if(!enabled)triggers.forEach(function(t){ScriptApp.deleteTrigger(t);});}
function instalarArchivoDiarioDoctorSV_(){
 diarioOwner_();var c=diarioConfig_();diarioRoot_();
 ScriptApp.getProjectTriggers().filter(function(t){return t.getHandlerFunction()==='iniciarArchivoDiarioDoctorSV_';}).forEach(function(t){ScriptApp.deleteTrigger(t);});
 ScriptApp.newTrigger('iniciarArchivoDiarioDoctorSV_').timeBased().atHour(3).nearMinute(30).everyDays(1).inTimezone('America/El_Salvador').create();
 var url=diarioEndpoint_();c.p.setProperty('DIARIO_PURGA','false');
 diarioRpc_('archivo_diario_configurar',{p_worker:true,p_lector_verificado:false,p_purga:false,p_endpoint:url||null});
 return{version:DIARIO_VERSION,diario:true,zona:'America/El_Salvador',purga:false};
}
function iniciarArchivoDiarioDoctorSV_(){diarioOwner_();diarioConfig_().p.setProperty('DIARIO_PENDIENTE','true');diarioContinuador_(true);return continuarArchivoDiarioDoctorSV_();}
function continuarArchivoDiarioDoctorSV_(){
 var c=diarioConfig_();if(c.p.getProperty('DIARIO_PENDIENTE')!=='true')return{idle:true};diarioOwner_();
 var lock=LockService.getScriptLock();if(!lock.tryLock(1000))return{ocupado:true};var started=Date.now(),done=0,errors=[];
 try{
  diarioOperativo_();
  while(Date.now()-started<240000){
   var pending=diarioRpc_('archivo_diario_pendientes',{p_limite:4});
   if(!pending.length){var found=false;DIARIO_TIPOS.forEach(function(type){var r=diarioRpc_('archivo_diario_extraer',{p_tipo:type,p_limite:25});if(r.lote_id)found=true;});if(!found){c.p.deleteProperty('DIARIO_PENDIENTE');diarioContinuador_(false);break;}continue;}
   var progress=false;
   for(var i=0;i<pending.length&&Date.now()-started<240000;i++){
    var batch=pending[i];try{if(batch.estado==='PREPARADO'){var copied=diarioCopyBatch_(batch,started+230000);if(copied.pending)return{copiados:done,continuacion:true};done++;progress=true;}
     if(c.p.getProperty('DIARIO_PURGA')==='true'){var result=diarioRpc_('archivo_diario_purgar',{p_lote:batch.lote_id,p_limite:50});progress=progress||result.eliminados>0||result.cambios_origen>0;if(!result.eliminados&&!result.cambios_origen)diarioRpc_('archivo_diario_aplazar',{p_lote:batch.lote_id,p_error:'Retenido por referencias o requisitos de integridad'});}
    }catch(e){var message=String(e.message).slice(0,400);errors.push({lote:batch.lote_id,error:message});try{diarioRpc_('archivo_diario_aplazar',{p_lote:batch.lote_id,p_error:message});progress=true;}catch(deferError){errors.push({lote:batch.lote_id,error:'No se pudo aplazar el lote'});}}
   }
   if(!progress)break;
  }
  if(errors.length)c.p.setProperty('DIARIO_ULTIMO_ERROR',JSON.stringify(errors));else c.p.deleteProperty('DIARIO_ULTIMO_ERROR');
  c.p.setProperty('DIARIO_ULTIMO_RESULTADO',JSON.stringify({at:new Date().toISOString(),copiados:done,errores:errors.length}));
  return{copiados:done,errores:errors};
 }finally{lock.releaseLock();}
}
function habilitarPurgaDiariaDoctorSV_(){
 diarioOwner_();var c=diarioConfig_(),url=diarioEndpoint_();
 if(c.p.getProperty('DIARIO_LECTURA_VERIFICADA')!=='true'||!url)throw Error('Primero lee desde el Panel Web un respaldo real mediante este despliegue');
 diarioRpc_('archivo_diario_configurar',{p_worker:true,p_lector_verificado:true,p_purga:true,p_endpoint:url});c.p.setProperty('DIARIO_PURGA','true');return{purga:true};
}
function diarioPackage_(ref){var f=diarioPrivado_(DriveApp.getFileById(ref.drive_file_id)),blob=Utilities.ungzip(f.getBlob());if(diarioHash_(blob.getBytes())!==ref.sha256)throw Error('Copia histórica alterada');var doc=JSON.parse(blob.getDataAsString('UTF-8'));if(doc.formato!==DIARIO_VERSION||doc.id!==ref.id)throw Error('Lote histórico diferente');return doc;}
function diarioChildren_(snapshot,name){var deps=snapshot.dependencias||{},key=Object.keys(deps).find(function(k){return k===name||k.endsWith('.'+name);});return key?(deps[key]||[]).map(function(x){return x.fila;}):[];}
function diarioNormalize_(type,snapshot,role){
 var data=Object.assign({},snapshot.fila);
 if(type==='INCIDENCIAS'){
  var messages=diarioChildren_(snapshot,'incidencia_mensajes');if(['visitador','supervisor'].includes(role))messages=messages.filter(function(m){return m.visibilidad==='CAMPO';});
  data.mensajes=messages;data.adjuntos=diarioChildren_(snapshot,'incidencia_adjuntos');data.fotos=diarioChildren_(snapshot,'incidencia_fotos_v30');
  data.adjuntos_mensajes=diarioChildren_(snapshot,'incidencia_mensaje_adjuntos').filter(function(f){return !['visitador','supervisor'].includes(role)||messages.some(function(m){return m.id===f.mensaje_id;});});
  if(['visitador','supervisor'].includes(role))delete data.nota_seguimiento;
 }
 if(type==='RUTAS_GPS')data.sesiones=snapshot.sesiones||[];
 return data;
}
function diarioRead_(d){
 var cursor=null,rows=[],loops=0;do{
  var r=d.clave&&d.tipo==='INCIDENCIAS'?diarioRpc_('archivo_diario_incidente_consultar',{p_token:d.token,p_folio:d.clave}):diarioRpc_('archivo_diario_consultar',{p_token:d.token,p_tipo:d.tipo,p_usuario:d.usuario||null,p_desde:d.desde,p_hasta:d.hasta,p_cursor:cursor,p_limite:20});
  r.archivos.forEach(function(ref){var doc=diarioPackage_(ref);doc.registros.forEach(function(item){if(ref.claves.indexOf(item.clave)<0||d.clave&&d.clave!==item.clave)return;rows.push({clave:item.clave,purgado:(ref.claves_purgadas||[]).indexOf(item.clave)>=0,datos:diarioNormalize_(d.tipo,item.datos,r.rol)});});});
  cursor=r.siguiente;loops++;if(loops>20&&r.puede_haber_mas)throw Error('Reduce el rango de fechas del archivo');
  if(JSON.stringify(rows).length>6*1024*1024)throw Error('Reduce el rango de fechas para descargar el historial completo');
 }while(r.puede_haber_mas&&cursor);
 if(rows.length)diarioConfig_().p.setProperty('DIARIO_LECTURA_VERIFICADA','true');return{ok:true,rows:rows};
}
function diarioPhotoRead_(d){var r=diarioRpc_('archivo_diario_foto_consultar',{p_token:d.token,p_bucket:d.bucket,p_path:d.path}),file=diarioPrivado_(DriveApp.getFileById(r.drive_file_id)),bytes=file.getBlob().getBytes();if(bytes.length!==r.peso_bytes||diarioHash_(bytes)!==r.sha256)throw Error('Evidencia histórica alterada');return{ok:true,mime:r.mime||'application/octet-stream',base64:Utilities.base64Encode(bytes)};}
function diarioOutput_(v){return ContentService.createTextOutput(JSON.stringify(v)).setMimeType(ContentService.MimeType.JSON);}
function diarioDoGet_(){return diarioOutput_({ok:true,version:DIARIO_VERSION,privados:'Solo POST autenticado'});}
function diarioDoPost_(e){try{var d=JSON.parse(e.postData.contents);if(typeof d.token!=='string'||!/^[a-f0-9]{64}$/.test(d.token))throw Error('Sesión requerida');if(d.op==='diario_datos')return diarioOutput_(diarioRead_(d));if(d.op==='foto_diaria')return diarioOutput_(diarioPhotoRead_(d));throw Error('Operación desconocida');}catch(error){return diarioOutput_({ok:false,error:'No se pudo leer el archivo institucional. Verifica la sesión, el alcance y la integridad del respaldo.'});}}

function estadoArchivoDiarioDoctorSV_(){diarioOwner_();return{version:DIARIO_VERSION,cuenta:Session.getEffectiveUser().getEmail(),claveConfigurada:!!(PropertiesService.getScriptProperties().getProperty("SUPABASE_SERVICE_ROLE_KEY")||PropertiesService.getScriptProperties().getProperty("SUPABASE_SECRET_KEY"))};}
