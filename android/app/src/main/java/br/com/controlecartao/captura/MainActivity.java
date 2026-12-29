package br.com.controlecartao.captura;

import android.app.Activity;
import android.app.NotificationManager;
import android.content.ComponentName;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.os.PowerManager;
import android.provider.Settings;
import android.view.View;
import android.view.WindowInsets;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

/** Tela única: três passos de configuração e a situação dos envios. */
public class MainActivity extends Activity {
    private Fila fila;
    private EditText codigo;
    private TextView passoCodigo;
    private TextView passoAcesso;
    private TextView passoBateria;
    private TextView situacao;
    private LinearLayout coluna;

    // Guardado em campo: o Android só mantém referência fraca a este ouvinte.
    private final SharedPreferences.OnSharedPreferenceChangeListener aoMudar =
            (dados, nome) -> runOnUiThread(this::atualizar);

    @Override
    protected void onCreate(Bundle estado) {
        super.onCreate(estado);
        fila = new Fila(this);

        coluna = new LinearLayout(this);
        coluna.setOrientation(LinearLayout.VERTICAL);
        int margem = dp(20);
        coluna.setPadding(margem, margem, margem, margem);

        ScrollView rolagem = new ScrollView(this);
        rolagem.setBackgroundColor(Color.WHITE);
        rolagem.setClipToPadding(false);
        rolagem.addView(coluna);
        rolagem.setOnApplyWindowInsetsListener((v, bordas) -> {
            v.setPadding(0, bordas.getSystemWindowInsetTop(), 0, bordas.getSystemWindowInsetBottom());
            return bordas;
        });
        setContentView(rolagem);
        getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR);

        texto("Captura Cartões", 26, true);
        texto("Lê as compras avisadas pelo Samsung Wallet e envia para revisão no app Cartões. "
                + "As notificações dos outros apps são ignoradas.", 16, false);

        passoCodigo = texto("", 19, true);
        texto("No app Cartões, abra Para Revisar > Configurar, gere o código e cole aqui.", 16, false);
        codigo = new EditText(this);
        codigo.setHint("Código de captura");
        codigo.setSingleLine(true);
        codigo.setTextSize(16);
        codigo.setText(fila.codigo());
        coluna.addView(codigo);
        botao("Salvar código", v -> salvar());

        passoAcesso = texto("", 19, true);
        texto("Ative Captura Cartões na lista. Se o Android disser que a configuração é restrita, toque em "
                + "\"Abrir dados do app\", depois nos três pontos e em \"Permitir configurações restritas\".", 16, false);
        botao("Abrir acesso às notificações", v ->
                abrir(new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS)));
        botao("Abrir dados do app", v -> abrir(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                Uri.fromParts("package", getPackageName(), null))));

        passoBateria = texto("", 19, true);
        texto("Em \"Abrir dados do app\", toque em Bateria e escolha \"Sem restrições\", para o celular não "
                + "encerrar a captura.", 16, false);

        texto("Situação", 19, true);
        situacao = texto("", 16, false);
        botao("Enviar compra de teste", v -> testar());
        botao("Tentar enviar agora", v -> Envio.enviar(this));
    }

    @Override
    protected void onResume() {
        super.onResume();
        getSharedPreferences("captura", MODE_PRIVATE).registerOnSharedPreferenceChangeListener(aoMudar);
        atualizar();
    }

    @Override
    protected void onPause() {
        getSharedPreferences("captura", MODE_PRIVATE).unregisterOnSharedPreferenceChangeListener(aoMudar);
        super.onPause();
    }

    private void salvar() {
        // Aceita também o valor "Bearer ..." copiado da tela de configuração.
        String valor = codigo.getText().toString().trim().replaceFirst("(?i)^bearer\\s+", "");
        if (!valor.matches("[0-9a-f]{48}")) {
            avisar("Código incompleto. Copie de novo no app Cartões.");
            return;
        }
        fila.salvarCodigo(valor);
        codigo.setText(valor);
        avisar("Código salvo");
        if (!fila.pendentes().isEmpty()) Envio.enviar(this);
    }

    private void testar() {
        if (fila.codigo().isEmpty()) {
            avisar("Salve o código primeiro");
            return;
        }
        fila.adicionar("Teste", "Cartão de teste\nLOJA TESTE R$ 1,00",
                System.currentTimeMillis());
        fila.salvarSituacao("Enviando…");
        Envio.enviar(this);
    }

    private void atualizar() {
        boolean acesso = getSystemService(NotificationManager.class)
                .isNotificationListenerAccessGranted(new ComponentName(this, LeitorNotificacoes.class));
        boolean bateria = getSystemService(PowerManager.class).isIgnoringBatteryOptimizations(getPackageName());
        passo(passoCodigo, "1. Código", !fila.codigo().isEmpty());
        passo(passoAcesso, "2. Acesso às notificações", acesso);
        passo(passoBateria, "3. Bateria sem restrições", bateria);

        int pendentes = fila.pendentes().size();
        String espera = pendentes == 0 ? "" : pendentes == 1
                ? "\n1 compra aguardando envio." : "\n" + pendentes + " compras aguardando envio.";
        situacao.setText(fila.situacao() + espera);
    }

    private void passo(TextView campo, String nome, boolean pronto) {
        campo.setText(nome + (pronto ? ": pronto" : ": falta fazer"));
        campo.setTextColor(Color.parseColor(pronto ? "#15803D" : "#B45309"));
    }

    private TextView texto(String conteudo, int tamanho, boolean titulo) {
        TextView campo = new TextView(this);
        campo.setText(conteudo);
        campo.setTextSize(tamanho);
        campo.setTextColor(Color.parseColor("#111827"));
        if (titulo) campo.setTypeface(campo.getTypeface(), android.graphics.Typeface.BOLD);
        campo.setPadding(0, dp(titulo ? 22 : 6), 0, dp(4));
        coluna.addView(campo);
        return campo;
    }

    private void botao(String nome, View.OnClickListener acao) {
        Button campo = new Button(this);
        campo.setText(nome);
        campo.setAllCaps(false);
        campo.setTextSize(16);
        campo.setMinHeight(dp(52));
        campo.setOnClickListener(acao);
        coluna.addView(campo);
    }

    private void abrir(Intent destino) {
        try {
            startActivity(destino);
        } catch (android.content.ActivityNotFoundException e) {
            avisar("Abra pelas Configurações do celular");
        }
    }

    private void avisar(String mensagem) {
        Toast.makeText(this, mensagem, Toast.LENGTH_LONG).show();
    }

    private int dp(int valor) {
        return Math.round(valor * getResources().getDisplayMetrics().density);
    }
}
