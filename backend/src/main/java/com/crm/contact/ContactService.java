package com.crm.contact;

import com.crm.auth.CurrentUser;
import com.crm.company.CompanyRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import static org.springframework.http.HttpStatus.NOT_FOUND;

@Service
public class ContactService {

    private final ContactRepository contacts;
    private final CompanyRepository companies;
    private final CurrentUser currentUser;

    ContactService(ContactRepository contacts, CompanyRepository companies, CurrentUser currentUser) {
        this.contacts = contacts;
        this.companies = companies;
        this.currentUser = currentUser;
    }

    @Transactional(readOnly = true)
    public Page<ContactResponse> listForTenant(String q, Long companyIdFilter, Pageable pageable) {
        Long tenantId = currentUser.tenantId();
        Page<Contact> page;
        if (q != null && !q.isBlank()) {
            page = contacts.searchByTenantId(tenantId, q.trim(), pageable);
        } else if (companyIdFilter != null) {
            page = contacts.findAllByTenantIdAndCompanyId(tenantId, companyIdFilter, pageable);
        } else {
            page = contacts.findAllByTenantId(tenantId, pageable);
        }
        return page.map(ContactResponse::from);
    }

    @Transactional(readOnly = true)
    public Page<ContactResponse> listForCompany(Long companyId, Pageable pageable) {
        Long tenantId = currentUser.tenantId();
        requireOwnedCompany(companyId, tenantId);
        return contacts.findAllByTenantIdAndCompanyId(tenantId, companyId, pageable)
            .map(ContactResponse::from);
    }

    @Transactional(readOnly = true)
    public ContactResponse get(Long id) {
        return ContactResponse.from(loadOwned(id));
    }

    @Transactional
    public ContactResponse create(Long companyId, ContactCreateRequest req) {
        Long tenantId = currentUser.tenantId();
        requireOwnedCompany(companyId, tenantId);

        Contact c = new Contact(tenantId, companyId, req.firstName());
        c.setLastName(req.lastName());
        c.setEmail(req.email());
        c.setPhone(req.phone());
        c.setTitle(req.title());
        c.setNotes(req.notes());
        return ContactResponse.from(contacts.save(c));
    }

    @Transactional
    public ContactResponse update(Long id, ContactUpdateRequest req) {
        Long tenantId = currentUser.tenantId();
        Contact c = loadOwned(id);

        if (!req.companyId().equals(c.getCompanyId())) {
            requireOwnedCompany(req.companyId(), tenantId);
            c.setCompanyId(req.companyId());
        }
        c.setFirstName(req.firstName());
        c.setLastName(req.lastName());
        c.setEmail(req.email());
        c.setPhone(req.phone());
        c.setTitle(req.title());
        c.setNotes(req.notes());
        return ContactResponse.from(contacts.save(c));
    }

    @Transactional
    public void delete(Long id) {
        long deleted = contacts.deleteByIdAndTenantId(id, currentUser.tenantId());
        if (deleted == 0) {
            throw new ResponseStatusException(NOT_FOUND, "contact not found");
        }
    }

    private Contact loadOwned(Long id) {
        return contacts.findByIdAndTenantId(id, currentUser.tenantId())
            .orElseThrow(() -> new ResponseStatusException(NOT_FOUND, "contact not found"));
    }

    private void requireOwnedCompany(Long companyId, Long tenantId) {
        if (!companies.existsByIdAndTenantId(companyId, tenantId)) {
            throw new ResponseStatusException(NOT_FOUND, "company not found");
        }
    }
}
