package com.crm.tenantuser;

import com.crm.user.User;

import java.time.Instant;

public record TenantUserResponse(
    Long id,
    String email,
    Instant createdAt,
    Instant updatedAt
) {
    public static TenantUserResponse from(User u) {
        return new TenantUserResponse(
            u.getId(),
            u.getEmail(),
            u.getCreatedAt(),
            u.getUpdatedAt()
        );
    }
}
