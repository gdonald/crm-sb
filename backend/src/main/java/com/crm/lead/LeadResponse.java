package com.crm.lead;

import java.time.Instant;

public record LeadResponse(
    Long id,
    Long leadStatusId,
    String leadStatusName,
    String firstName,
    String lastName,
    String companyName,
    String phone,
    String email,
    boolean converted,
    Instant createdAt,
    Instant updatedAt
) {
    public static LeadResponse from(Lead l) {
        return of(l, l.getLeadStatus().getName());
    }

    public static LeadResponse of(Lead l, String statusName) {
        return new LeadResponse(
            l.getId(),
            l.getLeadStatusId(),
            statusName,
            l.getFirstName(),
            l.getLastName(),
            l.getCompanyName(),
            l.getPhone(),
            l.getEmail(),
            LeadService.STATUS_CONVERTED.equals(statusName),
            l.getCreatedAt(),
            l.getUpdatedAt()
        );
    }
}
