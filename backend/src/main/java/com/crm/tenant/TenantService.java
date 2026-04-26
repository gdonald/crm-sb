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
    private final TenantWithCountsRepository readRepo;

    TenantService(TenantRepository repo, TenantWithCountsRepository readRepo) {
        this.repo = repo;
        this.readRepo = readRepo;
    }

    @Transactional(readOnly = true)
    public Page<TenantResponse> list(String q, Pageable pageable) {
        Page<TenantWithCounts> page = (q == null || q.isBlank())
            ? readRepo.findAll(pageable)
            : readRepo.findAllByNameContainingIgnoreCase(q.trim(), pageable);
        return page.map(TenantResponse::from);
    }

    @Transactional(readOnly = true)
    public TenantResponse get(Long id) {
        return TenantResponse.from(loadWithCounts(id));
    }

    @Transactional
    public TenantResponse create(TenantCreateRequest req) {
        if (repo.existsByName(req.name())) {
            throw new ResponseStatusException(CONFLICT, "tenant name already taken: " + req.name());
        }
        Tenant saved = repo.saveAndFlush(new Tenant(req.name()));
        return TenantResponse.from(loadWithCounts(saved.getId()));
    }

    @Transactional
    public TenantResponse update(Long id, TenantUpdateRequest req) {
        Tenant t = repo.findById(id)
            .orElseThrow(() -> new ResponseStatusException(NOT_FOUND, "tenant not found"));
        if (repo.existsByNameAndIdNot(req.name(), id)) {
            throw new ResponseStatusException(CONFLICT, "tenant name already taken: " + req.name());
        }
        t.setName(req.name());
        repo.saveAndFlush(t);
        return TenantResponse.from(loadWithCounts(id));
    }

    @Transactional
    public void delete(Long id) {
        if (!repo.existsById(id)) {
            throw new ResponseStatusException(NOT_FOUND, "tenant not found");
        }
        repo.deleteById(id);
    }

    private TenantWithCounts loadWithCounts(Long id) {
        return readRepo.findById(id)
            .orElseThrow(() -> new ResponseStatusException(NOT_FOUND, "tenant not found"));
    }
}
