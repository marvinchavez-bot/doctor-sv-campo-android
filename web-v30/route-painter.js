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
