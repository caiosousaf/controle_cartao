package cadastros

import (
	"controle_cartao/interfaces/cadastros/capturas"
	"controle_cartao/interfaces/cadastros/cartao"
	"controle_cartao/interfaces/cadastros/categorias"
	"controle_cartao/interfaces/cadastros/compras"
	"controle_cartao/interfaces/cadastros/faturas"
	"controle_cartao/interfaces/cadastros/usuarios"
	"github.com/gin-gonic/gin"
)

// Router é um router para gestão das rotas de cadastros
func Router(r *gin.RouterGroup) {
	cartao.Router(r.Group("cartoes"))
	cartao.RouterWithID(r.Group("cartao/:cartao_id"))
	faturas.RouterWithID(r.Group("fatura/:fatura_id"))
	compras.Router(r.Group("compras"))
	compras.RouterWithID(r.Group("compra/:compra_id"))
	categorias.Router(r.Group("categorias"))
	categorias.RouterWithID(r.Group("categoria/:categoria_id"))
	capturas.Router(r.Group("capturas"))
	capturas.RouterWithID(r.Group("captura/:captura_id"))
	usuarios.Router(r.Group("usuarios"))
	usuarios.RouterWithID(r.Group("usuario"))
}
