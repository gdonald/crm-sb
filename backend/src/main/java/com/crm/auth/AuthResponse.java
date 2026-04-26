package com.crm.auth;

import java.time.Instant;

public record AuthResponse(
    String token,
    Instant expiresAt,
    Long userId,
    Long tenantId,
    String email
) {}
