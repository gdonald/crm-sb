package com.crm.formgrouprow;

import jakarta.validation.constraints.NotNull;

import java.util.List;

public record FormGroupRowReorderRequest(
    @NotNull List<Long> rowIds
) {}
