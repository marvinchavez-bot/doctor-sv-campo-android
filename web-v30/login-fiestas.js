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
