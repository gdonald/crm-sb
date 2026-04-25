package com.crm.company;

import java.time.Instant;

public record CompanyResponse(
    Long id,
    String name,
    String domain,
    String industry,
    String size,
    String notes,
    Instant createdAt,
    Instant updatedAt
) {
    public static CompanyResponse from(Company c) {
        return new CompanyResponse(
            c.getId(),
            c.getName(),
            c.getDomain(),
            c.getIndustry(),
            c.getSize(),
            c.getNotes(),
            c.getCreatedAt(),
            c.getUpdatedAt()
        );
    }
}
