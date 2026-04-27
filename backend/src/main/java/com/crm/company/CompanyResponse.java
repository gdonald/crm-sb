package com.crm.company;

import java.time.Instant;

public record CompanyResponse(
    Long id,
    String name,
    Instant createdAt,
    Instant updatedAt,
    long contactCount
) {
    public static CompanyResponse from(CompanyWithContacts c) {
        return new CompanyResponse(
            c.getId(),
            c.getName(),
            c.getCreatedAt(),
            c.getUpdatedAt(),
            c.getContactCount()
        );
    }
}
