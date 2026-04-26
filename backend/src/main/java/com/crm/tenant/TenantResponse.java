package com.crm.tenant;

import java.time.Instant;

public record TenantResponse(
    Long id,
    String name,
    Instant createdAt,
    Instant updatedAt
) {
    public static TenantResponse from(Tenant t) {
        return new TenantResponse(
            t.getId(),
            t.getName(),
            t.getCreatedAt(),
            t.getUpdatedAt()
        );
    }
}
