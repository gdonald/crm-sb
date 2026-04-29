package com.crm.formgroup;

import jakarta.validation.constraints.NotNull;

import java.util.List;

public record FormGroupReorderRequest(
    @NotNull List<Long> groupIds
) {}
