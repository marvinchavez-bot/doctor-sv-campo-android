window.DoctorAPK=true;
// One native update entrypoint: prevent legacy modals from hiding the download.
window.addEventListener('click',function(event){const button=event.target.closest('[data-cmd="updates"],[data-phone-download],[data-module-update]');if(!button)return;event.preventDefault();event.stopImmediatePropagation();window.doctorNative('updates').catch(error=>window.alert(error.message));},true);

(function () {
  const pending = new Map();
  let sequence = 0;
  let gpsInFlight = null;
  window.doctorNative = function (method, data) {
    if (method === 'gps' && gpsInFlight) return gpsInFlight;
    const task = new Promise((resolve, reject) => {
      const id = String(++sequence);
      const timer = setTimeout(() => {
        pending.delete(id);
        reject(new Error("Android no respondi\u00f3. Revisa permisos y conexi\u00f3n; los puntos se conservan."));
      }, method === 'gps' ? 55000 : 180000);
      pending.set(id, {
        resolve,
        reject,
        timer
      });
      DoctorAndroid.postMessage(JSON.stringify({
        id,
        method,
        data: data || {}
      }));
    });
    if (method !== 'gps') return task;
    const shared = task.finally(() => { if (gpsInFlight === shared) gpsInFlight = null; });
    gpsInFlight = shared;
    return shared;
  };
  window.doctorNativeReply = function (message) {
    const p = pending.get(message.id);
    if (!p) return;
    pending.delete(message.id);
    clearTimeout(p.timer);
    message.ok ? p.resolve(message.result) : p.reject(new Error(message.error));
  };
  try {
    sessionStorage.setItem("doctor.device", DoctorAndroid.deviceId());
  } catch (_) {}
  window.doctorSessionStore = {
    getItem() {
      return (DoctorAndroid.sessionToken()||"").replace(/^v2:/,"");
    },
    setItem(key, token) {
      if (!DoctorAndroid.saveSession("v2:"+token.replace(/^v2:/,""))) throw new Error("No se pudo guardar la sesi\u00f3n en el tel\u00e9fono.");
    },
    removeItem() {
      DoctorAndroid.saveSession("");
    }
  };
  window.google = {
    script: {
      run: {
        withSuccessHandler(ok) {
          return {
            withFailureHandler(bad) {
              return new Proxy({}, {
                get: (_, name) => (...args) => window.doctorNative("rpc", {
                  name,
                  args
                }).then(ok, bad)
              });
            }
          };
        }
      }
    }
  };
})();

const native29=window.doctorNative;
window.doctorNative=function(method,data){if(method==='rpc'&&window.DoctorDirect)return window.DoctorDirect.bridge(data.name,data.args);return native29(method,data);};
document.addEventListener('click',event=>{const b=event.target.closest('[data-cmd]');if(!b||!window.DoctorField29||!['mark','startTrack','resumeTrack','stopTrack','logout'].includes(b.dataset.cmd))return;event.preventDefault();event.stopImmediatePropagation();if(!b.disabled)void window.DoctorField29.execute(b.dataset.cmd,b);},true);
