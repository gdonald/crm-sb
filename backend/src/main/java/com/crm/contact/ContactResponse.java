package com.crm.contact;

import java.time.Instant;

public record ContactResponse(
    Long id,
    Long companyId,
    String firstName,
    String lastName,
    String email,
    String phone,
    String title,
    String notes,
    Instant createdAt,
    Instant updatedAt
) {
    public static ContactResponse from(Contact c) {
        return new ContactResponse(
            c.getId(),
            c.getCompanyId(),
            c.getFirstName(),
            c.getLastName(),
            c.getEmail(),
            c.getPhone(),
            c.getTitle(),
            c.getNotes(),
            c.getCreatedAt(),
            c.getUpdatedAt()
        );
    }
}
