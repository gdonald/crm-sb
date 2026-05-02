CREATE TABLE lead_statuses (
    id          BIGSERIAL    PRIMARY KEY,
    tenant_id   BIGINT       NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    name        VARCHAR(255) NOT NULL,
    created_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_lead_statuses_tenant_id ON lead_statuses (tenant_id);
CREATE UNIQUE INDEX idx_lead_statuses_tenant_name ON lead_statuses (tenant_id, name);
