CREATE TABLE leads (
    id              BIGSERIAL    PRIMARY KEY,
    tenant_id       BIGINT       NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    lead_status_id  BIGINT       NOT NULL REFERENCES lead_statuses(id) ON DELETE RESTRICT,
    first_name      VARCHAR(255),
    last_name       VARCHAR(255) NOT NULL,
    company_name    VARCHAR(255),
    phone           VARCHAR(50),
    email           VARCHAR(255),
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_leads_tenant_id      ON leads (tenant_id);
CREATE INDEX idx_leads_lead_status_id ON leads (lead_status_id);
