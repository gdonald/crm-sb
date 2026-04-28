package com.crm.formfield;

import jakarta.validation.constraints.NotNull;

import java.util.List;

public record FormFieldReorderRequest(
    @NotNull List<Long> fieldIds
) {}
