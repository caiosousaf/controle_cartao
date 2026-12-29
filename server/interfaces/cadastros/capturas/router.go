package capturas

import "github.com/gin-gonic/gin"

// Router é um router para as rotas de capturas que não utilizam ID
func Router(r *gin.RouterGroup) {
	r.GET("", listarCapturas)
	r.POST("token", gerarToken)
	r.DELETE("token", removerToken)
}

// RouterWithID é um router para as rotas de capturas que utilizam ID
func RouterWithID(r *gin.RouterGroup) {
	r.PUT("resolver", resolverCaptura)
}

// RouterCelular é um router para a automação do celular, que usa o código de captura no lugar do login
func RouterCelular(r *gin.RouterGroup) {
	r.POST("", cadastrarCaptura)
}
