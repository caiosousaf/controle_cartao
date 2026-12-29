package capturas

import (
	"time"

	"github.com/google/uuid"
)

// Req modela uma captura enviada pela automação do celular.
// Tudo é opcional: o aplicativo interpreta o que vier.
type Req struct {
	// ID e Data vêm do app Android: permitem reenviar sem duplicar e guardar o momento real da compra
	ID     *uuid.UUID `json:"id"`
	Data   *time.Time `json:"data"`
	Origem string     `json:"origem"`
	Texto  string     `json:"texto"`
	Valor  string     `json:"valor"`
	Loja   string     `json:"loja"`
	Cartao string     `json:"cartao"`
}

// Res modela uma captura à espera de revisão
type Res struct {
	ID          uuid.UUID `json:"id"`
	Origem      *string   `json:"origem,omitempty"`
	Texto       *string   `json:"texto,omitempty"`
	Valor       *string   `json:"valor,omitempty"`
	Loja        *string   `json:"loja,omitempty"`
	Cartao      *string   `json:"cartao,omitempty"`
	DataCriacao time.Time `json:"data_criacao"`
}

// ResLista modela a lista de capturas pendentes
type ResLista struct {
	Dados []Res `json:"dados"`
}

// ResToken modela o código gerado, mostrado uma única vez
type ResToken struct {
	Token string `json:"token"`
}
