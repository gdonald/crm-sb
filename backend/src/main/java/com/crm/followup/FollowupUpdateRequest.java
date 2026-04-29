package com.crm.followup;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.Instant;

public record FollowupUpdateRequest(
    @NotNull Long contactId,
    @NotNull Long followupTypeId,
    @NotNull Instant whenAt,
    @NotNull Boolean completed,
    @Size(max = 10_000) String notes
) {}
