package capturas

import (
	"controle_cartao/config/database"
	infra "controle_cartao/infrastructure/cadastros/capturas"
	"controle_cartao/infrastructure/cadastros/capturas/postgres"
	"controle_cartao/utils"
	"crypto/rand"
	"crypto/sha256"
	"database/sql"
	"encoding/hex"
	"errors"
	"strings"
	"time"

	"github.com/google/uuid"
)

// ErrTokenInvalido indica que o código de captura não existe ou foi trocado
var ErrTokenInvalido = errors.New("Código de captura inválido")

// CadastrarCaptura contém a regra de negócio para receber uma compra capturada no celular
func CadastrarCaptura(token string, req *Req) (*uuid.UUID, error) {
	const msgErrPadrao = "Erro ao registrar captura"

	captura := &infra.Captura{
		ID:     uuid.New(),
		Origem: limpar(req.Origem, 100),
		Texto:  limpar(req.Texto, 1000),
		Valor:  limpar(req.Valor, 100),
		Loja:   limpar(req.Loja, 200),
		Cartao: limpar(req.Cartao, 200),
	}

	if req.ID != nil {
		captura.ID = *req.ID
	}

	captura.DataCriacao = dataCompra(req.Data, time.Now())

	if captura.Texto == nil && captura.Valor == nil && captura.Loja == nil {
		return nil, utils.NewErr("Informe ao menos o texto, o valor ou a loja")
	}

	db, err := database.Conectar()
	if err != nil {
		return nil, utils.Wrap(err, msgErrPadrao)
	}
	defer db.Close()

	repo := postgres.DBCaptura{DB: db}

	if err = repo.CadastrarCaptura(hashToken(token), captura); err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return nil, ErrTokenInvalido
		}
		return nil, utils.Wrap(err, msgErrPadrao)
	}

	return &captura.ID, nil
}

// ListarPendentes contém a regra de negócio para listar as capturas à espera de revisão
func ListarPendentes(usuarioID *uuid.UUID) (*ResLista, error) {
	const msgErrPadrao = "Erro ao listar capturas"

	db, err := database.Conectar()
	if err != nil {
		return nil, utils.Wrap(err, msgErrPadrao)
	}
	defer db.Close()

	repo := postgres.DBCaptura{DB: db}

	lista, err := repo.ListarPendentes(usuarioID)
	if err != nil {
		return nil, utils.Wrap(err, msgErrPadrao)
	}

	res := &ResLista{Dados: make([]Res, len(lista))}
	for i := range lista {
		res.Dados[i] = Res(lista[i])
	}

	return res, nil
}

// Resolver contém a regra de negócio para tirar uma captura da lista de revisão
func Resolver(id, usuarioID *uuid.UUID) error {
	const msgErrPadrao = "Erro ao resolver captura"

	db, err := database.Conectar()
	if err != nil {
		return utils.Wrap(err, msgErrPadrao)
	}
	defer db.Close()

	repo := postgres.DBCaptura{DB: db}

	if err = repo.Resolver(id, usuarioID); err != nil {
		return utils.Wrap(err, msgErrPadrao)
	}

	return nil
}

// GerarToken cria um novo código de captura e invalida o anterior.
// O código só permite enviar capturas: não dá acesso aos dados da conta.
func GerarToken(usuarioID *uuid.UUID) (*ResToken, error) {
	const msgErrPadrao = "Erro ao gerar código de captura"

	aleatorio := make([]byte, 24)
	if _, err := rand.Read(aleatorio); err != nil {
		return nil, utils.Wrap(err, msgErrPadrao)
	}
	token := hex.EncodeToString(aleatorio)

	db, err := database.Conectar()
	if err != nil {
		return nil, utils.Wrap(err, msgErrPadrao)
	}
	defer db.Close()

	repo := postgres.DBCaptura{DB: db}

	if err = repo.SalvarToken(usuarioID, hashToken(token)); err != nil {
		return nil, utils.Wrap(err, msgErrPadrao)
	}

	return &ResToken{Token: token}, nil
}

// RemoverToken contém a regra de negócio para desligar a captura
func RemoverToken(usuarioID *uuid.UUID) error {
	const msgErrPadrao = "Erro ao remover código de captura"

	db, err := database.Conectar()
	if err != nil {
		return utils.Wrap(err, msgErrPadrao)
	}
	defer db.Close()

	repo := postgres.DBCaptura{DB: db}

	if err = repo.RemoverToken(usuarioID); err != nil {
		return utils.Wrap(err, msgErrPadrao)
	}

	return nil
}

// dataCompra usa a data informada pelo celular, desde que plausível: o relógio dele pode estar errado
func dataCompra(informada *time.Time, agora time.Time) time.Time {
	if informada == nil || informada.After(agora) || informada.Before(agora.AddDate(0, -2, 0)) {
		return agora
	}

	return *informada
}

func hashToken(token string) string {
	soma := sha256.Sum256([]byte(token))
	return hex.EncodeToString(soma[:])
}

// limpar remove o que o Postgres não aceita, corta no limite da coluna e devolve nil para vazio
func limpar(s string, limite int) *string {
	s = strings.TrimSpace(strings.ReplaceAll(strings.ToValidUTF8(s, ""), "\x00", ""))
	if s == "" {
		return nil
	}

	if r := []rune(s); len(r) > limite {
		s = string(r[:limite])
	}

	return &s
}
