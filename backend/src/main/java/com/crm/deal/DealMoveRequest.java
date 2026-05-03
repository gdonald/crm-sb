package com.crm.deal;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PositiveOrZero;

public record DealMoveRequest(
    @NotNull Long dealStageId,
    @NotNull @PositiveOrZero Integer position
) {}
