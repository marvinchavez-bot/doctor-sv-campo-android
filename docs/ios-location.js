/* Entrada de ubicación para Safari. Las marcaciones conservan la validación del servidor. */
(() => {
  if (window.DoctorAndroid || window.DoctorAPK) return;
  const linkMode = new URLSearchParams(location.search).get("ios") === "1";
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  if (!ios && !linkMode) return;
  document.documentElement.classList.add("dsv-ios-location");

  const direct = "https://marvinchavez-bot.github.io/doctor-sv-campo-android/?ios=1";
  const login = document.getElementById("login");
  const app = document.getElementById("app");
  const content = document.getElementById("content");
  const fieldViews = new Set(["home", "personalDashboard", "miDashboard", "tracking", "jornada"]);
  const fieldRoles = new Set(["visitador", "supervisor"]);
  const readUser = () => state?.user;
  const isFieldUser = user => fieldRoles.has(user?.accessRole || user?.role);

  function createPanel() {
    const panel = document.createElement("section");
    panel.className = "ios-location-panel";
    panel.innerHTML = '<strong>Ubicación para Tracking y jornada</strong>' +
      '<p role="status"></p><button type="button" class="outline"></button>';
    return panel;
  }
  const panel = createPanel();
  const notice = panel.querySelector("p");
  const button = panel.querySelector("button");
  const framed = window.top !== window.self;
  if (framed) window.DoctorIOSDirectRequired = true;
  const stateText = "Activa Ubicación precisa. Para registrar el recorrido, mantén Safari abierto y la pantalla encendida.";
  let lastContext;

  const style = document.createElement("style");
  style.textContent = ".ios-location-panel{padding:12px 14px;margin:12px 0;border:1px solid var(--line,#c9d9ea);border-radius:12px;background:var(--card,#fff);color:var(--ink,#183252);text-align:left;max-width:55rem}.ios-location-panel p{margin:5px 0 10px;font-size:.89rem}.ios-location-panel button,.ios-location-panel a{min-height:42px;display:inline-flex;align-items:center}.ios-location-panel[hidden]{display:none!important}:is(html.theme-dark,html.dsv-dark,body.hub-dark) .ios-location-panel{background:#151f2d;color:#ecf4ff;border-color:#344a64}";
  document.head.append(style);

  if (framed) {
    const link = document.createElement("a");
    link.href = direct;
    link.target = "_blank";
    link.rel = "noopener";
    link.textContent = "Abrir Doctor SV y permitir ubicación";
    button.replaceWith(link);
  }

  function updatePanel() {
    const user = readUser();
    const signedIn = user && !app.classList.contains("hidden");
    const place = signedIn && isFieldUser(user) && fieldViews.has(view) ? "field" :
      !signedIn && !login.classList.contains("hidden") ? "login" : null;
    panel.hidden = !place;
    if (!place) return;
    const host = place === "field" ? content : login.querySelector(".dsv-login-fields,.login-box") || login;
    const tracking = place === "field" && view === "tracking" ? content.querySelector(".visitor-tracking") : null;
    if (tracking) {
      const status = tracking.querySelector("#tracking-status");
      if (panel.parentElement !== tracking) {
        if (status) status.after(panel); else tracking.prepend(panel);
      }
    } else if (panel.parentElement !== host) host.prepend(panel);
    const context = place === "field" ? token : "login";
    if (context === lastContext) return;
    lastContext = context;
    notice.textContent = framed ? "Estás dentro de Apps Script. Abre Doctor SV en una pestaña directa de Safari para activar el GPS, iniciar Tracking o marcar Jornada." : stateText;
    button.textContent = place === "field" ? "Comprobar ubicación" : "Permitir ubicación";
  }

  function requestPermission() {
    if (window.isSecureContext === false || !navigator.geolocation) {
      return Promise.reject(new Error("Abre el enlace HTTPS directamente en Safari."));
    }
    return new Promise((resolve, reject) => navigator.geolocation.getCurrentPosition(resolve, reject, {
      enableHighAccuracy: true, maximumAge: 0, timeout: 25000
    }));
  }

  button.addEventListener("click", async () => {
    const user = readUser();
    const session = token;
    const active = () => token === session && readUser()?.id === user?.id;
    button.disabled = true;
    notice.textContent = "Esperando ubicación de Safari…";
    try {
      if (isFieldUser(user) && typeof qaGeoRequest === "function" && typeof qaGeoPaint === "function") {
        const gps = await getGPS({fresh:true});
        if (!active()) return;
        const status = await qaGeoRequest("ubicacion", {gps});
        if (!active()) return;
        qaGeoPaint(status);
        notice.textContent = status.dentro ?
          "Ubicación confirmada en un sitio válido. Ya puedes usar las acciones disponibles de Tracking y Jornada." :
          "Safari tiene acceso al GPS. Según la comprobación, estás fuera del sitio autorizado para iniciar.";
      } else {
        await requestPermission();
        if (active()) notice.textContent = "Ubicación habilitada. Inicia sesión para comprobar tu sitio y registrar tu jornada.";
      }
    } catch (error) {
      if (!active()) return;
      if (error?.code === 1) {
        notice.textContent = "Safari bloqueó la ubicación. Abre Configuración del sitio web → Ubicación, elige Preguntar o Permitir y vuelve a pulsar el botón.";
      } else if (error?.code === 2 || error?.code === 3) {
        notice.textContent = "No se obtuvo una ubicación. Activa Localización y Ubicación precisa, busca mejor señal y vuelve a intentar.";
      } else {
        notice.textContent = error.message || "No se pudo comprobar la ubicación. Vuelve a intentar.";
      }
    } finally {
      button.disabled = false;
    }
  });

  const layout = new MutationObserver(updatePanel);
  layout.observe(login, {attributes:true, attributeFilter:["class"], childList:true, subtree:true});
  layout.observe(app, {attributes:true, attributeFilter:["class"]});
  layout.observe(content, {childList:true});
  updatePanel();
})();
