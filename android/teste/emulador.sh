#!/usr/bin/env bash
# Teste no emulador: notificação -> fila -> falha do servidor -> novo envio.
set -euo pipefail
cd "$(dirname "$0")"

APP=br.com.controlecartao.captura.teste
LEITOR=$APP/br.com.controlecartao.captura.LeitorNotificacoes
CODIGO=$(printf 'ab%.0s' {1..24})
SAIDA=/tmp/recebidos.json

rm -f "$SAIDA"
python3 servidor.py "$SAIDA" &
trap 'kill %1' EXIT

adb install -r ../app/build/outputs/apk/debug/app-debug.apk
echo "<?xml version='1.0' encoding='utf-8'?><map><string name=\"codigo\">$CODIGO</string></map>" > /tmp/captura.xml
adb push /tmp/captura.xml /data/local/tmp/captura.xml
adb shell chmod 644 /data/local/tmp/captura.xml
adb shell run-as $APP mkdir -p shared_prefs
adb shell run-as $APP cp /data/local/tmp/captura.xml shared_prefs/captura.xml

adb shell cmd notification allow_listener $LEITOR
sleep 5

# Vazia como as do Samsung Wallet e outra sem valor: as duas devem ser ignoradas.
adb shell "cmd notification post -t 'Samsung Wallet' vazia ''"
adb shell "cmd notification post -t 'Oferta' oferta 'Conheça as novidades'"
adb shell "cmd notification post -t 'Santander Elite Visa' compra1 'DOCES R\$ 7,50'"
sleep 8
# O primeiro envio recebeu 503. Força a repetição agendada.
adb shell cmd jobscheduler run -f $APP 1
sleep 8
# A mesma notificação de novo não pode virar outra compra.
adb shell "cmd notification post -t 'Santander Elite Visa' compra1 'DOCES R\$ 7,50'"
adb shell "cmd notification post -t 'Santander Elite Visa' compra2 'MP*QUENTINHA R\$ 30,00'"
sleep 8

adb shell am start -W -n $APP/br.com.controlecartao.captura.MainActivity
sleep 4
adb exec-out screencap -p > /tmp/tela.png
adb logcat -d -b crash

cat "$SAIDA"
CODIGO=$CODIGO python3 - "$SAIDA" <<'PY'
import datetime, json, os, sys
r = json.load(open(sys.argv[1]))
textos = [x['texto'] for x in r]
esperado = ['Santander Elite Visa\nDOCES R$ 7,50'] * 2 + ['Santander Elite Visa\nMP*QUENTINHA R$ 30,00']
assert textos == esperado, textos
assert r[0]['id'] == r[1]['id'] != r[2]['id'], 'o reenvio precisa manter o id'
assert all(x['autorizacao'] == 'Bearer ' + os.environ['CODIGO'] for x in r)
assert all(x['origem'] == 'SamsungWallet' for x in r)
datetime.datetime.fromisoformat(r[0]['data'].replace('Z', '+00:00'))
print('Teste no emulador: tudo certo')
PY
