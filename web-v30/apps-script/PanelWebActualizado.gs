/** Entrada institucional al panel publicado. Conserva doPost y el archivo diario. */
function panelWebActualizado_() {
  var origen = 'https://marvinchavez-bot.github.io/doctor-sv-campo-android/';
  var revision = 'web30-r7103';
  var cache = CacheService.getScriptCache();
  var clave = 'panel-html-' + revision;
  var cantidad = Number(cache.get(clave) || 0);
  var comprimido = '';
  for (var i = 0; i < cantidad; i++) {
    var parte = cache.get(clave + '-' + i);
    if (!parte) { comprimido = ''; break; }
    comprimido += parte;
  }
  var html;
  if (comprimido) {
    try { html = Utilities.ungzip(Utilities.newBlob(Utilities.base64Decode(comprimido), 'application/x-gzip', 'panel.html.gz')).getDataAsString('UTF-8'); } catch (errorCache) { comprimido = ''; }
  }
  if (!html) {
    var respuesta = UrlFetchApp.fetch(origen + '?revision=' + revision, {
      headers: {'Cache-Control': 'no-cache'}, muteHttpExceptions: true
    });
    html = respuesta.getContentText('UTF-8');
    if (respuesta.getResponseCode() !== 200 || !/name="doctorsv-web-revision" content="web30-r[0-9]+"/.test(html)) {
      throw new Error('No se pudo obtener el panel actualizado. Vuelve a cargar la página.');
    }
    html = html.replace(/<head>/i, '<head><base href="' + origen + '" target="_top">');
    comprimido = Utilities.base64Encode(Utilities.gzip(Utilities.newBlob(html, 'text/html')).getBytes());
    var partes = {};
    cantidad = Math.ceil(comprimido.length / 80000);
    for (var j = 0; j < cantidad; j++) partes[clave + '-' + j] = comprimido.slice(j * 80000, (j + 1) * 80000);
    partes[clave] = String(cantidad);
    cache.putAll(partes, 60);
  }
  return HtmlService.createHtmlOutput(html).setTitle('Doctor SV Campo')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1, viewport-fit=cover');
}
