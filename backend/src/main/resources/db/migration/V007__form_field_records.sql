CREATE TABLE form_field_records (
    id              BIGSERIAL   PRIMARY KEY,
    tenant_id       BIGINT      NOT NULL REFERENCES tenants(id)      ON DELETE CASCADE,
    form_record_id  BIGINT      NOT NULL REFERENCES form_records(id) ON DELETE CASCADE,
    form_field_id   BIGINT      NOT NULL REFERENCES form_fields(id)  ON DELETE RESTRICT,
    user_id         BIGINT      NOT NULL REFERENCES users(id)        ON DELETE RESTRICT,
    value           VARCHAR(255),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_form_field_records_tenant_id      ON form_field_records (tenant_id);
CREATE INDEX idx_form_field_records_form_record_id ON form_field_records (form_record_id);
CREATE INDEX idx_form_field_records_form_field_id  ON form_field_records (form_field_id);
CREATE INDEX idx_form_field_records_user_id        ON form_field_records (user_id);
