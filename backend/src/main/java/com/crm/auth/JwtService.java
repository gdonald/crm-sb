package com.crm.auth;

import com.crm.user.User;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;

@Service
public class JwtService {

    private final JwtEncoder encoder;
    private final JwtProperties props;

    JwtService(JwtEncoder encoder, JwtProperties props) {
        this.encoder = encoder;
        this.props = props;
    }

    public IssuedToken issue(User user, List<String> roles) {
        return issueWith(user.getId(), user.getTenantId(), user.getEmail(), roles);
    }

    public IssuedToken reissue(Jwt source) {
        Long userId = Long.valueOf(source.getSubject());
        Number tenantId = source.getClaim("tenantId");
        if (tenantId == null) {
            throw new IllegalStateException("JWT missing tenantId claim");
        }
        String email = source.getClaim("email");
        List<String> roles = source.getClaimAsStringList("roles");
        return issueWith(userId, tenantId.longValue(), email, roles == null ? List.of() : roles);
    }

    public boolean shouldRefresh(Jwt source) {
        Instant issuedAt = source.getIssuedAt();
        Instant expiresAt = source.getExpiresAt();
        if (issuedAt == null || expiresAt == null) return false;
        long ttlMs = expiresAt.toEpochMilli() - issuedAt.toEpochMilli();
        long elapsedMs = Instant.now().toEpochMilli() - issuedAt.toEpochMilli();
        return elapsedMs * 2 > ttlMs;
    }

    private IssuedToken issueWith(Long userId, Long tenantId, String email, List<String> roles) {
        Instant now = Instant.now();
        Instant expiresAt = now.plus(props.ttlSeconds(), ChronoUnit.SECONDS);
        JwtClaimsSet claims = JwtClaimsSet.builder()
            .issuer(props.issuer())
            .issuedAt(now)
            .expiresAt(expiresAt)
            .subject(String.valueOf(userId))
            .claim("tenantId", tenantId)
            .claim("email", email)
            .claim("roles", roles)
            .build();
        String token = encoder.encode(
            JwtEncoderParameters.from(JwsHeader.with(MacAlgorithm.HS256).build(), claims)
        ).getTokenValue();
        return new IssuedToken(token, expiresAt);
    }

    public record IssuedToken(String token, Instant expiresAt) {}
}
