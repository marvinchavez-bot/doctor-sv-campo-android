(function(){
 const colors={recorded:'#1565e8',gap:'#d97706'};
 const angle=(a,b)=>Math.atan2(b.y-a.y,b.x-a.x)*180/Math.PI;
 const time=t=>Number.isFinite(t)?new Date(t*1000).toLocaleString('es-SV',{timeZone:'America/El_Salvador'}):'Hora no disponible';
 function draw(L,map,layer,quality){
  const arrows=L.layerGroup().addTo(layer);let disposed=false;
  for(const segment of quality.segments)if(segment.length>1){L.polyline(segment,{color:'#fff',weight:8,opacity:.95,interactive:false}).addTo(layer);L.polyline(segment,{color:colors.recorded,weight:5,opacity:.95}).bindPopup('Secuencia de posiciones GPS registradas').addTo(layer);}
  for(const link of quality.links.filter(l=>l.kind==='gap')){const points=[link.a.xy,link.b.xy];L.polyline(points,{color:'#fff',weight:7,opacity:.9,interactive:false}).addTo(layer);L.polyline(points,{color:colors.gap,weight:4,dashArray:'9 8',opacity:.95}).bindPopup('<strong>Conexión orientativa entre dos registros GPS</strong><br>'+time(link.a.t)+' → '+time(link.b.t)+'<br>No hay puntos suficientes para conocer el camino exacto en este intervalo.').addTo(layer);}
  for(const p of quality.samples)L.circleMarker(p.xy,{radius:3.5,color:'#163d80',weight:1,fillColor:'#6dd9ff',fillOpacity:.95}).bindPopup('<strong>'+(p.source==='MARCACION'?'Marcación con GPS':'Punto GPS registrado')+'</strong><br>'+time(p.t)).addTo(layer);
  if(quality.samples.length){const first=quality.samples[0],last=quality.samples.at(-1);for(const [p,label,color]of [[first,'Primer GPS registrado','#059669'],[last,'Último GPS registrado','#dc2626']])L.circleMarker(p.xy,{radius:7,color:'#fff',weight:2,fillColor:color,fillOpacity:1}).bindPopup('<strong>'+label+'</strong><br>'+time(p.t)).addTo(layer);}
  function marker(link,point,a,b){const kind=link.kind,color=colors[kind];L.marker(point,{keyboard:false,icon:L.divIcon({className:'tracking-direction-arrow',iconSize:[24,24],iconAnchor:[12,12],html:'<svg aria-hidden="true" viewBox="0 0 24 24" width="24" height="24" style="transform:rotate('+angle(a,b)+'deg);filter:drop-shadow(0 1px 2px #0008)"><path d="M4 4 L21 12 L4 20 L9 12 Z" fill="'+color+'" stroke="white" stroke-width="2" stroke-linejoin="round"/></svg>'})}).bindTooltip(kind==='gap'?'Sentido entre registros · intervalo sin GPS':'Sentido del recorrido · orden de hora').addTo(arrows);}
  function paintArrows(){if(disposed)return;arrows.clearLayers();let until=55,count=0,previous=null,previousKind=null,best=null;const bounds=map.getBounds().pad(.15);
   for(const link of quality.links){if(previous!==link.a||previousKind!==link.kind)until=55;previous=link.b;previousKind=link.kind;if(window.DoctorRouteQuality.distance(link.a.xy,link.b.xy)<8)continue;const a=map.latLngToLayerPoint(link.a.xy),b=map.latLngToLayerPoint(link.b.xy),length=Math.hypot(b.x-a.x,b.y-a.y);if(length<.1)continue;
    const mid=map.layerPointToLatLng([(a.x+b.x)/2,(a.y+b.y)/2]);if(length>=12&&bounds.contains(mid)&&(!best||length>best.length))best={link,a,b,mid,length};
    while(until<=length&&count<120){const f=until/length,point=map.layerPointToLatLng([a.x+(b.x-a.x)*f,a.y+(b.y-a.y)*f]);if(bounds.contains(point)){marker(link,point,a,b);count++;}until+=85;}until=Math.max(1,until-length);if(count>=120)break;
   }
   if(!count&&best)marker(best.link,best.mid,best.a,best.b);
  }
  function dispose(){if(disposed)return;disposed=true;map.off('zoomend moveend',paintArrows);map.off('unload',dispose);arrows.clearLayers();}
  map.on('zoomend moveend',paintArrows);map.on('unload',dispose);paintArrows();return dispose;
 }
 window.DoctorRoutePainter={draw,angle};
})();
