package capturas

import (
	"controle_cartao/application/cadastros/capturas"
	"controle_cartao/middlewares"
	"controle_cartao/utils"
	"errors"
	"io"
	"net/http"
	"strings"

	"github.com/gin-gonic/gin"
)

// tamanhoMaximo é o maior corpo aceito da automação
const tamanhoMaximo = 16 << 10

// cadastrarCaptura godoc
func cadastrarCaptura(c *gin.Context) {
	partes := strings.Fields(c.GetHeader("Authorization"))
	if len(partes) != 2 || !strings.EqualFold(partes[0], "Bearer") {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Informe o código de captura em Authorization: Bearer"})
		return
	}

	c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, tamanhoMaximo)

	var req capturas.Req

	// Texto puro é aceito porque aspas e quebras de linha da notificação quebrariam um JSON montado à mão.
	if c.ContentType() == gin.MIMEJSON {
		if err := c.ShouldBindJSON(&req); err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
			return
		}
	} else {
		corpo, err := io.ReadAll(c.Request.Body)
		if err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
			return
		}
		req.Texto = string(corpo)
		req.Origem = c.Query("origem")
	}

	id, err := capturas.CadastrarCaptura(partes[1], &req)
	if err != nil {
		status := http.StatusBadRequest
		if errors.Is(err, capturas.ErrTokenInvalido) {
			status = http.StatusUnauthorized
		}
		c.JSON(status, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusCreated, id)
}

// listarCapturas godoc
func listarCapturas(c *gin.Context) {
	res, err := capturas.ListarPendentes(middlewares.AuthUsuario(c))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, res)
}

// resolverCaptura godoc
func resolverCaptura(c *gin.Context) {
	id, err := utils.GetUUIDFromParam(c, "captura_id")
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	if err := capturas.Resolver(id, middlewares.AuthUsuario(c)); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusNoContent, nil)
}

// gerarToken godoc
func gerarToken(c *gin.Context) {
	res, err := capturas.GerarToken(middlewares.AuthUsuario(c))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusCreated, res)
}

// removerToken godoc
func removerToken(c *gin.Context) {
	if err := capturas.RemoverToken(middlewares.AuthUsuario(c)); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusNoContent, nil)
}
