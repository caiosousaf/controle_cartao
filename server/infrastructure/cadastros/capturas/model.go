package capturas

import (
	"time"

	"github.com/google/uuid"
)

// Captura é a estrutura de uma compra capturada de uma notificação, para uso na camada de dados
type Captura struct {
	ID          uuid.UUID
	Origem      *string
	Texto       *string
	Valor       *string
	Loja        *string
	Cartao      *string
	DataCriacao time.Time
}
