package com.crm.tenantuser;

import com.crm.user.User;

import java.time.Instant;

public record TenantUserResponse(
    Long id,
    String email,
    String firstName,
    String lastName,
    Instant createdAt,
    Instant updatedAt
) {
    public static TenantUserResponse from(User u) {
        return new TenantUserResponse(
            u.getId(),
            u.getEmail(),
            u.getFirstName(),
            u.getLastName(),
            u.getCreatedAt(),
            u.getUpdatedAt()
        );
    }
}
