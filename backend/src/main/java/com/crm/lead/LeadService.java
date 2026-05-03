package com.crm.lead;

import com.crm.auth.CurrentUser;
import com.crm.company.Company;
import com.crm.company.CompanyRepository;
import com.crm.contact.Contact;
import com.crm.contact.ContactRepository;
import com.crm.leadstatus.LeadStatus;
import com.crm.leadstatus.LeadStatusRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import static org.springframework.http.HttpStatus.BAD_REQUEST;
import static org.springframework.http.HttpStatus.CONFLICT;
import static org.springframework.http.HttpStatus.NOT_FOUND;

@Service
public class LeadService {

    static final String STATUS_NEW = "new";
    static final String STATUS_CONVERTED = "converted";

    private final LeadRepository leads;
    private final LeadStatusRepository leadStatuses;
    private final CompanyRepository companies;
    private final ContactRepository contacts;
    private final CurrentUser currentUser;

    LeadService(
        LeadRepository leads,
        LeadStatusRepository leadStatuses,
        CompanyRepository companies,
        ContactRepository contacts,
        CurrentUser currentUser
    ) {
        this.leads = leads;
        this.leadStatuses = leadStatuses;
        this.companies = companies;
        this.contacts = contacts;
        this.currentUser = currentUser;
    }

    @Transactional(readOnly = true)
    public Page<LeadResponse> list(Long leadStatusIdFilter, Pageable pageable) {
        Long tenantId = currentUser.tenantId();
        Page<Lead> page = leadStatusIdFilter != null
            ? leads.findAllByTenantIdAndLeadStatusId(tenantId, leadStatusIdFilter, pageable)
            : leads.findAllByTenantId(tenantId, pageable);
        return page.map(LeadResponse::from);
    }

    @Transactional(readOnly = true)
    public LeadResponse get(Long id) {
        return LeadResponse.from(loadOwned(id));
    }

    @Transactional
    public LeadResponse create(LeadCreateRequest req) {
        Long tenantId = currentUser.tenantId();
        LeadStatus status = req.leadStatusId() != null
            ? loadOwnedStatus(req.leadStatusId(), tenantId)
            : loadDefaultStatus(tenantId);

        Lead l = new Lead(tenantId, status.getId(), req.lastName());
        l.setFirstName(req.firstName());
        l.setCompanyName(req.companyName());
        l.setPhone(req.phone());
        l.setEmail(req.email());
        return LeadResponse.of(leads.save(l), status.getName());
    }

    @Transactional
    public LeadResponse update(Long id, LeadUpdateRequest req) {
        Long tenantId = currentUser.tenantId();
        Lead l = loadOwned(id);
        String statusName = l.getLeadStatus().getName();

        if (!req.leadStatusId().equals(l.getLeadStatusId())) {
            LeadStatus next = loadOwnedStatus(req.leadStatusId(), tenantId);
            l.setLeadStatusId(next.getId());
            statusName = next.getName();
        }
        l.setFirstName(req.firstName());
        l.setLastName(req.lastName());
        l.setCompanyName(req.companyName());
        l.setPhone(req.phone());
        l.setEmail(req.email());
        return LeadResponse.of(leads.save(l), statusName);
    }

    @Transactional
    public void delete(Long id) {
        Long tenantId = currentUser.tenantId();
        Lead l = leads.findByIdAndTenantId(id, tenantId)
            .orElseThrow(() -> new ResponseStatusException(NOT_FOUND, "lead not found"));
        if (contacts.existsByTenantIdAndLeadId(tenantId, l.getId())) {
            throw new ResponseStatusException(CONFLICT, "cannot delete lead: converted to contact");
        }
        leads.deleteByIdAndTenantId(id, tenantId);
    }

    @Transactional
    public LeadConvertResponse convert(Long id) {
        Long tenantId = currentUser.tenantId();
        Lead l = loadOwned(id);

        LeadStatus convertedStatus = leadStatuses.findByTenantIdAndName(tenantId, STATUS_CONVERTED)
            .orElseThrow(() -> new ResponseStatusException(NOT_FOUND, "converted status not configured"));

        if (l.getLeadStatusId().equals(convertedStatus.getId())) {
            throw new ResponseStatusException(CONFLICT, "lead already converted");
        }
        if (isBlank(l.getCompanyName())) {
            throw new ResponseStatusException(BAD_REQUEST, "company name required to convert");
        }
        if (isBlank(l.getFirstName())) {
            throw new ResponseStatusException(BAD_REQUEST, "first name required to convert");
        }

        Company company = companies.findByTenantIdAndName(tenantId, l.getCompanyName())
            .orElseGet(() -> companies.save(new Company(tenantId, l.getCompanyName())));

        Contact contact = new Contact(tenantId, company.getId(), l.getFirstName());
        contact.setLeadId(l.getId());
        contact.setLastName(l.getLastName());
        contact.setEmail(l.getEmail());
        contact = contacts.save(contact);

        l.setLeadStatusId(convertedStatus.getId());
        leads.save(l);

        return new LeadConvertResponse(l.getId(), company.getId(), contact.getId());
    }

    private Lead loadOwned(Long id) {
        return leads.findByIdAndTenantId(id, currentUser.tenantId())
            .orElseThrow(() -> new ResponseStatusException(NOT_FOUND, "lead not found"));
    }

    private LeadStatus loadOwnedStatus(Long statusId, Long tenantId) {
        return leadStatuses.findById(statusId)
            .filter(s -> s.getTenantId().equals(tenantId))
            .orElseThrow(() -> new ResponseStatusException(NOT_FOUND, "lead status not found"));
    }

    private LeadStatus loadDefaultStatus(Long tenantId) {
        return leadStatuses.findByTenantIdAndName(tenantId, STATUS_NEW)
            .orElseThrow(() -> new ResponseStatusException(NOT_FOUND, "default 'new' status not configured"));
    }

    private static boolean isBlank(String s) { return s == null || s.isBlank(); }
}
