package com.crm.formfieldlargerecord;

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
@Table(name = "form_field_large_records")
@EntityListeners(AuditingEntityListener.class)
public class FormFieldLargeRecord {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "tenant_id", nullable = false)
    private Long tenantId;

    @Column(name = "form_record_id", nullable = false)
    private Long formRecordId;

    @Column(name = "form_field_id", nullable = false)
    private Long formFieldId;

    @Column(name = "user_id", nullable = false)
    private Long userId;

    @Column
    private String value;

    @CreatedDate
    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @LastModifiedDate
    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    protected FormFieldLargeRecord() {}

    public FormFieldLargeRecord(Long tenantId, Long formRecordId, Long formFieldId, Long userId) {
        this.tenantId = tenantId;
        this.formRecordId = formRecordId;
        this.formFieldId = formFieldId;
        this.userId = userId;
    }

    public Long getId() { return id; }
    public Long getTenantId() { return tenantId; }
    public Long getFormRecordId() { return formRecordId; }
    public Long getFormFieldId() { return formFieldId; }
    public Long getUserId() { return userId; }
    public String getValue() { return value; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }

    public void setValue(String value) { this.value = value; }
}
