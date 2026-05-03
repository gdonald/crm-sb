package com.crm.auth;

import java.time.Instant;
import java.util.List;

public record AuthResponse(
    String token,
    Instant expiresAt,
    Long userId,
    Long tenantId,
    String email,
    String firstName,
    String lastName,
    List<String> roles
) {}
