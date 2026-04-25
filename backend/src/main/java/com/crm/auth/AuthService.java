package com.crm.auth;

import com.crm.tenant.Tenant;
import com.crm.tenant.TenantRepository;
import com.crm.user.Role;
import com.crm.user.User;
import com.crm.user.UserRepository;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.text.Normalizer;
import java.util.Locale;

import static org.springframework.http.HttpStatus.CONFLICT;
import static org.springframework.http.HttpStatus.NOT_FOUND;

@Service
public class AuthService {

    private final TenantRepository tenants;
    private final UserRepository users;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwt;

    AuthService(TenantRepository tenants, UserRepository users, PasswordEncoder passwordEncoder, JwtService jwt) {
        this.tenants = tenants;
        this.users = users;
        this.passwordEncoder = passwordEncoder;
        this.jwt = jwt;
    }

    @Transactional
    public AuthResponse signup(SignupRequest req) {
        String slug = slugify(req.tenantName());
        if (tenants.existsBySlug(slug)) {
            throw new ResponseStatusException(CONFLICT, "tenant slug already taken: " + slug);
        }
        Tenant tenant = tenants.save(new Tenant(req.tenantName(), slug));
        User user = users.save(new User(
            tenant.getId(),
            req.email().toLowerCase(Locale.ROOT),
            passwordEncoder.encode(req.password()),
            Role.OWNER
        ));
        return toResponse(user, tenant);
    }

    @Transactional(readOnly = true)
    public AuthResponse login(LoginRequest req) {
        Tenant tenant = tenants.findBySlug(req.tenantSlug())
            .orElseThrow(() -> new ResponseStatusException(NOT_FOUND, "tenant not found"));
        User user = users.findByTenantIdAndEmail(tenant.getId(), req.email().toLowerCase(Locale.ROOT))
            .orElseThrow(() -> new BadCredentialsException("invalid credentials"));
        if (!passwordEncoder.matches(req.password(), user.getPasswordHash())) {
            throw new BadCredentialsException("invalid credentials");
        }
        return toResponse(user, tenant);
    }

    private AuthResponse toResponse(User user, Tenant tenant) {
        JwtService.IssuedToken issued = jwt.issue(user);
        return new AuthResponse(
            issued.token(),
            issued.expiresAt(),
            user.getId(),
            tenant.getId(),
            tenant.getSlug(),
            user.getEmail(),
            user.getRole().name()
        );
    }

    static String slugify(String input) {
        String normalized = Normalizer.normalize(input, Normalizer.Form.NFKD)
            .replaceAll("\\p{M}", "");
        String slug = normalized.toLowerCase(Locale.ROOT)
            .replaceAll("[^a-z0-9]+", "-")
            .replaceAll("(^-|-$)", "");
        return slug.isEmpty() ? "tenant" : slug;
    }
}
