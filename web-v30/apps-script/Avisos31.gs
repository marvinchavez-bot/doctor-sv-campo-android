// Doctor SV 31. Entrega inmediata y reintentos mediante la cola de Supabase.
function doctorAvisos31_(){
 var lock=LockService.getScriptLock();if(!lock.tryLock(1000))return {ocupado:true};
 try{
  var started=Date.now(),sent=0,auth,project=String(PUSH_PROJECT);
  for(var i=0;i<30&&Date.now()-started<20000;i++){
   var job=spJSON_('/rest/v1/rpc/doctor_reclamar_aviso_31','post',{});if(!job)break;if(job.omitir)continue;
   var code=0,invalid=false;
   try{
    auth=auth||ScriptApp.getOAuthToken();
    var ref=String(job.referencia),kind=String(job.tipo);
    var response=UrlFetchApp.fetch('https://fcm.googleapis.com/v1/projects/'+encodeURIComponent(project)+'/messages:send',{
     method:'post',contentType:'application/json',headers:{Authorization:'Bearer '+auth},
     payload:JSON.stringify({message:{token:job.token,data:{type:'management_notice',recipientId:String(job.cuenta),reference:ref,noticeType:kind,eventId:'gestion-'+job.evento},android:{priority:'high',ttl:'86400s'}}}),muteHttpExceptions:true});
    code=response.getResponseCode();if(code>=200&&code<300)sent++;else{var err=JSON.parse(response.getContentText());invalid=(err.error&&err.error.details||[]).some(function(d){return d.errorCode==='UNREGISTERED';});}
   }catch(_){}
   spJSON_('/rest/v1/rpc/doctor_confirmar_aviso_31','post',{p_evento:job.evento,p_dispositivo:job.dispositivo,p_intento:job.intento,p_http:code,p_invalido:invalid});
  }
  return {enviados:sent};
 }finally{lock.releaseLock();}
}
function doctorDespertarAvisos31_(token){
 if(typeof token!=='string'||!/^[a-f0-9]{64}$/.test(token))throw Error('Sesión inválida');
 var hash=Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,token,Utilities.Charset.UTF_8).map(function(b){return ('0'+((b+256)%256).toString(16)).slice(-2);}).join('');
 spJSON_('/rest/v1/rpc/doctor_v2_notificaciones_gestion','post',{p_clave:hash,p_accion:'listar'});
 var lock=LockService.getScriptLock();if(lock.tryLock(1000)){try{var ts=ScriptApp.getProjectTriggers();if(!ts.some(function(t){return ['doctorResolucionesEnviar_','doctorAvisos31_'].indexOf(t.getHandlerFunction())>=0;}))ScriptApp.newTrigger('doctorAvisos31_').timeBased().everyMinutes(1).create();}finally{lock.releaseLock();}}
 var cache=CacheService.getScriptCache();if(cache.get('avisos31-wake'))return {ocupado:true};cache.put('avisos31-wake','1',3);
 return doctorAvisos31_();
}

