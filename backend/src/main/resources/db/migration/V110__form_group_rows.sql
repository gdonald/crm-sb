CREATE TABLE form_group_rows (
    id             BIGSERIAL   PRIMARY KEY,
    tenant_id      BIGINT      NOT NULL REFERENCES tenants(id)     ON DELETE CASCADE,
    form_group_id  BIGINT      NOT NULL REFERENCES form_groups(id) ON DELETE CASCADE,
    position       INTEGER     NOT NULL,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_form_group_rows_tenant_id     ON form_group_rows (tenant_id);
CREATE INDEX idx_form_group_rows_form_group_id ON form_group_rows (form_group_id);
