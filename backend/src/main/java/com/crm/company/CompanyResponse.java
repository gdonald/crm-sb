package com.crm.company;

import java.time.Instant;

public record CompanyResponse(
    Long id,
    String name,
    Instant createdAt,
    Instant updatedAt
) {
    public static CompanyResponse from(Company c) {
        return new CompanyResponse(
            c.getId(),
            c.getName(),
            c.getCreatedAt(),
            c.getUpdatedAt()
        );
    }
}
