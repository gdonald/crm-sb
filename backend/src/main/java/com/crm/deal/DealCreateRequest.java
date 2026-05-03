package com.crm.deal;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

public record DealCreateRequest(
    @NotBlank @Size(max = 255) String name,
    @NotNull Long companyId,
    @NotNull Long dealStageId,
    @NotNull Long ownerId,
    @DecimalMin(value = "0.00", inclusive = true) BigDecimal amount,
    LocalDate expectedCloseDate,
    Long leadId,
    List<Long> contactIds
) {}
