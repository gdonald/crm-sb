CREATE TABLE fields (
    id             BIGSERIAL    PRIMARY KEY,
    tenant_id      BIGINT       NOT NULL REFERENCES tenants(id)     ON DELETE CASCADE,
    field_type_id  BIGINT       NOT NULL REFERENCES field_types(id) ON DELETE RESTRICT,
    uuid           VARCHAR(36)  NOT NULL UNIQUE,
    name           VARCHAR(255) NOT NULL,
    label          VARCHAR(255) NOT NULL,
    placeholder    VARCHAR(255),
    help           TEXT,
    created_at     TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at     TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_fields_tenant_id     ON fields (tenant_id);
CREATE INDEX idx_fields_field_type_id ON fields (field_type_id);
