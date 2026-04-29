package com.crm.formgrouprow;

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
@Table(name = "form_group_rows")
@EntityListeners(AuditingEntityListener.class)
public class FormGroupRow {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "tenant_id", nullable = false)
    private Long tenantId;

    @Column(name = "form_group_id", nullable = false)
    private Long formGroupId;

    @Column(nullable = false)
    private int position;

    @CreatedDate
    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @LastModifiedDate
    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    protected FormGroupRow() {}

    public FormGroupRow(Long tenantId, Long formGroupId, int position) {
        this.tenantId = tenantId;
        this.formGroupId = formGroupId;
        this.position = position;
    }

    public Long getId() { return id; }
    public Long getTenantId() { return tenantId; }
    public Long getFormGroupId() { return formGroupId; }
    public int getPosition() { return position; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }

    public void setPosition(int position) { this.position = position; }
}
