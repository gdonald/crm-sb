package com.crm.deal;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

public record DealResponse(
    Long id,
    String name,
    Long companyId,
    Long dealStageId,
    String dealStageName,
    Long ownerId,
    Long leadId,
    BigDecimal amount,
    LocalDate expectedCloseDate,
    int position,
    Instant archivedAt,
    List<Long> contactIds,
    Instant createdAt,
    Instant updatedAt
) {
    public static DealResponse of(Deal d, String stageName, List<Long> contactIds) {
        return new DealResponse(
            d.getId(),
            d.getName(),
            d.getCompanyId(),
            d.getDealStageId(),
            stageName,
            d.getOwnerId(),
            d.getLeadId(),
            d.getAmount(),
            d.getExpectedCloseDate(),
            d.getPosition(),
            d.getArchivedAt(),
            contactIds,
            d.getCreatedAt(),
            d.getUpdatedAt()
        );
    }
}
