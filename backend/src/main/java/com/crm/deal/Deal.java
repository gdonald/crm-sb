package com.crm.deal;

import com.crm.dealstage.DealStage;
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

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;

@Entity
@Table(name = "deals")
@EntityListeners(AuditingEntityListener.class)
public class Deal {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "tenant_id", nullable = false)
    private Long tenantId;

    @Column(name = "company_id", nullable = false)
    private Long companyId;

    @Column(name = "deal_stage_id", nullable = false)
    private Long dealStageId;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "deal_stage_id", insertable = false, updatable = false)
    private DealStage dealStage;

    @Column(name = "owner_id", nullable = false)
    private Long ownerId;

    @Column(name = "lead_id")
    private Long leadId;

    @Column(nullable = false)
    private String name;

    @Column
    private BigDecimal amount;

    @Column(name = "expected_close_date")
    private LocalDate expectedCloseDate;

    @Column(nullable = false)
    private int position;

    @Column(name = "archived_at")
    private Instant archivedAt;

    @CreatedDate
    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @LastModifiedDate
    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    protected Deal() {}

    public Deal(Long tenantId, Long companyId, Long dealStageId, Long ownerId, String name) {
        this.tenantId = tenantId;
        this.companyId = companyId;
        this.dealStageId = dealStageId;
        this.ownerId = ownerId;
        this.name = name;
    }

    public Long getId() { return id; }
    public Long getTenantId() { return tenantId; }
    public Long getCompanyId() { return companyId; }
    public Long getDealStageId() { return dealStageId; }
    public DealStage getDealStage() { return dealStage; }
    public Long getOwnerId() { return ownerId; }
    public Long getLeadId() { return leadId; }
    public String getName() { return name; }
    public BigDecimal getAmount() { return amount; }
    public LocalDate getExpectedCloseDate() { return expectedCloseDate; }
    public int getPosition() { return position; }
    public Instant getArchivedAt() { return archivedAt; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }

    public void setCompanyId(Long companyId) { this.companyId = companyId; }
    public void setDealStageId(Long dealStageId) { this.dealStageId = dealStageId; }
    public void setOwnerId(Long ownerId) { this.ownerId = ownerId; }
    public void setLeadId(Long leadId) { this.leadId = leadId; }
    public void setName(String name) { this.name = name; }
    public void setAmount(BigDecimal amount) { this.amount = amount; }
    public void setExpectedCloseDate(LocalDate expectedCloseDate) { this.expectedCloseDate = expectedCloseDate; }
    public void setPosition(int position) { this.position = position; }
    public void setArchivedAt(Instant archivedAt) { this.archivedAt = archivedAt; }
}
