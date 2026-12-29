package database

import (
	"io"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"
)

func TestReligar(t *testing.T) {
	pedidos := make(chan string, 5)
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		corpo, _ := io.ReadAll(r.Body)
		pedidos <- r.Method + " " + r.URL.Path + " " + r.Header.Get("Authorization") + " " + string(corpo)
	}))
	defer srv.Close()
	aivenURL = srv.URL

	t.Setenv("AIVEN_TOKEN", "")
	if Religar() {
		t.Fatal("não deveria estar ativo sem configuração")
	}

	t.Setenv("AIVEN_TOKEN", "abc")
	t.Setenv("AIVEN_PROJECT", "meu-projeto")
	t.Setenv("AIVEN_SERVICE", "pg-cartao")
	if !Religar() || !Religar() {
		t.Fatal("deveria estar ativo")
	}

	select {
	case p := <-pedidos:
		if esperado := `PUT /v1/project/meu-projeto/service/pg-cartao aivenv1 abc {"powered": true}`; p != esperado {
			t.Fatalf("pedido inesperado: %s", p)
		}
	case <-time.After(3 * time.Second):
		t.Fatal("nenhum pedido enviado")
	}

	select {
	case p := <-pedidos:
		t.Fatalf("não deveria repetir o pedido: %s", p)
	case <-time.After(200 * time.Millisecond):
	}
}
