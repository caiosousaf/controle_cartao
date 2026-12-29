package br.com.controlecartao.captura;

import android.app.Notification;
import android.os.Bundle;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;

/**
 * Lê só as notificações do Samsung Wallet que trazem um valor em reais.
 * O Android entrega todas; as dos outros apps são ignoradas antes de o texto ser lido.
 */
public class LeitorNotificacoes extends NotificationListenerService {

    @Override
    public void onListenerConnected() {
        // Recupera o que chegou enquanto o serviço estava parado e ainda está na barra.
        StatusBarNotification[] ativas = getActiveNotifications();
        if (ativas == null) return;
        for (StatusBarNotification notificacao : ativas) onNotificationPosted(notificacao);
    }

    @Override
    public void onNotificationPosted(StatusBarNotification notificacao) {
        if (notificacao == null || !notificacao.getPackageName().startsWith(BuildConfig.PACOTE)) return;

        Fila fila = new Fila(this);
        // Sem código, o app ainda não foi ligado: não guarda nada.
        if (fila.codigo().isEmpty()) return;

        Bundle extras = notificacao.getNotification().extras;
        String titulo = texto(extras, Notification.EXTRA_TITLE);
        String corpo = texto(extras, Notification.EXTRA_TEXT);
        if (!corpo.contains("R$")) corpo = texto(extras, Notification.EXTRA_BIG_TEXT);

        String completo = (titulo + "\n" + corpo).trim();
        if (!completo.contains("R$")) return;
        if (!fila.primeiraVez(notificacao.getKey(), completo, notificacao.getPostTime())) return;

        fila.adicionar("SamsungWallet", completo, notificacao.getPostTime());
        Envio.enviar(this);
    }

    private static String texto(Bundle extras, String nome) {
        CharSequence valor = extras.getCharSequence(nome);
        return valor == null ? "" : valor.toString().trim();
    }
}
