package middlewares

import (
	"controle_cartao/config/database"
	"errors"
	"log"
	"net/http"

	"github.com/gin-gonic/gin"
)

// BancoIndisponivel responde 503 quando o banco está fora do ar e pede para a Aiven religá-lo.
// O aplicativo usa esse código para saber que nada foi gravado e que pode tentar de novo depois.
func BancoIndisponivel() gin.HandlerFunc {
	return func(c *gin.Context) {
		defer func() {
			r := recover()
			if r == nil {
				return
			}

			err, ok := r.(error)
			if !ok || !errors.Is(err, database.ErrIndisponivel) {
				panic(r)
			}

			log.Println(err)

			mensagem := "O banco de dados está desligado"
			if database.Religar() {
				mensagem = "O banco de dados estava desligado e já está sendo religado"
			}

			c.AbortWithStatusJSON(http.StatusServiceUnavailable, gin.H{
				"error":  mensagem,
				"codigo": "banco_indisponivel",
			})
		}()

		c.Next()
	}
}
