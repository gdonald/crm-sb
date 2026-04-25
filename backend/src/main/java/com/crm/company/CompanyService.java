package com.crm.company;

import com.crm.auth.CurrentUser;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import static org.springframework.http.HttpStatus.NOT_FOUND;

@Service
public class CompanyService {

    private final CompanyRepository repo;
    private final CurrentUser currentUser;

    CompanyService(CompanyRepository repo, CurrentUser currentUser) {
        this.repo = repo;
        this.currentUser = currentUser;
    }

    @Transactional(readOnly = true)
    public Page<CompanyResponse> list(String q, Pageable pageable) {
        Long tenantId = currentUser.tenantId();
        Page<Company> page = (q == null || q.isBlank())
            ? repo.findAllByTenantId(tenantId, pageable)
            : repo.findAllByTenantIdAndNameContainingIgnoreCase(tenantId, q.trim(), pageable);
        return page.map(CompanyResponse::from);
    }

    @Transactional(readOnly = true)
    public CompanyResponse get(Long id) {
        return CompanyResponse.from(loadOwned(id));
    }

    @Transactional
    public CompanyResponse create(CompanyCreateRequest req) {
        Company c = new Company(currentUser.tenantId(), req.name());
        c.setDomain(req.domain());
        c.setIndustry(req.industry());
        c.setSize(req.size());
        c.setNotes(req.notes());
        return CompanyResponse.from(repo.save(c));
    }

    @Transactional
    public CompanyResponse update(Long id, CompanyUpdateRequest req) {
        Company c = loadOwned(id);
        c.setName(req.name());
        c.setDomain(req.domain());
        c.setIndustry(req.industry());
        c.setSize(req.size());
        c.setNotes(req.notes());
        return CompanyResponse.from(repo.save(c));
    }

    @Transactional
    public void delete(Long id) {
        long deleted = repo.deleteByIdAndTenantId(id, currentUser.tenantId());
        if (deleted == 0) {
            throw new ResponseStatusException(NOT_FOUND, "company not found");
        }
    }

    private Company loadOwned(Long id) {
        return repo.findByIdAndTenantId(id, currentUser.tenantId())
            .orElseThrow(() -> new ResponseStatusException(NOT_FOUND, "company not found"));
    }
}
