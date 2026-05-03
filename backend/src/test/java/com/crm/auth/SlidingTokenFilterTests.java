package com.crm.auth;

import com.crm.IntegrationTestBase;
import com.crm.tenant.Tenant;
import com.crm.tenant.TenantRepository;
import com.crm.user.User;
import com.crm.user.UserRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.test.web.servlet.MvcResult;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class SlidingTokenFilterTests extends IntegrationTestBase {

    @Autowired private JwtEncoder jwtEncoder;
    @Autowired private JwtDecoder jwtDecoder;
    @Autowired private JwtProperties jwtProperties;
    @Autowired private TenantRepository tenantRepository;
    @Autowired private UserRepository userRepository;

    private User createUser() {
        Tenant tenant = tenantRepository.save(new Tenant("Slide Co"));
        return userRepository.save(new User(tenant.getId(), "slide@test", "x", "Slide", "User"));
    }

    private String tokenWithIat(User user, Instant iat, Instant exp) {
        JwtClaimsSet claims = JwtClaimsSet.builder()
            .issuer(jwtProperties.issuer())
            .issuedAt(iat)
            .expiresAt(exp)
            .subject(String.valueOf(user.getId()))
            .claim("tenantId", user.getTenantId())
            .claim("email", user.getEmail())
            .claim("roles", List.of())
            .build();
        return jwtEncoder.encode(
            JwtEncoderParameters.from(JwsHeader.with(MacAlgorithm.HS256).build(), claims)
        ).getTokenValue();
    }

    @Test
    void freshTokenDoesNotEmitRefreshedHeaders() throws Exception {
        User u = createUser();
        Instant now = Instant.now();
        String token = tokenWithIat(u, now, now.plus(jwtProperties.ttlSeconds(), ChronoUnit.SECONDS));

        MvcResult result = mvc.perform(get("/api/v1/me").header("Authorization", "Bearer " + token))
            .andExpect(status().isOk())
            .andReturn();

        assertThat(result.getResponse().getHeader("X-Refreshed-Token")).isNull();
        assertThat(result.getResponse().getHeader("X-Refreshed-Expires-At")).isNull();
    }

    @Test
    void halfExpiredTokenEmitsRefreshedHeadersAndNewTokenWorks() throws Exception {
        User u = createUser();
        Instant iat = Instant.now().minusSeconds(jwtProperties.ttlSeconds() * 3 / 4);
        Instant exp = iat.plusSeconds(jwtProperties.ttlSeconds());
        String token = tokenWithIat(u, iat, exp);

        MvcResult result = mvc.perform(get("/api/v1/me").header("Authorization", "Bearer " + token))
            .andExpect(status().isOk())
            .andReturn();

        String refreshed = result.getResponse().getHeader("X-Refreshed-Token");
        String refreshedExp = result.getResponse().getHeader("X-Refreshed-Expires-At");
        assertThat(refreshed).isNotBlank();
        assertThat(refreshedExp).isNotBlank();

        var decoded = jwtDecoder.decode(refreshed);
        assertThat(decoded.getSubject()).isEqualTo(String.valueOf(u.getId()));
        assertThat(decoded.getExpiresAt()).isAfter(exp);

        mvc.perform(get("/api/v1/me").header("Authorization", "Bearer " + refreshed))
            .andExpect(status().isOk());
    }

    @Test
    void unauthenticatedRequestDoesNotEmitRefreshedHeaders() throws Exception {
        MvcResult result = mvc.perform(get("/api/v1/me"))
            .andExpect(status().isUnauthorized())
            .andReturn();

        assertThat(result.getResponse().getHeader("X-Refreshed-Token")).isNull();
    }

    @Test
    void filterIsNoOpWhenAuthenticationPrincipalIsNotJwt() throws Exception {
        org.springframework.security.core.context.SecurityContextHolder.getContext().setAuthentication(
            new org.springframework.security.authentication.UsernamePasswordAuthenticationToken("u", "p", java.util.List.of())
        );
        try {
            SlidingTokenFilter filter = new SlidingTokenFilter(new JwtService(jwtEncoder, jwtProperties));
            org.springframework.mock.web.MockHttpServletRequest req = new org.springframework.mock.web.MockHttpServletRequest();
            org.springframework.mock.web.MockHttpServletResponse res = new org.springframework.mock.web.MockHttpServletResponse();
            org.springframework.mock.web.MockFilterChain chain = new org.springframework.mock.web.MockFilterChain();

            filter.doFilter(req, res, chain);

            assertThat(res.getHeader("X-Refreshed-Token")).isNull();
            assertThat(res.getHeader("X-Refreshed-Expires-At")).isNull();
        } finally {
            org.springframework.security.core.context.SecurityContextHolder.clearContext();
        }
    }
}
