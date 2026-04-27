package com.crm.company;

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
    SELECT co.id AS id, co.tenant_id AS tenant_id, co.name AS name,
           co.created_at AS created_at, co.updated_at AS updated_at,
           (SELECT COUNT(*) FROM contacts c WHERE c.company_id = co.id) AS contact_count
    FROM companies co
    """)
@Synchronize({"companies", "contacts"})
public class CompanyWithContacts {

    @Id
    private Long id;

    @Column(name = "tenant_id")
    private Long tenantId;

    @Column(name = "name")
    private String name;

    @Column(name = "created_at")
    private Instant createdAt;

    @Column(name = "updated_at")
    private Instant updatedAt;

    @Column(name = "contact_count")
    private long contactCount;

    protected CompanyWithContacts() {}

    public Long getId() { return id; }
    public Long getTenantId() { return tenantId; }
    public String getName() { return name; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
    public long getContactCount() { return contactCount; }
}
