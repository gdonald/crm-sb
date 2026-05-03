package com.crm.auth;

import com.crm.dealstage.DealStageSeeder;
import com.crm.leadstatus.LeadStatusSeeder;
import com.crm.role.Role;
import com.crm.role.RoleRepository;
import com.crm.tenant.Tenant;
import com.crm.tenant.TenantRepository;
import com.crm.user.User;
import com.crm.user.UserRepository;
import com.crm.userrole.UserRole;
import com.crm.userrole.UserRoleRepository;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Locale;

import static org.springframework.http.HttpStatus.CONFLICT;

@Service
public class AuthService {

    private final TenantRepository tenants;
    private final UserRepository users;
    private final RoleRepository roles;
    private final UserRoleRepository userRoles;
    private final LeadStatusSeeder leadStatusSeeder;
    private final DealStageSeeder dealStageSeeder;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwt;

    AuthService(
        TenantRepository tenants,
        UserRepository users,
        RoleRepository roles,
        UserRoleRepository userRoles,
        LeadStatusSeeder leadStatusSeeder,
        DealStageSeeder dealStageSeeder,
        PasswordEncoder passwordEncoder,
        JwtService jwt
    ) {
        this.tenants = tenants;
        this.users = users;
        this.roles = roles;
        this.userRoles = userRoles;
        this.leadStatusSeeder = leadStatusSeeder;
        this.dealStageSeeder = dealStageSeeder;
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
        leadStatusSeeder.seedDefaults(tenant.getId());
        dealStageSeeder.seedDefaults(tenant.getId());
        User user = users.save(new User(
            tenant.getId(),
            email,
            passwordEncoder.encode(req.password()),
            req.firstName(),
            req.lastName()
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
        List<String> roleNames = rolesFor(user.getId());
        JwtService.IssuedToken issued = jwt.issue(user, roleNames);
        return new AuthResponse(
            issued.token(),
            issued.expiresAt(),
            user.getId(),
            tenant.getId(),
            user.getEmail(),
            user.getFirstName(),
            user.getLastName(),
            roleNames
        );
    }

    private List<String> rolesFor(Long userId) {
        List<Long> ids = userRoles.findAllByUserId(userId).stream().map(UserRole::getRoleId).toList();
        if (ids.isEmpty()) return List.of();
        return roles.findAllById(ids).stream().map(Role::getName).toList();
    }
}
