CREATE TABLE followups (
    id                BIGSERIAL    PRIMARY KEY,
    tenant_id         BIGINT       NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    user_id           BIGINT       NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    contact_id        BIGINT       NOT NULL REFERENCES contacts(id) ON DELETE CASCADE,
    followup_type_id  BIGINT       NOT NULL REFERENCES followup_types(id) ON DELETE RESTRICT,
    completed         BOOLEAN      NOT NULL DEFAULT FALSE,
    notes             TEXT,
    when_at           TIMESTAMPTZ  NOT NULL,
    created_at        TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at        TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_followups_tenant_id  ON followups (tenant_id);
CREATE INDEX idx_followups_user_id    ON followups (user_id);
CREATE INDEX idx_followups_contact_id ON followups (contact_id);
CREATE INDEX idx_followups_when_at    ON followups (when_at);
