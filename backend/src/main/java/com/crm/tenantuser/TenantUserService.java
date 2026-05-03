package com.crm.tenantuser;

import com.crm.auth.CurrentUser;
import com.crm.user.User;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Set;

import static org.springframework.http.HttpStatus.BAD_REQUEST;
import static org.springframework.http.HttpStatus.CONFLICT;
import static org.springframework.http.HttpStatus.FORBIDDEN;
import static org.springframework.http.HttpStatus.NOT_FOUND;

@Service
public class TenantUserService {

    private static final Set<String> MANAGE_ROLES = Set.of("Admin", "Owner");

    private final TenantUserRepository repo;
    private final CurrentUser currentUser;
    private final PasswordEncoder passwords;

    TenantUserService(TenantUserRepository repo, CurrentUser currentUser, PasswordEncoder passwords) {
        this.repo = repo;
        this.currentUser = currentUser;
        this.passwords = passwords;
    }

    @Transactional(readOnly = true)
    public Page<TenantUserResponse> list(String q, Pageable pageable) {
        requireManageRole();
        Long tenantId = currentUser.tenantId();
        Page<User> page = (q == null || q.isBlank())
            ? repo.findAllByTenantId(tenantId, pageable)
            : repo.findAllByTenantIdAndEmailContainingIgnoreCase(tenantId, q.trim(), pageable);
        return page.map(TenantUserResponse::from);
    }

    @Transactional(readOnly = true)
    public TenantUserResponse get(Long id) {
        requireManageRole();
        return TenantUserResponse.from(load(id));
    }

    @Transactional
    public TenantUserResponse create(TenantUserCreateRequest req) {
        requireManageRole();
        if (repo.existsByEmail(req.email())) {
            throw new ResponseStatusException(CONFLICT, "email already taken: " + req.email());
        }
        User u = repo.save(new User(
            currentUser.tenantId(), req.email(), passwords.encode(req.password()),
            req.firstName(), req.lastName()));
        return TenantUserResponse.from(u);
    }

    @Transactional
    public TenantUserResponse update(Long id, TenantUserUpdateRequest req) {
        requireManageRole();
        User u = load(id);
        if (repo.existsByEmailAndIdNot(req.email(), id)) {
            throw new ResponseStatusException(CONFLICT, "email already taken: " + req.email());
        }
        u.setEmail(req.email());
        u.setFirstName(req.firstName());
        u.setLastName(req.lastName());
        if (req.password() != null && !req.password().isBlank()) {
            if (req.password().length() < 8) {
                throw new ResponseStatusException(BAD_REQUEST, "password must be at least 8 characters");
            }
            u.setPasswordHash(passwords.encode(req.password()));
        }
        return TenantUserResponse.from(repo.save(u));
    }

    @Transactional
    public void delete(Long id) {
        requireManageRole();
        if (id.equals(currentUser.userId())) {
            throw new ResponseStatusException(BAD_REQUEST, "cannot delete your own account");
        }
        User u = load(id);
        repo.delete(u);
    }

    private User load(Long id) {
        return repo.findByIdAndTenantId(id, currentUser.tenantId())
            .orElseThrow(() -> new ResponseStatusException(NOT_FOUND, "user not found"));
    }

    private void requireManageRole() {
        List<String> roles = currentUser.roles();
        for (String r : roles) {
            if (MANAGE_ROLES.contains(r)) return;
        }
        throw new ResponseStatusException(FORBIDDEN, "requires Owner or Admin role");
    }
}
