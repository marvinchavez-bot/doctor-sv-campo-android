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
 @keyframes doctor-holiday-fall{from{transform:translate3d(0,-20px,0) rotate(0)}to{transform:translate3d(var(--sway),85vh,0) rotate(230deg)}}
 .doctor-holiday-login[hidden]{display:none!important}
 @media(prefers-reduced-motion:reduce){.doctor-holiday-flake{animation:none;top:var(--rest);opacity:.45}}
 `;document.head.append(style);
 function remove(){if(root)root.remove();if(host&&ownedHost)host.classList.remove('doctor-holiday-host');root=null;host=null;ownedHost=false;if(timer){clearTimeout(timer);timer=null;}}
 function sync(){
  const t=now();if(!activeAt(t)){remove();if(t>=end){observer?.disconnect();document.removeEventListener('visibilitychange',sync);style.remove();}else timer=setTimeout(sync,Math.min(Math.max(1000,start-t),86400000));return;}
  const login=document.getElementById('login'),target=document.getElementById('dsv-login-hero')||login?.querySelector('.login-art');
  if(login&&target){
   if(host!==target||!root?.isConnected){remove();host=target;if(getComputedStyle(host).position==='static'){host.classList.add('doctor-holiday-host');ownedHost=true;}
    root=document.createElement('div');root.className='doctor-holiday-login';root.dataset.holidayUntil='2027-01-01T00:00:00-06:00';
    const snow=document.createElement('div');snow.className='doctor-holiday-snow';snow.setAttribute('aria-hidden','true');
    for(let i=0;i<14;i++){const flake=document.createElement('span');flake.className='doctor-holiday-flake star';flake.textContent='❄';flake.style.cssText='--flake-font:'+(11+i%4*2)+'px;--x:'+((i*37+5)%100)+'%;--size:'+(2+i%3)+'px;--opacity:'+(0.35+i%4*0.12)+';--duration:'+(10+i%7)+'s;--delay:-'+(i*1.9)+'s;--sway:'+(i%2?35:-25)+'px;--rest:'+(8+i*6)+'%';snow.append(flake);}
    const greeting=document.createElement('span');greeting.className='doctor-holiday-greeting';greeting.textContent='Felices fiestas';root.append(snow,greeting);host.append(root);
   }
   const paused=document.hidden||login.hidden||login.classList.contains('hidden')||getComputedStyle(login).display==='none';if(root.hidden!==paused)root.hidden=paused;
  }
  if(timer)clearTimeout(timer);timer=setTimeout(sync,Math.min(end-t,86400000));
 }
 observer=new MutationObserver(sync);const login=document.getElementById('login');if(login)observer.observe(login,{childList:true,subtree:true,attributes:true,attributeFilter:['class','hidden','style']});if(document.body)observer.observe(document.body,{childList:true,attributes:true,attributeFilter:['class']});
 document.addEventListener('visibilitychange',sync);window.DoctorHoliday={activeAt,until:end,sync};sync();
})();
