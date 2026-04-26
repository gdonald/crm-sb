package com.crm.field;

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
@Table(name = "fields")
@EntityListeners(AuditingEntityListener.class)
public class Field {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "tenant_id", nullable = false)
    private Long tenantId;

    @Column(name = "field_type_id", nullable = false)
    private Long fieldTypeId;

    @Column(nullable = false, unique = true, length = 36)
    private String uuid;

    @Column(nullable = false)
    private String name;

    @Column(nullable = false)
    private String label;

    @Column
    private String placeholder;

    @Column(columnDefinition = "TEXT")
    private String help;

    @CreatedDate
    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @LastModifiedDate
    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    protected Field() {}

    public Field(Long tenantId, Long fieldTypeId, String uuid, String name, String label) {
        this.tenantId = tenantId;
        this.fieldTypeId = fieldTypeId;
        this.uuid = uuid;
        this.name = name;
        this.label = label;
    }

    public Long getId() { return id; }
    public Long getTenantId() { return tenantId; }
    public Long getFieldTypeId() { return fieldTypeId; }
    public String getUuid() { return uuid; }
    public String getName() { return name; }
    public String getLabel() { return label; }
    public String getPlaceholder() { return placeholder; }
    public String getHelp() { return help; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }

    public void setFieldTypeId(Long fieldTypeId) { this.fieldTypeId = fieldTypeId; }
    public void setName(String name) { this.name = name; }
    public void setLabel(String label) { this.label = label; }
    public void setPlaceholder(String placeholder) { this.placeholder = placeholder; }
    public void setHelp(String help) { this.help = help; }
}
