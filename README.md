# Controle Financeiro - Cartões e Faturas

Este é um projeto de controle financeiro focado em cartões de crédito e suas faturas. Com ele, você pode realizar ações essenciais como cadastrar cartões, gerenciar faturas e registrar compras, com um diferencial importante no controle de compras parceladas.

## Funcionalidades Principais

- **Cadastro de Cartões**: Adicione seus cartões de crédito ao sistema.
- **Gerenciamento de Faturas**: Crie e acompanhe as faturas mensais dos seus cartões.
- **Registro de Compras**: Registre compras feitas no cartão, vinculando-as às respectivas faturas.
- **Controle de Compras Parceladas**: Gerencie suas compras parceladas de maneira detalhada, com acompanhamento das parcelas restantes.
- **Bot do Telegram**: Interaja com o sistema através de um bot no Telegram, com funcionalidades como geração de relatórios por fatura e por ano em formato PDF.

## Tecnologias Utilizadas

- **Linguagem**: [Golang](https://golang.org/)
- **Banco de Dados**: [PostgreSQL](https://www.postgresql.org/)
- **Documentação**: [Swagger](https://swagger.io/) para API.
- **Monitoramento**: A API será monitorada com [Prometheus](https://prometheus.io/).

## Aplicativo no celular

O front-end é um aplicativo instalável (PWA). Abra o site no celular e use "Instalar app" (Android/Chrome) ou
Compartilhar > "Adicionar à Tela de Início" (iPhone/Safari).

- As telas leem e gravam em um banco local (IndexedDB). Tudo o que é lançado entra em uma fila e é enviado quando o
  servidor responde. O código fica em `front/src/offline`.
- A sincronização roda com o app aberto: ao abrir, ao voltar para ele, quando a internet volta e a cada poucos minutos.
- Registrar recorrentes na fatura e trocar senha precisam de conexão.

### Captura de compras pelas notificações

O app Android da pasta `android` (ou uma automação: MacroDroid no Android, Atalhos no iPhone) envia a notificação de compra para `POST /capturas`.
A compra aparece em "Para revisar" e só vai para a fatura depois de confirmada.

1. Rode `server/migrations/001_capturas.sql` no banco, uma vez.
2. No aplicativo, abra Para Revisar > Configurar, gere o código e siga o passo a passo.

No Brasil, o Google Play Protect costuma bloquear a instalação do APK baixado pelo próprio celular, porque o app lê
notificações. Instale pelo computador, com a Depuração USB ativada: `adb install captura-cartoes.apk`.

O APK é gerado pelo GitHub Actions a cada merge que mexe em `android` e fica em
[Releases](https://github.com/caiosousaf/controle_cartao/releases/latest). Sem uma chave de assinatura fixa, cada versão
nova exige desinstalar a anterior. Para atualizar por cima, crie uma chave com `keytool` e cadastre os *secrets*
`ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_SENHA` e `ANDROID_CHAVE_NOME` no repositório.

A leitura do texto fica em `front/src/offline/captures.ts`.

### Variáveis opcionais da API

| Variável | Para que serve |
| --- | --- |
| `AIVEN_TOKEN`, `AIVEN_PROJECT`, `AIVEN_SERVICE` | Religar o banco na Aiven quando a API o encontra desligado |
| `JWT_VALIDADE_HORAS` | Duração do login (padrão: 12) |

Para apontar o front-end para outra API em desenvolvimento: `VITE_API_URL=http://localhost:8080 npm run dev`.

## Como Executar

1. **Clone o repositório**:
   ```bash
   git clone https://github.com/seuusuario/controle-cartao.git
