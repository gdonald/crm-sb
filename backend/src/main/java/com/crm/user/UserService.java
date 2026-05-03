package com.crm.user;

import com.crm.auth.CurrentUser;
import com.crm.tenant.Tenant;
import com.crm.tenant.TenantRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

import static org.springframework.http.HttpStatus.BAD_REQUEST;
import static org.springframework.http.HttpStatus.CONFLICT;
import static org.springframework.http.HttpStatus.NOT_FOUND;

@Service
public class UserService {

    private final UserRepository repo;
    private final TenantRepository tenants;
    private final PasswordEncoder passwords;
    private final CurrentUser currentUser;

    UserService(UserRepository repo, TenantRepository tenants, PasswordEncoder passwords, CurrentUser currentUser) {
        this.repo = repo;
        this.tenants = tenants;
        this.passwords = passwords;
        this.currentUser = currentUser;
    }

    @Transactional(readOnly = true)
    public Page<UserResponse> list(String q, Long tenantId, Pageable pageable) {
        String trimmed = (q == null || q.isBlank()) ? null : q.trim();
        Page<User> page;
        if (tenantId != null) {
            page = trimmed != null
                ? repo.findAllByTenantIdAndEmailContainingIgnoreCase(tenantId, trimmed, pageable)
                : repo.findAllByTenantId(tenantId, pageable);
        } else {
            page = trimmed != null
                ? repo.findAllByEmailContainingIgnoreCase(trimmed, pageable)
                : repo.findAll(pageable);
        }
        Map<Long, String> tenantNames = tenantNamesFor(page.getContent());
        return page.map(u -> UserResponse.from(u, tenantNames.get(u.getTenantId())));
    }

    @Transactional(readOnly = true)
    public UserResponse get(Long id) {
        User u = load(id);
        return UserResponse.from(u, tenantNameFor(u.getTenantId()));
    }

    @Transactional
    public UserResponse create(UserCreateRequest req) {
        Tenant tenant = tenants.findById(req.tenantId())
            .orElseThrow(() -> new ResponseStatusException(BAD_REQUEST, "unknown tenantId"));
        if (repo.existsByEmail(req.email())) {
            throw new ResponseStatusException(CONFLICT, "email already taken: " + req.email());
        }
        User u = repo.save(new User(
            req.tenantId(), req.email(), passwords.encode(req.password()),
            req.firstName(), req.lastName()));
        return UserResponse.from(u, tenant.getName());
    }

    @Transactional
    public UserResponse update(Long id, UserUpdateRequest req) {
        User u = load(id);
        Tenant tenant = tenants.findById(req.tenantId())
            .orElseThrow(() -> new ResponseStatusException(BAD_REQUEST, "unknown tenantId"));
        if (repo.existsByEmailAndIdNot(req.email(), id)) {
            throw new ResponseStatusException(CONFLICT, "email already taken: " + req.email());
        }
        u.setTenantId(req.tenantId());
        u.setEmail(req.email());
        u.setFirstName(req.firstName());
        u.setLastName(req.lastName());
        if (req.password() != null && !req.password().isBlank()) {
            if (req.password().length() < 8) {
                throw new ResponseStatusException(BAD_REQUEST, "password must be at least 8 characters");
            }
            u.setPasswordHash(passwords.encode(req.password()));
        }
        return UserResponse.from(repo.save(u), tenant.getName());
    }

    @Transactional
    public void delete(Long id) {
        if (id.equals(currentUser.userId())) {
            throw new ResponseStatusException(BAD_REQUEST, "cannot delete your own account");
        }
        if (!repo.existsById(id)) {
            throw new ResponseStatusException(NOT_FOUND, "user not found");
        }
        repo.deleteById(id);
    }

    private User load(Long id) {
        return repo.findById(id)
            .orElseThrow(() -> new ResponseStatusException(NOT_FOUND, "user not found"));
    }

    private String tenantNameFor(Long tenantId) {
        return tenants.findById(tenantId).map(Tenant::getName).orElse(null);
    }

    private Map<Long, String> tenantNamesFor(List<User> users) {
        Set<Long> ids = users.stream().map(User::getTenantId).collect(Collectors.toCollection(HashSet::new));
        return tenants.findAllById(ids).stream()
            .collect(Collectors.toMap(Tenant::getId, Tenant::getName));
    }
}
