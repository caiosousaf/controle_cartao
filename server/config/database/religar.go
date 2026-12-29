package database

import (
	"bytes"
	"errors"
	"fmt"
	"log"
	"net/http"
	"net/url"
	"os"
	"sync"
	"time"
)

// ErrIndisponivel indica que não foi possível conectar ao banco de dados
var ErrIndisponivel = errors.New("banco de dados indisponível")

// intervaloReligar evita repetir o pedido enquanto o serviço ainda está subindo
const intervaloReligar = 5 * time.Minute

var (
	muReligar     sync.Mutex
	ultimoReligar time.Time
	aivenURL      = "https://api.aiven.io"
)

// Religar pede para a Aiven ligar o serviço do banco, que é desligado por inatividade no plano gratuito.
// Só funciona com AIVEN_TOKEN, AIVEN_PROJECT e AIVEN_SERVICE configurados, e retorna se o recurso está ativo.
func Religar() bool {
	token, projeto, servico := os.Getenv("AIVEN_TOKEN"), os.Getenv("AIVEN_PROJECT"), os.Getenv("AIVEN_SERVICE")
	if token == "" || projeto == "" || servico == "" {
		return false
	}

	muReligar.Lock()
	defer muReligar.Unlock()

	if time.Since(ultimoReligar) < intervaloReligar {
		return true
	}
	ultimoReligar = time.Now()

	go func() {
		if err := pedirReligar(token, projeto, servico); err != nil {
			log.Println("Erro ao religar o banco na Aiven:", err)
			return
		}
		log.Println("Pedido para religar o banco enviado à Aiven")
	}()

	return true
}

func pedirReligar(token, projeto, servico string) error {
	endereco := fmt.Sprintf("%s/v1/project/%s/service/%s", aivenURL, url.PathEscape(projeto), url.PathEscape(servico))

	req, err := http.NewRequest(http.MethodPut, endereco, bytes.NewBufferString(`{"powered": true}`))
	if err != nil {
		return err
	}
	req.Header.Set("Authorization", "aivenv1 "+token)
	req.Header.Set("Content-Type", "application/json")

	cliente := http.Client{Timeout: 20 * time.Second}
	res, err := cliente.Do(req)
	if err != nil {
		return err
	}
	defer res.Body.Close()

	if res.StatusCode >= 300 {
		return fmt.Errorf("a Aiven respondeu %s", res.Status)
	}

	return nil
}
