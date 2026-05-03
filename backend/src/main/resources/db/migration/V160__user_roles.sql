CREATE TABLE user_roles (
    id          BIGSERIAL   PRIMARY KEY,
    tenant_id   BIGINT      NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    user_id     BIGINT      NOT NULL REFERENCES users(id)   ON DELETE CASCADE,
    role_id     BIGINT      NOT NULL REFERENCES roles(id)   ON DELETE RESTRICT,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_user_roles_tenant_id ON user_roles (tenant_id);
CREATE INDEX idx_user_roles_user_id   ON user_roles (user_id);
CREATE INDEX idx_user_roles_role_id   ON user_roles (role_id);
CREATE UNIQUE INDEX idx_user_roles_tenant_user_role ON user_roles (tenant_id, user_id, role_id);
