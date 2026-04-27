package com.crm.company;

import com.crm.auth.CurrentUser;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import static org.springframework.http.HttpStatus.CONFLICT;
import static org.springframework.http.HttpStatus.NOT_FOUND;

@Service
public class CompanyService {

    private final CompanyRepository repo;
    private final CompanyWithContactsRepository readRepo;
    private final CurrentUser currentUser;

    CompanyService(CompanyRepository repo, CompanyWithContactsRepository readRepo, CurrentUser currentUser) {
        this.repo = repo;
        this.readRepo = readRepo;
        this.currentUser = currentUser;
    }

    @Transactional(readOnly = true)
    public Page<CompanyResponse> list(String q, Pageable pageable) {
        Long tenantId = currentUser.tenantId();
        Page<CompanyWithContacts> page = (q == null || q.isBlank())
            ? readRepo.findAllByTenantId(tenantId, pageable)
            : readRepo.findAllByTenantIdAndNameContainingIgnoreCase(tenantId, q.trim(), pageable);
        return page.map(CompanyResponse::from);
    }

    @Transactional(readOnly = true)
    public CompanyResponse get(Long id) {
        return CompanyResponse.from(loadWithContactsOwned(id));
    }

    @Transactional
    public CompanyResponse create(CompanyCreateRequest req) {
        Long tenantId = currentUser.tenantId();
        if (repo.existsByTenantIdAndName(tenantId, req.name())) {
            throw new ResponseStatusException(CONFLICT, "company name already taken: " + req.name());
        }
        Company saved = repo.saveAndFlush(new Company(tenantId, req.name()));
        return CompanyResponse.from(loadWithContactsOwned(saved.getId()));
    }

    @Transactional
    public CompanyResponse update(Long id, CompanyUpdateRequest req) {
        Company c = repo.findByIdAndTenantId(id, currentUser.tenantId())
            .orElseThrow(() -> new ResponseStatusException(NOT_FOUND, "company not found"));
        if (repo.existsByTenantIdAndNameAndIdNot(currentUser.tenantId(), req.name(), id)) {
            throw new ResponseStatusException(CONFLICT, "company name already taken: " + req.name());
        }
        c.setName(req.name());
        repo.saveAndFlush(c);
        return CompanyResponse.from(loadWithContactsOwned(id));
    }

    @Transactional
    public void delete(Long id) {
        long deleted = repo.deleteByIdAndTenantId(id, currentUser.tenantId());
        if (deleted == 0) {
            throw new ResponseStatusException(NOT_FOUND, "company not found");
        }
    }

    private CompanyWithContacts loadWithContactsOwned(Long id) {
        return readRepo.findByIdAndTenantId(id, currentUser.tenantId())
            .orElseThrow(() -> new ResponseStatusException(NOT_FOUND, "company not found"));
    }
}
