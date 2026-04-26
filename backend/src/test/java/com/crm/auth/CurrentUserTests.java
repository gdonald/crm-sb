package com.crm.auth;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.authentication.AnonymousAuthenticationToken;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;

import java.time.Instant;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class CurrentUserTests {

    private final CurrentUser currentUser = new CurrentUser();

    @AfterEach
    void clearContext() {
        SecurityContextHolder.clearContext();
    }

    private static Jwt jwtWithClaims(Map<String, Object> claims) {
        return new Jwt("token", Instant.now(), Instant.now().plusSeconds(60),
            Map.of("alg", "HS256"),
            claims);
    }

    private static void setAuthenticatedJwt(Jwt jwt) {
        SecurityContextHolder.getContext().setAuthentication(new JwtAuthenticationToken(jwt));
    }

    @Test
    void returnsClaimsFromAuthenticatedJwt() {
        setAuthenticatedJwt(jwtWithClaims(Map.of(
            "sub", "42",
            "tenantId", 7,
            "email", "u@x.test",
            "roles", List.of("Admin", "Owner")
        )));

        assertThat(currentUser.userId()).isEqualTo(42L);
        assertThat(currentUser.tenantId()).isEqualTo(7L);
        assertThat(currentUser.email()).isEqualTo("u@x.test");
        assertThat(currentUser.roles()).containsExactly("Admin", "Owner");
    }

    @Test
    void rolesDefaultsToEmptyWhenClaimMissing() {
        setAuthenticatedJwt(jwtWithClaims(Map.of("sub", "1", "tenantId", 1, "email", "u@x.test")));
        assertThat(currentUser.roles()).isEmpty();
    }

    @Test
    void tenantIdThrowsWhenClaimIsMissing() {
        setAuthenticatedJwt(jwtWithClaims(Map.of("sub", "1", "email", "u@x.test")));
        assertThatThrownBy(currentUser::tenantId)
            .isInstanceOf(IllegalStateException.class)
            .hasMessageContaining("tenantId");
    }

    @Test
    void throwsWhenNoAuthenticationInContext() {
        SecurityContextHolder.clearContext();
        assertThatThrownBy(currentUser::tenantId)
            .isInstanceOf(IllegalStateException.class)
            .hasMessageContaining("no authenticated JWT");
    }

    @Test
    void throwsWhenAuthenticationPrincipalIsNotJwt() {
        SecurityContextHolder.getContext().setAuthentication(
            new UsernamePasswordAuthenticationToken("u", "p", List.of()));
        assertThatThrownBy(currentUser::userId)
            .isInstanceOf(IllegalStateException.class)
            .hasMessageContaining("no authenticated JWT");
    }

    @Test
    void throwsWhenAnonymousAuthentication() {
        SecurityContextHolder.getContext().setAuthentication(
            new AnonymousAuthenticationToken("k", "anon", List.of(() -> "ROLE_ANONYMOUS")));
        assertThatThrownBy(currentUser::email)
            .isInstanceOf(IllegalStateException.class);
    }
}
