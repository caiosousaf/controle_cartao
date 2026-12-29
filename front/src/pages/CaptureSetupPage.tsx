import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Check, Copy } from 'lucide-react';
import { captureService, captureUrl } from '../services/captureService';
import { sync } from '../offline/sync';
import { errorMessage } from '../utils/format';

const box = 'bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-5 space-y-4';
const title = 'text-lg font-semibold text-gray-900 dark:text-white';
const text = 'text-sm text-gray-700 dark:text-gray-300';
const primary = 'px-4 py-3 text-sm font-semibold rounded-xl text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60';
const secondary =
  'px-4 py-2.5 text-sm font-medium rounded-xl text-gray-700 dark:text-gray-200 border border-gray-300 dark:border-gray-600 disabled:opacity-60';

const CopyField: React.FC<{ label: string; value: string }> = ({ label, value }) => {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    await navigator.clipboard.writeText(value);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };
  return (
    <div>
      <p className="text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">{label}</p>
      <div className="flex items-center gap-2 rounded-xl bg-gray-100 dark:bg-gray-900 pl-3 pr-1 py-1">
        <code className="flex-1 min-w-0 break-all text-sm text-gray-900 dark:text-gray-100">{value}</code>
        <button onClick={copy} aria-label={`Copiar ${label}`} className="p-2.5 rounded-lg text-gray-600 dark:text-gray-300">
          {copied ? <Check className="h-4 w-4 text-green-600" /> : <Copy className="h-4 w-4" />}
        </button>
      </div>
    </div>
  );
};

const ANDROID_APP =
  'https://github.com/caiosousaf/controle_cartao/releases/latest/download/captura-cartoes.apk';

const isApple = /iPhone|iPad|iPod/.test(navigator.userAgent);

const CaptureSetupPage: React.FC = () => {
  const [token, setToken] = useState('');
  const [phone, setPhone] = useState<'android' | 'iphone'>(isApple ? 'iphone' : 'android');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const run = async (action: () => Promise<string>) => {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      setMessage(await action());
    } catch (err) {
      setError(errorMessage(err, 'Não foi possível concluir'));
    } finally {
      setBusy(false);
    }
  };

  const generate = () => run(async () => {
    setToken(await captureService.createToken());
    return 'Código criado. O anterior, se existia, deixou de funcionar.';
  });
  const disable = () => run(async () => {
    await captureService.removeToken();
    setToken('');
    return 'Captura desligada. O código antigo não funciona mais.';
  });
  const test = () => run(async () => {
    await captureService.sendTest(token);
    await sync();
    return 'Funcionou: uma compra de teste de R$ 1,00 está em Para revisar. Pode descartá-la.';
  });

  const bearer = `Bearer ${token || 'SEU_CODIGO'}`;

  return (
    <div className="max-w-2xl mx-auto space-y-5">
      <div className="flex items-center gap-2">
        <Link to="/review" aria-label="Voltar" className="p-2 -ml-2 text-gray-600 dark:text-gray-400">
          <ArrowLeft className="h-6 w-6" />
        </Link>
        <h1 className="text-xl sm:text-2xl font-bold text-gray-900 dark:text-white">Captura automática</h1>
      </div>

      <section className={box}>
        <h2 className={title}>1. Código do celular</h2>
        <p className={text}>
          O código deixa a automação enviar compras para você revisar. Ele não dá acesso aos seus dados.
          Ele aparece uma vez só: copie antes de sair desta tela.
        </p>
        {!token && (
          <p className={text}>
            Já colou um código no celular? Ele continua valendo. Gerar outro faz o anterior parar de funcionar.
          </p>
        )}
        {token && <CopyField label="Código" value={token} />}
        <div className="flex flex-wrap gap-2">
          <button onClick={generate} disabled={busy} className={primary}>
            {token ? 'Gerar outro código' : 'Gerar código'}
          </button>
          {token && <button onClick={test} disabled={busy} className={secondary}>Enviar compra de teste</button>}
          <button onClick={disable} disabled={busy} className={secondary}>Desligar captura</button>
        </div>
        {message && <p role="status" className="text-sm text-green-700 dark:text-green-400">{message}</p>}
        {error && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{error}</p>}
      </section>

      <section className={box}>
        <h2 className={title}>2. Automação no celular</h2>
        <div className="flex gap-2" role="radiogroup" aria-label="Celular">
          {(['android', 'iphone'] as const).map((option) => (
            <button
              key={option}
              role="radio"
              aria-checked={phone === option}
              onClick={() => setPhone(option)}
              className={phone === option ? primary : secondary}
            >
              {option === 'android' ? 'Android' : 'iPhone'}
            </button>
          ))}
        </div>

        {phone === 'android' ? (
          <>
            <ol className={`${text} list-decimal pl-5 space-y-2`}>
              <li>
                No computador, baixe o app <b>Captura Cartões</b> e o Platform Tools do Google (que traz o <b>adb</b>).
              </li>
              <li>
                No celular, ative as Opções do desenvolvedor e a <b>Depuração USB</b>, conecte o cabo e autorize o
                computador.
              </li>
              <li>
                No computador, rode <b>adb install captura-cartoes.apk</b>. Depois, desligue a Depuração USB.
              </li>
              <li>Abra o app e cole o código gerado acima.</li>
              <li>
                Ative o acesso às notificações. Se o Android bloquear, siga a orientação do próprio app para permitir
                configurações restritas.
              </li>
              <li>Deixe a bateria do app como <b>Sem restrições</b>.</li>
              <li>Toque em <b>Enviar compra de teste</b> e confira em Para revisar.</li>
            </ol>
            <a href={ANDROID_APP} className={`${primary} inline-block`}>Baixar app para Android</a>
            <p className={text}>
              Baixar e instalar direto pelo celular costuma ser bloqueado no Brasil: o Google barra apps de fora da loja
              que leem notificações. Sem computador, use o MacroDroid, logo abaixo.
            </p>
            <p className={text}>
              Ele lê só os avisos do Samsung Wallet. Sem internet ou com o banco desligado, guarda a compra e envia depois.
            </p>
            <details>
              <summary className={`${text} cursor-pointer font-medium py-2`}>Prefiro usar o MacroDroid</summary>
              <div className="mt-3 space-y-4">
                <ol className={`${text} list-decimal pl-5 space-y-2`}>
                  <li>Instale o MacroDroid pela Play Store e crie uma macro.</li>
                  <li>
                    Em <b>Gatilhos</b>, escolha Notificação recebida e marque só o <b>Samsung Wallet</b> (ou a Carteira
                    do Google). No filtro de texto, use "contém" e escreva <b>R$</b>: o Samsung Wallet também manda avisos
                    vazios, e isso os ignora.
                  </li>
                  <li>Em <b>Ações</b>, escolha Solicitação HTTP, método <b>POST</b>, com o endereço abaixo.</li>
                  <li>Adicione um cabeçalho chamado <b>Authorization</b> com o valor abaixo.</li>
                  <li>
                    No corpo, use o tipo <b>text/plain</b>. Pelo botão "...", insira o título da notificação, pule uma
                    linha e insira o texto da notificação.
                  </li>
                  <li>
                    Opcional: para pegar também compras online e com o cartão físico, crie outra macro para o app do banco
                    e troque o final do endereço (por exemplo, <b>?origem=Santander</b>). Compras repetidas são juntadas.
                  </li>
                </ol>
                <CopyField label="Endereço" value={`${captureUrl}?origem=Carteira`} />
                <CopyField label="Authorization" value={bearer} />
                <p className={text}>
                  No MacroDroid, se o banco estiver desligado na hora da compra, a captura não é salva.
                </p>
              </div>
            </details>
          </>
        ) : (
          <>
            <ol className={`${text} list-decimal pl-5 space-y-2`}>
              <li>No app Atalhos, abra <b>Automação</b> e crie uma do tipo <b>Transação</b> (Carteira).</li>
              <li>Escolha os cartões e marque <b>Executar Imediatamente</b>.</li>
              <li>Adicione a ação <b>Obter Conteúdo de URL</b> com o endereço abaixo e o método <b>POST</b>.</li>
              <li>Em Cabeçalhos, adicione <b>Authorization</b> com o valor abaixo.</li>
              <li>
                Em Corpo da Solicitação, escolha <b>JSON</b> e adicione os campos de texto <b>valor</b>, <b>loja</b> e{' '}
                <b>cartao</b>. Em cada um, use Entrada do Atalho e escolha Valor, Estabelecimento e Cartão.
              </li>
            </ol>
            <CopyField label="Endereço" value={captureUrl} />
            <CopyField label="Authorization" value={bearer} />
            <p className={text}>Só funciona com pagamentos feitos com Apple Pay. Se o banco de dados estiver desligado na hora, a captura não é salva.</p>
          </>
        )}
      </section>
    </div>
  );
};

export default CaptureSetupPage;
