CREATE TABLE form_field_options (
    id             BIGSERIAL    PRIMARY KEY,
    tenant_id      BIGINT       NOT NULL REFERENCES tenants(id)     ON DELETE CASCADE,
    form_field_id  BIGINT       NOT NULL REFERENCES form_fields(id) ON DELETE CASCADE,
    name           VARCHAR(255) NOT NULL,
    position       INTEGER      NOT NULL,
    created_at     TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at     TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_form_field_options_tenant_id     ON form_field_options (tenant_id);
CREATE INDEX idx_form_field_options_form_field_id ON form_field_options (form_field_id);
