package middlewares

import (
	"os"
	"strconv"
	"time"

	"github.com/golang-jwt/jwt/v5"
	"github.com/google/uuid"
)

var jwtKey = []byte(os.Getenv("JWT_KEY"))

// validadeToken é por quanto tempo o login vale. Padrão de 12 horas, ajustável por JWT_VALIDADE_HORAS
func validadeToken() time.Duration {
	if horas, err := strconv.Atoi(os.Getenv("JWT_VALIDADE_HORAS")); err == nil && horas > 0 {
		return time.Duration(horas) * time.Hour
	}

	return 12 * time.Hour
}

// GerarJWT é responstável por gerar o token JWT
func GerarJWT(nome string, idUsuario *uuid.UUID) (string, error) {
	dataAtual := time.Now()

	// Create claims with multiple fields populated
	claims := CustomClaims{
		"controle_cartao",
		jwt.RegisteredClaims{
			ExpiresAt: jwt.NewNumericDate(time.Now().Add(validadeToken())),
			IssuedAt:  jwt.NewNumericDate(time.Now()),
			NotBefore: jwt.NewNumericDate(time.Now()),
			Issuer:    strconv.Itoa(int(dataAtual.Unix())),
			Subject:   nome,
			ID:        idUsuario.String(),
			Audience:  []string{nome + "-" + idUsuario.String()},
		},
	}

	token := jwt.NewWithClaims(jwt.SigningMethodHS256, claims)
	ss, err := token.SignedString(jwtKey)

	return ss, err
}
