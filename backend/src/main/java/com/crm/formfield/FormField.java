package com.crm.formfield;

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
@Table(name = "form_fields")
@EntityListeners(AuditingEntityListener.class)
public class FormField {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "tenant_id", nullable = false)
    private Long tenantId;

    @Column(name = "form_group_row_id", nullable = false)
    private Long formGroupRowId;

    @Column(name = "field_id", nullable = false)
    private Long fieldId;

    @Column(nullable = false)
    private int position;

    @CreatedDate
    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @LastModifiedDate
    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    protected FormField() {}

    public FormField(Long tenantId, Long formGroupRowId, Long fieldId, int position) {
        this.tenantId = tenantId;
        this.formGroupRowId = formGroupRowId;
        this.fieldId = fieldId;
        this.position = position;
    }

    public Long getId() { return id; }
    public Long getTenantId() { return tenantId; }
    public Long getFormGroupRowId() { return formGroupRowId; }
    public Long getFieldId() { return fieldId; }
    public int getPosition() { return position; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }

    public void setFormGroupRowId(Long formGroupRowId) { this.formGroupRowId = formGroupRowId; }
    public void setPosition(int position) { this.position = position; }
}
