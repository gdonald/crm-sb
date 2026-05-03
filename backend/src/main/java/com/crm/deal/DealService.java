package com.crm.deal;

import com.crm.auth.CurrentUser;
import com.crm.company.CompanyRepository;
import com.crm.contact.ContactRepository;
import com.crm.dealstage.DealStage;
import com.crm.dealstage.DealStageRepository;
import com.crm.user.UserRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;

import static org.springframework.http.HttpStatus.BAD_REQUEST;
import static org.springframework.http.HttpStatus.CONFLICT;
import static org.springframework.http.HttpStatus.NOT_FOUND;

@Service
public class DealService {

    private final DealRepository deals;
    private final DealStageRepository dealStages;
    private final DealContactRepository dealContacts;
    private final CompanyRepository companies;
    private final ContactRepository contacts;
    private final UserRepository users;
    private final CurrentUser currentUser;

    DealService(
        DealRepository deals,
        DealStageRepository dealStages,
        DealContactRepository dealContacts,
        CompanyRepository companies,
        ContactRepository contacts,
        UserRepository users,
        CurrentUser currentUser
    ) {
        this.deals = deals;
        this.dealStages = dealStages;
        this.dealContacts = dealContacts;
        this.companies = companies;
        this.contacts = contacts;
        this.users = users;
        this.currentUser = currentUser;
    }

    @Transactional(readOnly = true)
    public Page<DealResponse> list(boolean archived, Pageable pageable) {
        Long tenantId = currentUser.tenantId();
        Page<Deal> page = archived
            ? deals.findAllByTenantIdAndArchivedAtIsNotNull(tenantId, pageable)
            : deals.findAllByTenantIdAndArchivedAtIsNull(tenantId, pageable);
        return page.map(d -> toResponse(d, contactIdsFor(tenantId, d.getId())));
    }

    @Transactional(readOnly = true)
    public List<DealResponse> board() {
        Long tenantId = currentUser.tenantId();
        return deals.findAllByTenantIdAndArchivedAtIsNullOrderByDealStageIdAscPositionAsc(tenantId).stream()
            .map(d -> toResponse(d, contactIdsFor(tenantId, d.getId())))
            .toList();
    }

    @Transactional(readOnly = true)
    public DealResponse get(Long id) {
        Long tenantId = currentUser.tenantId();
        Deal d = loadOwned(id, tenantId);
        return toResponse(d, contactIdsFor(tenantId, d.getId()));
    }

    @Transactional
    public DealResponse create(DealCreateRequest req) {
        Long tenantId = currentUser.tenantId();
        requireCompany(tenantId, req.companyId());
        DealStage stage = requireStage(tenantId, req.dealStageId());
        requireOwner(tenantId, req.ownerId());
        Deal d = new Deal(tenantId, req.companyId(), req.dealStageId(), req.ownerId(), req.name());
        d.setAmount(req.amount());
        d.setExpectedCloseDate(req.expectedCloseDate());
        d.setLeadId(req.leadId());
        d = deals.save(d);
        syncContacts(tenantId, d.getId(), req.contactIds());
        return toResponse(d, contactIdsFor(tenantId, d.getId()), stage.getName());
    }

    @Transactional
    public DealResponse update(Long id, DealUpdateRequest req) {
        Long tenantId = currentUser.tenantId();
        Deal d = loadOwned(id, tenantId);
        requireCompany(tenantId, req.companyId());
        DealStage stage = requireStage(tenantId, req.dealStageId());
        requireOwner(tenantId, req.ownerId());

        d.setName(req.name());
        d.setCompanyId(req.companyId());
        d.setDealStageId(req.dealStageId());
        d.setOwnerId(req.ownerId());
        d.setAmount(req.amount());
        d.setExpectedCloseDate(req.expectedCloseDate());
        d = deals.save(d);
        syncContacts(tenantId, d.getId(), req.contactIds());
        return toResponse(d, contactIdsFor(tenantId, d.getId()), stage.getName());
    }

    @Transactional
    public DealResponse move(Long id, DealMoveRequest req) {
        Long tenantId = currentUser.tenantId();
        Deal d = loadOwned(id, tenantId);
        DealStage stage = requireStage(tenantId, req.dealStageId());
        d.setDealStageId(req.dealStageId());
        d.setPosition(req.position());
        d = deals.save(d);
        return toResponse(d, contactIdsFor(tenantId, d.getId()), stage.getName());
    }

    @Transactional
    public DealResponse archive(Long id) {
        Long tenantId = currentUser.tenantId();
        Deal d = loadOwned(id, tenantId);
        DealStage stage = requireStage(tenantId, d.getDealStageId());
        if (!stage.isClosed()) {
            throw new ResponseStatusException(CONFLICT, "cannot archive a deal that is not in a closed stage");
        }
        if (d.getArchivedAt() == null) {
            d.setArchivedAt(Instant.now());
            d = deals.save(d);
        }
        return toResponse(d, contactIdsFor(tenantId, d.getId()), stage.getName());
    }

    @Transactional
    public DealResponse unarchive(Long id) {
        Long tenantId = currentUser.tenantId();
        Deal d = loadOwned(id, tenantId);
        d.setArchivedAt(null);
        d = deals.save(d);
        return toResponse(d, contactIdsFor(tenantId, d.getId()));
    }

    @Transactional
    public void delete(Long id) {
        Long tenantId = currentUser.tenantId();
        Deal d = deals.findByIdAndTenantId(id, tenantId)
            .orElseThrow(() -> new ResponseStatusException(NOT_FOUND, "deal not found"));
        dealContacts.deleteByTenantIdAndDealId(tenantId, d.getId());
        deals.deleteByIdAndTenantId(id, tenantId);
    }

    @Transactional(readOnly = true)
    public List<DealResponse> listForCompany(Long companyId) {
        Long tenantId = currentUser.tenantId();
        requireCompany(tenantId, companyId);
        return deals.findAllByTenantIdAndCompanyIdAndArchivedAtIsNull(tenantId, companyId).stream()
            .map(d -> toResponse(d, contactIdsFor(tenantId, d.getId())))
            .toList();
    }

    @Transactional(readOnly = true)
    public List<DealResponse> listForContact(Long contactId) {
        Long tenantId = currentUser.tenantId();
        if (contacts.findByIdAndTenantId(contactId, tenantId).isEmpty()) {
            throw new ResponseStatusException(NOT_FOUND, "contact not found");
        }
        List<Long> dealIds = dealContacts.findAllByTenantIdAndContactId(tenantId, contactId).stream()
            .map(DealContact::getDealId).toList();
        if (dealIds.isEmpty()) return List.of();
        return deals.findAllById(dealIds).stream()
            .filter(d -> d.getArchivedAt() == null)
            .map(d -> toResponse(d, contactIdsFor(tenantId, d.getId())))
            .toList();
    }

    private Deal loadOwned(Long id, Long tenantId) {
        return deals.findByIdAndTenantId(id, tenantId)
            .orElseThrow(() -> new ResponseStatusException(NOT_FOUND, "deal not found"));
    }

    private void requireCompany(Long tenantId, Long companyId) {
        if (companies.findByIdAndTenantId(companyId, tenantId).isEmpty()) {
            throw new ResponseStatusException(NOT_FOUND, "company not found");
        }
    }

    private DealStage requireStage(Long tenantId, Long dealStageId) {
        return dealStages.findById(dealStageId)
            .filter(s -> s.getTenantId().equals(tenantId))
            .orElseThrow(() -> new ResponseStatusException(NOT_FOUND, "deal stage not found"));
    }

    private void requireOwner(Long tenantId, Long ownerId) {
        users.findById(ownerId)
            .filter(u -> u.getTenantId().equals(tenantId))
            .orElseThrow(() -> new ResponseStatusException(NOT_FOUND, "owner not found"));
    }

    private void syncContacts(Long tenantId, Long dealId, List<Long> contactIds) {
        dealContacts.deleteByTenantIdAndDealId(tenantId, dealId);
        Set<Long> seen = contactIds == null ? Set.of() : new LinkedHashSet<>(contactIds);
        for (Long cid : seen) {
            if (contacts.findByIdAndTenantId(cid, tenantId).isEmpty()) {
                throw new ResponseStatusException(BAD_REQUEST, "contact not found: " + cid);
            }
            dealContacts.save(new DealContact(tenantId, dealId, cid));
        }
    }

    private List<Long> contactIdsFor(Long tenantId, Long dealId) {
        return dealContacts.findAllByTenantIdAndDealId(tenantId, dealId).stream()
            .map(DealContact::getContactId)
            .toList();
    }

    private DealResponse toResponse(Deal d, List<Long> contactIds) {
        return DealResponse.of(d, d.getDealStage().getName(), contactIds);
    }

    private DealResponse toResponse(Deal d, List<Long> contactIds, String stageName) {
        return DealResponse.of(d, stageName, contactIds);
    }
}
