CREATE TABLE deals (
    id                  BIGSERIAL      PRIMARY KEY,
    tenant_id           BIGINT         NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    company_id          BIGINT         NOT NULL REFERENCES companies(id) ON DELETE RESTRICT,
    deal_stage_id       BIGINT         NOT NULL REFERENCES deal_stages(id) ON DELETE RESTRICT,
    owner_id            BIGINT         NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    lead_id             BIGINT         REFERENCES leads(id) ON DELETE RESTRICT,
    name                VARCHAR(255)   NOT NULL,
    amount              NUMERIC(15,2),
    expected_close_date DATE,
    position            INT            NOT NULL DEFAULT 0,
    archived_at         TIMESTAMPTZ,
    created_at          TIMESTAMPTZ    NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ    NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_deals_tenant_id     ON deals (tenant_id);
CREATE INDEX idx_deals_company_id    ON deals (company_id);
CREATE INDEX idx_deals_deal_stage_id ON deals (deal_stage_id);
CREATE INDEX idx_deals_owner_id      ON deals (owner_id);
CREATE INDEX idx_deals_lead_id       ON deals (lead_id);
