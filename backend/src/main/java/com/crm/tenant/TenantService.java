package com.crm.tenant;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import static org.springframework.http.HttpStatus.CONFLICT;
import static org.springframework.http.HttpStatus.NOT_FOUND;

@Service
public class TenantService {

    private final TenantRepository repo;

    TenantService(TenantRepository repo) {
        this.repo = repo;
    }

    @Transactional(readOnly = true)
    public Page<TenantResponse> list(String q, Pageable pageable) {
        Page<Tenant> page = (q == null || q.isBlank())
            ? repo.findAll(pageable)
            : repo.findAllByNameContainingIgnoreCase(q.trim(), pageable);
        return page.map(TenantResponse::from);
    }

    @Transactional(readOnly = true)
    public TenantResponse get(Long id) {
        return TenantResponse.from(load(id));
    }

    @Transactional
    public TenantResponse create(TenantCreateRequest req) {
        if (repo.existsByName(req.name())) {
            throw new ResponseStatusException(CONFLICT, "tenant name already taken: " + req.name());
        }
        Tenant t = repo.save(new Tenant(req.name()));
        return TenantResponse.from(t);
    }

    @Transactional
    public TenantResponse update(Long id, TenantUpdateRequest req) {
        Tenant t = load(id);
        if (repo.existsByNameAndIdNot(req.name(), id)) {
            throw new ResponseStatusException(CONFLICT, "tenant name already taken: " + req.name());
        }
        t.setName(req.name());
        return TenantResponse.from(repo.save(t));
    }

    @Transactional
    public void delete(Long id) {
        if (!repo.existsById(id)) {
            throw new ResponseStatusException(NOT_FOUND, "tenant not found");
        }
        repo.deleteById(id);
    }

    private Tenant load(Long id) {
        return repo.findById(id)
            .orElseThrow(() -> new ResponseStatusException(NOT_FOUND, "tenant not found"));
    }
}
