const MANIFEST='https://raw.githubusercontent.com/marvinchavez-bot/doctor-sv-campo-android/main/update.json';
let cached=null,expires=0,inflight=null;
export function validAndroidRelease(value){
 return !!value&&/^\d+(?:\.\d+){1,3}$/.test(value.versionName)&&Number.isSafeInteger(value.versionCode)&&value.versionCode>0&&/^[a-f0-9]{64}$/.test(value.sha256||'')&&value.url==='https://github.com/marvinchavez-bot/doctor-sv-campo-android/releases/download/v'+value.versionName+'/DoctorSV-Campo-'+value.versionName+'.apk';
}
export async function publishedAndroidRelease(fallback){
 if(cached&&Date.now()<expires&&(!validAndroidRelease(fallback)||fallback.versionCode<=cached.versionCode))return {...cached};
 if(!inflight)inflight=(async()=>{try{const r=await fetch(MANIFEST+'?t='+Date.now(),{headers:{Accept:'application/json'},cache:'no-store',signal:AbortSignal.timeout(5000)});if(!r.ok)throw Error('No se pudo consultar la publicación Android');let value=await r.json();if(validAndroidRelease(fallback)&&(!validAndroidRelease(value)||fallback.versionCode>value.versionCode))value=fallback;if(!validAndroidRelease(value))throw Error('El manifiesto Android no es válido');cached={versionName:value.versionName,versionCode:value.versionCode,url:value.url,sha256:value.sha256,notes:String(value.notes||'').slice(0,2000),source:'github'};expires=Date.now()+60000;return {...cached};}catch(error){if(cached)return {...cached};if(validAndroidRelease(fallback))return {...fallback,source:'configured'};throw Error('No se pudo verificar la versión Android publicada. Intenta nuevamente.');}finally{inflight=null;}})();
 return inflight;
}

