"""API falsa para o teste no emulador: guarda o que recebe e recusa o primeiro pedido com 503."""
import json
import sys
from http.server import BaseHTTPRequestHandler, HTTPServer

recebidos = []


class Api(BaseHTTPRequestHandler):
    def do_POST(self):
        corpo = json.loads(self.rfile.read(int(self.headers['Content-Length'])))
        recebidos.append({'autorizacao': self.headers['Authorization'], **corpo})
        with open(sys.argv[1], 'w') as saida:
            json.dump(recebidos, saida, ensure_ascii=False, indent=1)
        self.send_response(503 if len(recebidos) == 1 else 201)
        self.end_headers()


HTTPServer(('0.0.0.0', 8099), Api).serve_forever()
