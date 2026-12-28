const fs=require('fs'),path=require('path');
const root=path.resolve(__dirname,'..'),repo=path.resolve(root,'..'),source=path.join(repo,'docs'),out=path.join(root,'app/src/main/assets');
fs.mkdirSync(out,{recursive:true});fs.cpSync(source,out,{recursive:true});
const bootstrap=fs.readFileSync(path.join(root,'ui/native-bootstrap.js'),'utf8'),field=fs.readFileSync(path.join(root,'ui/field30.js'),'utf8');
const gradle=fs.readFileSync(path.join(root,'app/build.gradle'),'utf8'),version=gradle.match(/versionName '([^']+)'/)[1],code=Number(gradle.match(/versionCode (\d+)/)[1]);
let html=fs.readFileSync(path.join(out,'index.html'),'utf8');
html=html.replace('<head>','<head><script>'+bootstrap+'</script>');
html=html.replace('<script>window.doctorSessionStore=sessionStorage;</script>','');
html=html.replace(/\b(?:1\.0\.0\.\d+|1\.29)\b/g,version);
fs.writeFileSync(path.join(out,'index.html'),html);
fs.appendFileSync(path.join(out,'panel-p4.js'),'\n'+field);
let client=fs.readFileSync(path.join(out,'vendor/doctor/gestion.js'),'utf8').replace(/\r\n/g,'\n');
client=client.replace('setInterval(()=>{if(state?.track&&!document.hidden)decorateTrackingLock();},1000);','');
const start=client.indexOf('setInterval(()=>{\n uiLiveConnect();');if(start>=0){const candidates=['},1000);','},60000);'].map(end=>({at:client.indexOf(end,start),size:end.length})).filter(x=>x.at>=0).sort((a,b)=>a.at-b.at);if(!candidates.length)throw Error('No se pudo identificar el temporizador de seguridad');client=client.slice(0,start)+client.slice(candidates[0].at+candidates[0].size);}
client=client.replace(/globalThis.APP_VERSION=Object.freeze\([^\n]+/, 'globalThis.APP_VERSION=Object.freeze('+JSON.stringify({name:version,code,date:'2026-12-12'})+');');
// The remaining management notification poll runs every 90 s, not every second.
client=client.replace('},1000);\ndocument.addEventListener(\'click\',event=>{\n const toggle=', '},90000);\ndocument.addEventListener(\'click\',event=>{\n const toggle=');
client+='\n'+fs.readFileSync(path.join(source,'vendor/doctor/salas-foco-gestion.js'),'utf8');
fs.writeFileSync(path.join(out,'vendor/doctor/gestion.js'),client);
let planner=fs.readFileSync(path.join(out,'vendor/doctor/planner.js'),'utf8');
// Form reports are independent of GPS; only tracking and verified site marking need it.
planner=planner.replace("if(!s.dbid){status.textContent='Obteniendo ubicación…';", "if(false){status.textContent='Obteniendo ubicación…';");
planner+='\n'+fs.readFileSync(path.join(source,'vendor/doctor/salas-foco.js'),'utf8');
fs.writeFileSync(path.join(out,'vendor/doctor/planner.js'),planner);
const bad=[];function scan(d){for(const e of fs.readdirSync(d,{withFileTypes:true})){const p=path.join(d,e.name);if(e.isDirectory())scan(p);else if(/\.(js|html)$/.test(p)&&/https:[^\s'"<>]*\/functions\/v1\//.test(fs.readFileSync(p,'utf8')))bad.push(path.relative(out,p));}}scan(out);if(bad.length)throw Error('Endpoint Edge en assets: '+bad.join(','));
console.log('Assets Android '+version+' preparados; sin endpoints Edge y sin sondeos duplicados de un segundo.');
