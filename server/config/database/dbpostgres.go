package database

import (
	"context"
	"database/sql"
	"fmt"
	"net/url"
	"os"
	"time"

	_ "github.com/lib/pq"
)

// tempoLimiteConexao é o tempo máximo de espera por um banco que não responde
const tempoLimiteConexao = 10 * time.Second

// Conectar abre uma conexão com o banco de dados
func Conectar() (*sql.DB, error) {
	serviceURI := os.Getenv("DB_SERVICE_URI")

	conn, _ := url.Parse(serviceURI)
	conn.RawQuery = os.Getenv("DB_CONNECTION_URI")

	db, err := sql.Open("postgres", conn.String())
	if err != nil {
		panic(err)
	}

	ctx, cancelar := context.WithTimeout(context.Background(), tempoLimiteConexao)
	defer cancelar()

	if err = db.PingContext(ctx); err != nil {
		_ = db.Close()
		// Tratado em middlewares.BancoIndisponivel
		panic(fmt.Errorf("%w: %v", ErrIndisponivel, err))
	}

	return db, err
}
