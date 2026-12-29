package postgres

import (
	model "controle_cartao/infrastructure/cadastros/capturas"
	"database/sql"

	"github.com/google/uuid"
)

// DBCaptura é uma estrutura para acesso aos metodos do banco postgres para manipulação das capturas
type DBCaptura struct {
	DB *sql.DB
}

// CadastrarCaptura grava uma captura para o dono do código informado.
// Reenviar o mesmo ID não duplica. Retorna sql.ErrNoRows quando o código não existe.
func (pg *DBCaptura) CadastrarCaptura(tokenHash string, req *model.Captura) error {
	return pg.DB.QueryRow(`
		INSERT INTO public.t_captura_compra (usuario_id, id, data_criacao, origem, texto, valor, loja, cartao)
		SELECT usuario_id, $2::UUID, $3::TIMESTAMPTZ, $4, $5, $6, $7, $8
		FROM public.t_captura_token
		WHERE token_hash = $1
		ON CONFLICT (id) DO UPDATE SET id = EXCLUDED.id
		WHERE t_captura_compra.usuario_id = EXCLUDED.usuario_id
		RETURNING id`,
		tokenHash, req.ID, req.DataCriacao, req.Origem, req.Texto, req.Valor, req.Loja, req.Cartao).Scan(&req.ID)
}

// ListarPendentes lista as capturas que o usuário ainda não revisou
func (pg *DBCaptura) ListarPendentes(usuarioID *uuid.UUID) ([]model.Captura, error) {
	rows, err := pg.DB.Query(`
		SELECT id, origem, texto, valor, loja, cartao, data_criacao
		FROM public.t_captura_compra
		WHERE usuario_id = $1 AND data_resolucao IS NULL
		ORDER BY data_criacao DESC
		LIMIT 500`, usuarioID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	res := make([]model.Captura, 0)
	for rows.Next() {
		var c model.Captura
		if err := rows.Scan(&c.ID, &c.Origem, &c.Texto, &c.Valor, &c.Loja, &c.Cartao, &c.DataCriacao); err != nil {
			return nil, err
		}
		res = append(res, c)
	}

	return res, rows.Err()
}

// Resolver marca uma captura como revisada. Repetir a chamada não causa erro.
func (pg *DBCaptura) Resolver(id, usuarioID *uuid.UUID) error {
	_, err := pg.DB.Exec(`
		UPDATE public.t_captura_compra
		SET data_resolucao = NOW()
		WHERE id = $1 AND usuario_id = $2 AND data_resolucao IS NULL`, id, usuarioID)

	return err
}

// SalvarToken grava o código do usuário, substituindo o anterior
func (pg *DBCaptura) SalvarToken(usuarioID *uuid.UUID, tokenHash string) error {
	_, err := pg.DB.Exec(`
		INSERT INTO public.t_captura_token (usuario_id, token_hash)
		VALUES ($1, $2)
		ON CONFLICT (usuario_id) DO UPDATE SET token_hash = EXCLUDED.token_hash, data_criacao = NOW()`,
		usuarioID, tokenHash)

	return err
}

// RemoverToken apaga o código do usuário
func (pg *DBCaptura) RemoverToken(usuarioID *uuid.UUID) error {
	_, err := pg.DB.Exec(`DELETE FROM public.t_captura_token WHERE usuario_id = $1`, usuarioID)

	return err
}
