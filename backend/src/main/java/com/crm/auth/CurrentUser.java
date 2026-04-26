package com.crm.auth;

import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.stereotype.Component;

import java.util.List;

@Component
public class CurrentUser {

    public Long userId() {
        return Long.valueOf(jwt().getSubject());
    }

    public Long tenantId() {
        Number n = jwt().getClaim("tenantId");
        if (n == null) {
            throw new IllegalStateException("JWT missing tenantId claim");
        }
        return n.longValue();
    }

    public String email() {
        return jwt().getClaim("email");
    }

    public List<String> roles() {
        List<String> r = jwt().getClaimAsStringList("roles");
        return r == null ? List.of() : r;
    }

    private Jwt jwt() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || !(auth.getPrincipal() instanceof Jwt jwt)) {
            throw new IllegalStateException("no authenticated JWT in security context");
        }
        return jwt;
    }
}
