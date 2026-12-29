-- Compras capturadas das notificações do celular, à espera de revisão no aplicativo.
-- Rode uma vez no banco. Pode ser repetido sem problema.
BEGIN;

CREATE TABLE IF NOT EXISTS public.t_captura_compra (
    id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario_id     UUID NOT NULL REFERENCES public.t_usuarios (id),
    origem         VARCHAR(100),
    texto          VARCHAR(1000),
    valor          VARCHAR(100),
    loja           VARCHAR(200),
    cartao         VARCHAR(200),
    data_criacao   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    data_resolucao TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_captura_pendente
    ON public.t_captura_compra (usuario_id, data_criacao) WHERE data_resolucao IS NULL;

-- Um código por usuário. Guarda só o hash: o código em si aparece uma única vez no aplicativo.
CREATE TABLE IF NOT EXISTS public.t_captura_token (
    usuario_id   UUID PRIMARY KEY REFERENCES public.t_usuarios (id),
    token_hash   CHAR(64) NOT NULL UNIQUE,
    data_criacao TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMIT;
