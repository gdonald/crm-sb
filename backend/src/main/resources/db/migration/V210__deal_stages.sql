CREATE TABLE deal_stages (
    id          BIGSERIAL    PRIMARY KEY,
    tenant_id   BIGINT       NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    name        VARCHAR(255) NOT NULL,
    position    INT          NOT NULL,
    closed      BOOLEAN      NOT NULL DEFAULT FALSE,
    created_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_deal_stages_tenant_id ON deal_stages (tenant_id);
CREATE UNIQUE INDEX idx_deal_stages_tenant_name ON deal_stages (tenant_id, name);
