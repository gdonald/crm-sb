package com.crm.user;

import java.time.Instant;

public record UserResponse(
    Long id,
    Long tenantId,
    String tenantName,
    String email,
    String firstName,
    String lastName,
    Instant createdAt,
    Instant updatedAt
) {
    public static UserResponse from(User u, String tenantName) {
        return new UserResponse(
            u.getId(),
            u.getTenantId(),
            tenantName,
            u.getEmail(),
            u.getFirstName(),
            u.getLastName(),
            u.getCreatedAt(),
            u.getUpdatedAt()
        );
    }
}
