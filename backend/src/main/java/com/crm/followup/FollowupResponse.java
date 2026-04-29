package com.crm.followup;

import java.time.Instant;

public record FollowupResponse(
    Long id,
    Long userId,
    Long contactId,
    Long followupTypeId,
    boolean completed,
    String notes,
    Instant whenAt,
    Instant createdAt,
    Instant updatedAt
) {
    public static FollowupResponse from(Followup f) {
        return new FollowupResponse(
            f.getId(),
            f.getUserId(),
            f.getContactId(),
            f.getFollowupTypeId(),
            f.isCompleted(),
            f.getNotes(),
            f.getWhenAt(),
            f.getCreatedAt(),
            f.getUpdatedAt()
        );
    }
}
