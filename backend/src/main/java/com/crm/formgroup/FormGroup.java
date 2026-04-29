package com.crm.formgroup;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EntityListeners;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import org.springframework.data.annotation.CreatedDate;
import org.springframework.data.annotation.LastModifiedDate;
import org.springframework.data.jpa.domain.support.AuditingEntityListener;

import java.time.Instant;

@Entity
@Table(name = "form_groups")
@EntityListeners(AuditingEntityListener.class)
public class FormGroup {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "tenant_id", nullable = false)
    private Long tenantId;

    @Column(name = "form_id", nullable = false)
    private Long formId;

    @Column
    private String title;

    @Column(nullable = false)
    private int position;

    @CreatedDate
    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @LastModifiedDate
    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    protected FormGroup() {}

    public FormGroup(Long tenantId, Long formId, int position) {
        this.tenantId = tenantId;
        this.formId = formId;
        this.position = position;
    }

    public Long getId() { return id; }
    public Long getTenantId() { return tenantId; }
    public Long getFormId() { return formId; }
    public String getTitle() { return title; }
    public int getPosition() { return position; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }

    public void setTitle(String title) { this.title = title; }
    public void setPosition(int position) { this.position = position; }
}
