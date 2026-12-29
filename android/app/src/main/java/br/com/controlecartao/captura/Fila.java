package br.com.controlecartao.captura;

import android.content.Context;
import android.content.SharedPreferences;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

/** Código de captura, situação e compras que ainda não chegaram ao servidor. */
final class Fila {
    private static final int LIMITE = 300;
    private static final int LIMITE_VISTOS = 60;
    private static final long REPETICAO_MS = 30_000;
    private static final Object TRAVA = new Object();

    private final SharedPreferences dados;

    Fila(Context contexto) {
        dados = contexto.getApplicationContext().getSharedPreferences("captura", Context.MODE_PRIVATE);
    }

    String codigo() {
        return dados.getString("codigo", "");
    }

    void salvarCodigo(String codigo) {
        dados.edit().putString("codigo", codigo).commit();
    }

    String situacao() {
        return dados.getString("situacao", "Nenhuma compra enviada ainda.");
    }

    void salvarSituacao(String texto) {
        dados.edit().putString("situacao", texto).commit();
    }

    /**
     * O Android avisa de novo quando uma notificação é atualizada ou o serviço reinicia.
     * Devolve true só na primeira vez de cada aviso.
     */
    boolean primeiraVez(String chave, String texto, long quando) {
        synchronized (TRAVA) {
            String id = Integer.toHexString((chave + "|" + texto).hashCode());
            JSONArray vistos = ler("vistos");
            JSONArray novos = new JSONArray();
            for (int i = Math.max(0, vistos.length() - LIMITE_VISTOS); i < vistos.length(); i++) {
                String[] visto = vistos.optString(i).split("@");
                if (visto.length == 2 && visto[0].equals(id)
                        && Math.abs(quando - Long.parseLong(visto[1])) < REPETICAO_MS) {
                    return false;
                }
                novos.put(vistos.optString(i));
            }
            novos.put(id + "@" + quando);
            dados.edit().putString("vistos", novos.toString()).commit();
            return true;
        }
    }

    void adicionar(String origem, String texto, long quando) {
        synchronized (TRAVA) {
            try {
                JSONArray fila = ler("fila");
                // O id permite reenviar sem duplicar, e a data preserva o momento da compra.
                fila.put(new JSONObject()
                        .put("id", UUID.randomUUID().toString())
                        .put("origem", origem)
                        .put("texto", texto)
                        .put("data", Instant.ofEpochMilli(quando).toString()));
                while (fila.length() > LIMITE) fila.remove(0);
                dados.edit().putString("fila", fila.toString()).commit();
            } catch (JSONException e) {
                throw new IllegalStateException(e);
            }
        }
    }

    List<JSONObject> pendentes() {
        synchronized (TRAVA) {
            List<JSONObject> itens = new ArrayList<>();
            JSONArray fila = ler("fila");
            for (int i = 0; i < fila.length(); i++) {
                JSONObject item = fila.optJSONObject(i);
                if (item != null) itens.add(item);
            }
            return itens;
        }
    }

    void remover(String id) {
        synchronized (TRAVA) {
            JSONArray fila = ler("fila");
            JSONArray restante = new JSONArray();
            for (int i = 0; i < fila.length(); i++) {
                JSONObject item = fila.optJSONObject(i);
                if (item != null && !id.equals(item.optString("id"))) restante.put(item);
            }
            dados.edit().putString("fila", restante.toString()).commit();
        }
    }

    private JSONArray ler(String nome) {
        try {
            return new JSONArray(dados.getString(nome, "[]"));
        } catch (JSONException e) {
            return new JSONArray();
        }
    }
}
