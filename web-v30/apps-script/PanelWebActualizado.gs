/** Entrada institucional al panel publicado. Conserva doPost y el archivo diario. */
function panelWebActualizado_() {
  var origen = 'https://marvinchavez-bot.github.io/doctor-sv-campo-android/';
  var revision = 'web30-r64';
  var cache = CacheService.getScriptCache();
  var clave = 'panel-html-' + revision;
  var comprimido = cache.get(clave);
  var html;
  if (comprimido) {
    html = Utilities.ungzip(Utilities.newBlob(Utilities.base64Decode(comprimido))).getDataAsString('UTF-8');
  } else {
    var respuesta = UrlFetchApp.fetch(origen + '?revision=' + revision, {
      headers: {'Cache-Control': 'no-cache'}, muteHttpExceptions: true
    });
    html = respuesta.getContentText('UTF-8');
    if (respuesta.getResponseCode() !== 200 || html.indexOf('content="' + revision + '"') < 0) {
      throw new Error('No se pudo obtener el panel actualizado. Vuelve a cargar la página.');
    }
    html = html.replace(/<head>/i, '<head><base href="' + origen + '" target="_top">');
    comprimido = Utilities.base64Encode(Utilities.gzip(Utilities.newBlob(html, 'text/html')).getBytes());
    if (comprimido.length < 95000) cache.put(clave, comprimido, 60);
  }
  return HtmlService.createHtmlOutput(html).setTitle('Doctor SV Campo')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1, viewport-fit=cover');
}
