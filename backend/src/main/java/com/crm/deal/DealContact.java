package com.crm.deal;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "deal_contacts")
public class DealContact {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "tenant_id", nullable = false)
    private Long tenantId;

    @Column(name = "deal_id", nullable = false)
    private Long dealId;

    @Column(name = "contact_id", nullable = false)
    private Long contactId;

    protected DealContact() {}

    public DealContact(Long tenantId, Long dealId, Long contactId) {
        this.tenantId = tenantId;
        this.dealId = dealId;
        this.contactId = contactId;
    }

    public Long getDealId() { return dealId; }
    public Long getContactId() { return contactId; }
}
