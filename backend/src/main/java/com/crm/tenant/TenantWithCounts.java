package com.crm.tenant;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import org.hibernate.annotations.Immutable;
import org.hibernate.annotations.Subselect;
import org.hibernate.annotations.Synchronize;

import java.time.Instant;

@Entity
@Immutable
@Subselect("""
    SELECT t.id AS id, t.name AS name,
           t.created_at AS created_at, t.updated_at AS updated_at,
           (SELECT COUNT(*) FROM users u WHERE u.tenant_id = t.id) AS user_count,
           (SELECT COUNT(*) FROM contacts c WHERE c.tenant_id = t.id) AS contact_count,
           (SELECT COUNT(*) FROM companies co WHERE co.tenant_id = t.id) AS company_count
    FROM tenants t
    """)
@Synchronize({"tenants", "users", "contacts", "companies"})
public class TenantWithCounts {

    @Id
    private Long id;

    @Column(name = "name")
    private String name;

    @Column(name = "created_at")
    private Instant createdAt;

    @Column(name = "updated_at")
    private Instant updatedAt;

    @Column(name = "user_count")
    private long userCount;

    @Column(name = "contact_count")
    private long contactCount;

    @Column(name = "company_count")
    private long companyCount;

    protected TenantWithCounts() {}

    public Long getId() { return id; }
    public String getName() { return name; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
    public long getUserCount() { return userCount; }
    public long getContactCount() { return contactCount; }
    public long getCompanyCount() { return companyCount; }
}
