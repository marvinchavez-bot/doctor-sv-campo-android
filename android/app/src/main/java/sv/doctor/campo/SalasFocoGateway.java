package sv.doctor.campo;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import org.json.JSONObject;

final class SalasFocoGateway {
    private static final String ENDPOINT =
        "https://script.google.com/macros/s/AKfycbx676XFPljcZi9vwElD5dpUnOxfxRFvGNtFdhZb2m0N8V1fQ8c-6ChXT1LWcqNnoiIO/exec?operacion=salas-foco";

    static JSONObject submit(JSONObject request) throws Exception {
        final byte[] body = request.toString().getBytes(StandardCharsets.UTF_8);
        if (body.length > 6800000) throw new IllegalArgumentException("Las fotos superan el tamaño permitido.");
        URL target = new URL(ENDPOINT);
        for (int hop = 0; hop < 4; hop++) {
            HttpURLConnection connection = (HttpURLConnection)target.openConnection();
            try {
                connection.setConnectTimeout(20000);
                connection.setReadTimeout(110000);
                connection.setInstanceFollowRedirects(false);
                if (hop == 0) {
                    connection.setRequestMethod("POST");
                    connection.setDoOutput(true);
                    connection.setRequestProperty("Content-Type", "text/plain; charset=UTF-8");
                    connection.setFixedLengthStreamingMode(body.length);
                    try (OutputStream out = connection.getOutputStream()) { out.write(body); }
                }
                int status = connection.getResponseCode();
                if (status == 302 || status == 303) {
                    target = new URL(target, connection.getHeaderField("Location"));
                    if (!"https".equals(target.getProtocol()) || !"script.googleusercontent.com".equals(target.getHost()))
                        throw new IllegalStateException("El servidor institucional requiere iniciar sesión o renovar el acceso.");
                    continue;
                }
                if (status != 200) throw new IllegalStateException("El servidor devolvió HTTP " + status + ".");
                try (InputStream stream = connection.getInputStream(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
                    byte[] chunk = new byte[4096];
                    for (int size; (size = stream.read(chunk)) != -1;) {
                        if (out.size() + size > 100000) throw new IllegalStateException("Respuesta de envío inválida.");
                        out.write(chunk, 0, size);
                    }
                    JSONObject response = new JSONObject(new String(out.toByteArray(), StandardCharsets.UTF_8));
                    if (!response.optBoolean("ok")) throw new IllegalStateException(response.optString("error", "El servidor no confirmó la visita."));
                    return response.getJSONObject("result");
                }
            } finally {
                connection.disconnect();
            }
        }
        throw new IllegalStateException("No se pudo confirmar el envío de la visita.");
    }

    private SalasFocoGateway() {}
}
