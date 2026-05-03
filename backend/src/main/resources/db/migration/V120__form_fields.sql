CREATE TABLE form_fields (
    id                BIGSERIAL   PRIMARY KEY,
    tenant_id         BIGINT      NOT NULL REFERENCES tenants(id)         ON DELETE CASCADE,
    form_group_row_id BIGINT      NOT NULL REFERENCES form_group_rows(id) ON DELETE CASCADE,
    field_id          BIGINT      NOT NULL REFERENCES fields(id)          ON DELETE CASCADE,
    position          INTEGER     NOT NULL,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_form_fields_tenant_id         ON form_fields (tenant_id);
CREATE INDEX idx_form_fields_form_group_row_id ON form_fields (form_group_row_id);
CREATE INDEX idx_form_fields_field_id          ON form_fields (field_id);
