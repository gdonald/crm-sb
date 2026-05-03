CREATE TABLE contacts (
    id          BIGSERIAL    PRIMARY KEY,
    tenant_id   BIGINT       NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    company_id  BIGINT       NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    lead_id     BIGINT                REFERENCES leads(id) ON DELETE RESTRICT,
    first_name  VARCHAR(255) NOT NULL,
    last_name   VARCHAR(255),
    email       VARCHAR(255),
    created_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_contacts_tenant_id  ON contacts (tenant_id);
CREATE INDEX idx_contacts_company_id ON contacts (company_id);
CREATE INDEX idx_contacts_lead_id    ON contacts (lead_id);
