CREATE TABLE form_records (
    id          BIGSERIAL   PRIMARY KEY,
    tenant_id   BIGINT      NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    form_id     BIGINT      NOT NULL REFERENCES forms(id)   ON DELETE CASCADE,
    user_id     BIGINT      NOT NULL REFERENCES users(id)   ON DELETE RESTRICT,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_form_records_tenant_id ON form_records (tenant_id);
CREATE INDEX idx_form_records_form_id   ON form_records (form_id);
CREATE INDEX idx_form_records_user_id   ON form_records (user_id);
