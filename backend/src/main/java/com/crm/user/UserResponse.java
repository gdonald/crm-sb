package com.crm.user;

import java.time.Instant;

public record UserResponse(
    Long id,
    Long tenantId,
    String tenantName,
    String email,
    Instant createdAt,
    Instant updatedAt
) {
    public static UserResponse from(User u, String tenantName) {
        return new UserResponse(
            u.getId(),
            u.getTenantId(),
            tenantName,
            u.getEmail(),
            u.getCreatedAt(),
            u.getUpdatedAt()
        );
    }
}
