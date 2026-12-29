package br.com.controlecartao.captura;

import android.app.job.JobInfo;
import android.app.job.JobScheduler;
import android.content.ComponentName;
import android.content.Context;

import org.json.JSONObject;

import java.io.IOException;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Envia a fila para a API. O que falhar fica guardado e é tentado de novo. */
final class Envio {
    static final int JOB = 1;

    // A API pode levar alguns segundos para acordar.
    private static final int ESPERA_MS = 45_000;
    private static final ExecutorService EXECUTOR = Executors.newSingleThreadExecutor();

    private Envio() {
    }

    /** Agenda a repetição antes de tentar: se o Android encerrar o app no meio, a compra não se perde. */
    static void enviar(Context contexto) {
        Context app = contexto.getApplicationContext();
        agendar(app);
        executar(app, null);
    }

    static void executar(Context contexto, Runnable aoTerminar) {
        EXECUTOR.execute(() -> {
            try {
                enviarFila(contexto);
            } finally {
                if (aoTerminar != null) aoTerminar.run();
            }
        });
    }

    private static void agendar(Context contexto) {
        contexto.getSystemService(JobScheduler.class).schedule(
                new JobInfo.Builder(JOB, new ComponentName(contexto, EnvioJob.class))
                        .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
                        .setMinimumLatency(2 * 60_000)
                        .setBackoffCriteria(2 * 60_000, JobInfo.BACKOFF_POLICY_LINEAR)
                        .setPersisted(true)
                        .build());
    }

    private static void enviarFila(Context contexto) {
        Fila fila = new Fila(contexto);
        String codigo = fila.codigo();
        if (codigo.isEmpty()) {
            fila.salvarSituacao("Falta colar o código de captura.");
            return;
        }

        for (JSONObject item : fila.pendentes()) {
            int status;
            try {
                status = postar(codigo, item);
            } catch (IOException e) {
                fila.salvarSituacao("Sem conexão com o servidor. O app tenta de novo sozinho.");
                return;
            }

            if (status == 201) {
                fila.remover(item.optString("id"));
                fila.salvarSituacao("Última compra enviada em "
                        + new SimpleDateFormat("dd/MM 'às' HH:mm", Locale.ROOT).format(new Date()) + ".");
            } else if (status == 401) {
                fila.salvarSituacao("Código recusado. Gere outro no app Cartões e cole aqui.");
                return;
            } else if (status >= 500) {
                fila.salvarSituacao("O servidor ou o banco está fora do ar. O app tenta de novo sozinho.");
                return;
            } else {
                fila.salvarSituacao("O servidor não aceitou uma compra (erro " + status + "). O app tenta de novo sozinho.");
            }
        }
    }

    private static int postar(String codigo, JSONObject item) throws IOException {
        HttpURLConnection conexao = (HttpURLConnection) new URL(BuildConfig.API).openConnection();
        try {
            conexao.setRequestMethod("POST");
            conexao.setConnectTimeout(ESPERA_MS);
            conexao.setReadTimeout(ESPERA_MS);
            conexao.setInstanceFollowRedirects(false);
            conexao.setDoOutput(true);
            conexao.setRequestProperty("Content-Type", "application/json");
            conexao.setRequestProperty("Authorization", "Bearer " + codigo);
            try (OutputStream saida = conexao.getOutputStream()) {
                saida.write(item.toString().getBytes(StandardCharsets.UTF_8));
            }
            return conexao.getResponseCode();
        } finally {
            conexao.disconnect();
        }
    }
}
