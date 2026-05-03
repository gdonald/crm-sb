CREATE TABLE form_groups (
    id          BIGSERIAL    PRIMARY KEY,
    tenant_id   BIGINT       NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    form_id     BIGINT       NOT NULL REFERENCES forms(id)   ON DELETE CASCADE,
    title       VARCHAR(255),
    position    INTEGER      NOT NULL,
    created_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_form_groups_tenant_id ON form_groups (tenant_id);
CREATE INDEX idx_form_groups_form_id   ON form_groups (form_id);
