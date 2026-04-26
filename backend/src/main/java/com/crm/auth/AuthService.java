package com.crm.auth;

import com.crm.tenant.Tenant;
import com.crm.tenant.TenantRepository;
import com.crm.user.User;
import com.crm.user.UserRepository;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.Locale;

import static org.springframework.http.HttpStatus.CONFLICT;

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
        String email = req.email().toLowerCase(Locale.ROOT);
        if (users.existsByEmail(email)) {
            throw new ResponseStatusException(CONFLICT, "email already taken: " + email);
        }
        if (tenants.existsByName(req.tenantName())) {
            throw new ResponseStatusException(CONFLICT, "tenant name already taken: " + req.tenantName());
        }
        Tenant tenant = tenants.save(new Tenant(req.tenantName()));
        User user = users.save(new User(
            tenant.getId(),
            email,
            passwordEncoder.encode(req.password())
        ));
        return toResponse(user, tenant);
    }

    @Transactional(readOnly = true)
    public AuthResponse login(LoginRequest req) {
        User user = users.findByEmail(req.email().toLowerCase(Locale.ROOT))
            .orElseThrow(() -> new BadCredentialsException("invalid credentials"));
        if (!passwordEncoder.matches(req.password(), user.getPasswordHash())) {
            throw new BadCredentialsException("invalid credentials");
        }
        Tenant tenant = tenants.getReferenceById(user.getTenantId());
        return toResponse(user, tenant);
    }

    private AuthResponse toResponse(User user, Tenant tenant) {
        JwtService.IssuedToken issued = jwt.issue(user);
        return new AuthResponse(
            issued.token(),
            issued.expiresAt(),
            user.getId(),
            tenant.getId(),
            user.getEmail()
        );
    }
}
