(()=> {
const originalOpen=openIncident;
openIncident=async function(id,...args){
 const session=token;
 const result=await originalOpen.call(this,id,...args);
 const role=state?.user?.accessRole||state?.user?.role;
 const report=incidentDetail?.incident;
 const folio=report&&incidentFolio(report);
 const box=document.getElementById('modal-body');
 if(session!==token||!['gerencia','gerente_incidencias'].includes(role)||!/^VSF\d+$/.test(folio||'')||
    ![report.ID,folio].includes(id)||report.Estado==='Finalizado'||!document.getElementById('modal')?.open||
    !box||box.querySelector('[data-vsf-manage]'))return result;
 const section=document.createElement('section');
 section.className='card';
 section.dataset.vsfManage='';
 section.innerHTML='<h3>Gestión de Visitas Salas Foco</h3><div class="row"><button type="button" data-step="follow">Dar seguimiento</button><button type="button" data-step="close">Finalizar</button></div><form hidden><label data-type hidden>Tipificación<select name="kind"><option value="">Selecciona…</option><option value="SIN_INCIDENCIA">Sin incidencia</option><option value="AFLUENCIA_ALTA">Afluencia alta</option><option value="SE_ESCALA_EL_CASO">Se escala el caso</option><option value="SALA_FUNCIONANDO_NORMAL">Sala funcionando normal</option></select></label><label>Comentario<textarea name="note" maxlength="6000" required></textarea></label><button type="submit">Guardar</button><p role="status"></p></form>';
 box.append(section);
 const form=section.querySelector('form'), status=section.querySelector('[role=status]');
 let mode;
 let requestId;
 section.onclick=event=>{
  const action=event.target.closest('[data-step]');
  if(!action)return;
  mode=action.dataset.step;
  requestId=null;
  form.hidden=false;
  form.elements.kind.required=mode==='close';
  section.querySelector('[data-type]').hidden=mode!=='close';
  status.textContent='';
  (mode==='close'?form.elements.kind:form.elements.note).focus();
 };
 form.onsubmit=async event=>{
  event.preventDefault();
  event.stopPropagation();
  if(session!==token)return;
  const note=form.elements.note.value.trim();
  if(!note){status.textContent='Escribe el comentario.';return;}
  const send=form.querySelector('button[type=submit]');
  send.disabled=true;
  requestId=requestId||crypto.randomUUID();
  try{
   const direct=window.DoctorDirect;
   direct.setToken(session);
   if(mode==='close'){
    await direct.rpc('doctor_v2_finalizar_incidencia_web31',{p_token:session,p_folio:folio,p_tipificacion:form.elements.kind.value,p_comentario:note,p_notificacion:'',p_solicitud:requestId});
   }else{
    await direct.rpc('doctor_v2_transicion_incidencia',{p_token:session,p_folio:folio,p_accion:'SEGUIMIENTO',p_texto:note,p_solicitud:requestId,p_adjunto:null});
   }
   if(typeof readCache!=='undefined')readCache.clear();
   toast('Incidencia actualizada.');
   await openIncident(id);
  }catch(error){status.textContent=error.message;}
  finally{send.disabled=false;}
 };
 return result;
};
})();