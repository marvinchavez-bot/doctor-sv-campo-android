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
