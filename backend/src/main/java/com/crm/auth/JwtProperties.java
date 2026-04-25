package com.crm.auth;

import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "crm.jwt")
public record JwtProperties(String secret, long ttlSeconds, String issuer) {}
