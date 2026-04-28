package com.crm.formfieldoption;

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
@Table(name = "form_field_options")
@EntityListeners(AuditingEntityListener.class)
public class FormFieldOption {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "tenant_id", nullable = false)
    private Long tenantId;

    @Column(name = "form_field_id", nullable = false)
    private Long formFieldId;

    @Column(nullable = false)
    private String name;

    @Column(nullable = false)
    private int position;

    @CreatedDate
    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @LastModifiedDate
    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    protected FormFieldOption() {}

    public FormFieldOption(Long tenantId, Long formFieldId, String name, int position) {
        this.tenantId = tenantId;
        this.formFieldId = formFieldId;
        this.name = name;
        this.position = position;
    }

    public Long getId() { return id; }
    public Long getTenantId() { return tenantId; }
    public Long getFormFieldId() { return formFieldId; }
    public String getName() { return name; }
    public int getPosition() { return position; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }

    public void setName(String name) { this.name = name; }
    public void setPosition(int position) { this.position = position; }
}
