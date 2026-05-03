package com.crm.auth;

import com.crm.IntegrationTestBase;
import com.crm.user.User;
import com.crm.user.UserRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;

import java.time.Instant;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

class JwtServiceTests extends IntegrationTestBase {

    @Autowired private JwtService jwtService;
    @Autowired private JwtDecoder jwtDecoder;
    @Autowired private UserRepository userRepository;
    @Autowired private com.crm.tenant.TenantRepository tenantRepository;

    private User newUser() {
        var tenant = tenantRepository.save(new com.crm.tenant.Tenant("Reissue Co"));
        return userRepository.save(new User(tenant.getId(), "reissue@test", "x", "Re", "Issue"));
    }

    @Test
    void issueProducesDecodableTokenWithExpectedClaims() {
        User u = newUser();
        JwtService.IssuedToken issued = jwtService.issue(u, List.of("Admin"));

        Jwt decoded = jwtDecoder.decode(issued.token());
        assertThat(decoded.getSubject()).isEqualTo(String.valueOf(u.getId()));
        assertThat(((Number) decoded.getClaim("tenantId")).longValue()).isEqualTo(u.getTenantId());
        assertThat(decoded.<String>getClaim("email")).isEqualTo(u.getEmail());
        assertThat(decoded.getClaimAsStringList("roles")).containsExactly("Admin");
        assertThat(decoded.getExpiresAt().getEpochSecond()).isEqualTo(issued.expiresAt().getEpochSecond());
    }

    @Test
    void reissueCarriesClaimsAndExtendsExpiration() {
        User u = newUser();
        Instant pastIat = Instant.now().minusSeconds(3600);
        Jwt source = new Jwt(
            "x",
            pastIat,
            pastIat.plusSeconds(7200),
            Map.of("alg", "HS256"),
            Map.of(
                "sub", String.valueOf(u.getId()),
                "tenantId", u.getTenantId(),
                "email", u.getEmail(),
                "roles", List.of("Owner"),
                "iat", pastIat,
                "exp", pastIat.plusSeconds(7200)
            )
        );

        JwtService.IssuedToken refreshed = jwtService.reissue(source);
        Jwt decoded = jwtDecoder.decode(refreshed.token());

        assertThat(decoded.getSubject()).isEqualTo(String.valueOf(u.getId()));
        assertThat(decoded.<String>getClaim("email")).isEqualTo(u.getEmail());
        assertThat(decoded.getClaimAsStringList("roles")).containsExactly("Owner");
        assertThat(refreshed.expiresAt()).isAfter(source.getExpiresAt());
    }

    @Test
    void reissueDefaultsRolesToEmptyWhenClaimMissing() {
        User u = newUser();
        Instant now = Instant.now();
        Jwt source = new Jwt(
            "x", now, now.plusSeconds(60),
            Map.of("alg", "HS256"),
            Map.of(
                "sub", String.valueOf(u.getId()),
                "tenantId", u.getTenantId(),
                "email", u.getEmail()
            )
        );

        JwtService.IssuedToken refreshed = jwtService.reissue(source);
        Jwt decoded = jwtDecoder.decode(refreshed.token());
        assertThat(decoded.getClaimAsStringList("roles")).isEmpty();
    }

    @Test
    void reissueThrowsWhenTenantIdMissing() {
        Instant now = Instant.now();
        Jwt source = new Jwt(
            "x", now, now.plusSeconds(60),
            Map.of("alg", "HS256"),
            Map.of("sub", "1", "email", "u@x.test")
        );
        org.assertj.core.api.Assertions.assertThatThrownBy(() -> jwtService.reissue(source))
            .isInstanceOf(IllegalStateException.class)
            .hasMessageContaining("tenantId");
    }

    @Test
    void shouldRefreshIsTrueWhenPastHalfLife() {
        Instant iat = Instant.now().minusSeconds(60);
        Instant exp = Instant.now().plusSeconds(20);
        Jwt aged = new Jwt("x", iat, exp, Map.of("alg", "HS256"),
            Map.of("sub", "1"));
        assertThat(jwtService.shouldRefresh(aged)).isTrue();
    }

    @Test
    void shouldRefreshIsFalseWhenFresh() {
        Instant iat = Instant.now().minusSeconds(5);
        Instant exp = Instant.now().plusSeconds(3595);
        Jwt fresh = new Jwt("x", iat, exp, Map.of("alg", "HS256"),
            Map.of("sub", "1"));
        assertThat(jwtService.shouldRefresh(fresh)).isFalse();
    }

    @Test
    void shouldRefreshIsFalseWhenIatMissing() {
        Jwt noIat = new Jwt("x", null, Instant.now().plusSeconds(60),
            Map.of("alg", "HS256"), Map.of("sub", "1"));
        assertThat(jwtService.shouldRefresh(noIat)).isFalse();
    }

    @Test
    void shouldRefreshIsFalseWhenExpMissing() {
        Jwt noExp = new Jwt("x", Instant.now(), null,
            Map.of("alg", "HS256"), Map.of("sub", "1"));
        assertThat(jwtService.shouldRefresh(noExp)).isFalse();
    }

}
