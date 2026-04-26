package com.crm.tenant;

import java.time.Instant;

public record TenantResponse(
    Long id,
    String name,
    Instant createdAt,
    Instant updatedAt,
    long userCount,
    long contactCount,
    long companyCount
) {
    public static TenantResponse from(TenantWithCounts t) {
        return new TenantResponse(
            t.getId(),
            t.getName(),
            t.getCreatedAt(),
            t.getUpdatedAt(),
            t.getUserCount(),
            t.getContactCount(),
            t.getCompanyCount()
        );
    }
}
