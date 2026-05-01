package com.crm.followup;

import com.crm.contact.Contact;
import com.crm.followuptype.FollowupType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EntityListeners;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import org.springframework.data.annotation.CreatedDate;
import org.springframework.data.annotation.LastModifiedDate;
import org.springframework.data.jpa.domain.support.AuditingEntityListener;

import java.time.Instant;

@Entity
@Table(name = "followups")
@EntityListeners(AuditingEntityListener.class)
public class Followup {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "tenant_id", nullable = false)
    private Long tenantId;

    @Column(name = "user_id", nullable = false)
    private Long userId;

    @Column(name = "contact_id", nullable = false)
    private Long contactId;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "contact_id", insertable = false, updatable = false)
    private Contact contact;

    @Column(name = "followup_type_id", nullable = false)
    private Long followupTypeId;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "followup_type_id", insertable = false, updatable = false)
    private FollowupType followupType;

    @Column(nullable = false)
    private boolean completed;

    @Column
    private String notes;

    @Column(name = "when_at", nullable = false)
    private Instant whenAt;

    @CreatedDate
    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @LastModifiedDate
    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    protected Followup() {}

    public Followup(Long tenantId, Long userId, Long contactId, Long followupTypeId, Instant whenAt) {
        this.tenantId = tenantId;
        this.userId = userId;
        this.contactId = contactId;
        this.followupTypeId = followupTypeId;
        this.whenAt = whenAt;
    }

    public Long getId() { return id; }
    public Long getTenantId() { return tenantId; }
    public Long getUserId() { return userId; }
    public Long getContactId() { return contactId; }
    public Contact getContact() { return contact; }
    public Long getFollowupTypeId() { return followupTypeId; }
    public boolean isCompleted() { return completed; }
    public String getNotes() { return notes; }
    public Instant getWhenAt() { return whenAt; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }

    public void setContactId(Long contactId) { this.contactId = contactId; }
    public void setFollowupTypeId(Long followupTypeId) { this.followupTypeId = followupTypeId; }
    public void setCompleted(boolean completed) { this.completed = completed; }
    public void setNotes(String notes) { this.notes = notes; }
    public void setWhenAt(Instant whenAt) { this.whenAt = whenAt; }
}
