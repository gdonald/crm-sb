CREATE TABLE deal_contacts (
    id          BIGSERIAL    PRIMARY KEY,
    tenant_id   BIGINT       NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    deal_id     BIGINT       NOT NULL REFERENCES deals(id) ON DELETE CASCADE,
    contact_id  BIGINT       NOT NULL REFERENCES contacts(id) ON DELETE CASCADE,
    created_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_deal_contacts_tenant_id  ON deal_contacts (tenant_id);
CREATE INDEX idx_deal_contacts_contact_id ON deal_contacts (contact_id);
CREATE UNIQUE INDEX idx_deal_contacts_deal_contact ON deal_contacts (deal_id, contact_id);
