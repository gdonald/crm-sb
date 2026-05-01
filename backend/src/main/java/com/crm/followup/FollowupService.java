package com.crm.followup;

import com.crm.auth.CurrentUser;
import com.crm.contact.Contact;
import com.crm.contact.ContactRepository;
import com.crm.followuptype.FollowupTypeRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import static org.springframework.http.HttpStatus.NOT_FOUND;

@Service
public class FollowupService {

    private final FollowupRepository followups;
    private final ContactRepository contacts;
    private final FollowupTypeRepository followupTypes;
    private final CurrentUser currentUser;

    FollowupService(
        FollowupRepository followups,
        ContactRepository contacts,
        FollowupTypeRepository followupTypes,
        CurrentUser currentUser
    ) {
        this.followups = followups;
        this.contacts = contacts;
        this.followupTypes = followupTypes;
        this.currentUser = currentUser;
    }

    @Transactional(readOnly = true)
    public Page<FollowupResponse> list(Long contactIdFilter, Pageable pageable) {
        Long tenantId = currentUser.tenantId();
        Long userId = currentUser.userId();
        Page<Followup> page = contactIdFilter != null
            ? followups.findAllByTenantIdAndUserIdAndContactId(tenantId, userId, contactIdFilter, pageable)
            : followups.findAllByTenantIdAndUserId(tenantId, userId, pageable);
        return page.map(FollowupResponse::from);
    }

    @Transactional(readOnly = true)
    public FollowupResponse get(Long id) {
        return FollowupResponse.from(loadOwned(id));
    }

    @Transactional
    public FollowupResponse create(FollowupCreateRequest req) {
        Long tenantId = currentUser.tenantId();
        Long userId = currentUser.userId();
        Contact contact = loadOwnedContact(req.contactId(), tenantId);
        requireFollowupType(req.followupTypeId());

        Followup f = new Followup(tenantId, userId, req.contactId(), req.followupTypeId(), req.whenAt());
        f.setCompleted(Boolean.TRUE.equals(req.completed()));
        f.setNotes(req.notes());
        return FollowupResponse.of(followups.save(f), contact);
    }

    @Transactional
    public FollowupResponse update(Long id, FollowupUpdateRequest req) {
        Long tenantId = currentUser.tenantId();
        Followup f = loadOwned(id);
        Contact contact = f.getContact();

        if (!req.contactId().equals(f.getContactId())) {
            contact = loadOwnedContact(req.contactId(), tenantId);
            f.setContactId(req.contactId());
        }
        if (!req.followupTypeId().equals(f.getFollowupTypeId())) {
            requireFollowupType(req.followupTypeId());
            f.setFollowupTypeId(req.followupTypeId());
        }
        f.setWhenAt(req.whenAt());
        f.setCompleted(Boolean.TRUE.equals(req.completed()));
        f.setNotes(req.notes());
        return FollowupResponse.of(followups.save(f), contact);
    }

    @Transactional
    public void delete(Long id) {
        long deleted = followups.deleteByIdAndTenantIdAndUserId(
            id, currentUser.tenantId(), currentUser.userId());
        if (deleted == 0) {
            throw new ResponseStatusException(NOT_FOUND, "followup not found");
        }
    }

    private Followup loadOwned(Long id) {
        return followups.findByIdAndTenantIdAndUserId(id, currentUser.tenantId(), currentUser.userId())
            .orElseThrow(() -> new ResponseStatusException(NOT_FOUND, "followup not found"));
    }

    private Contact loadOwnedContact(Long contactId, Long tenantId) {
        return contacts.findByIdAndTenantId(contactId, tenantId)
            .orElseThrow(() -> new ResponseStatusException(NOT_FOUND, "contact not found"));
    }

    private void requireFollowupType(Long followupTypeId) {
        if (!followupTypes.existsById(followupTypeId)) {
            throw new ResponseStatusException(NOT_FOUND, "followup type not found");
        }
    }
}
