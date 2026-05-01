package com.crm.followup;

import com.crm.contact.Contact;

import java.time.Instant;

public record FollowupResponse(
    Long id,
    Long userId,
    Long contactId,
    String contactName,
    Long followupTypeId,
    boolean completed,
    String notes,
    Instant whenAt,
    Instant createdAt,
    Instant updatedAt
) {
    public static FollowupResponse from(Followup f) {
        return of(f, f.getContact());
    }

    public static FollowupResponse of(Followup f, Contact c) {
        return new FollowupResponse(
            f.getId(),
            f.getUserId(),
            f.getContactId(),
            join(c.getFirstName(), c.getLastName()),
            f.getFollowupTypeId(),
            f.isCompleted(),
            f.getNotes(),
            f.getWhenAt(),
            f.getCreatedAt(),
            f.getUpdatedAt()
        );
    }

    private static String join(String first, String last) {
        if (last == null || last.isBlank()) return first;
        return first + " " + last;
    }
}
