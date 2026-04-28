package com.crm.formrecord;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;

import java.util.List;

public record FormRecordCreateRequest(
    @NotNull @Valid List<ValueRequest> values
) {
    public record ValueRequest(
        @NotNull Long formFieldId,
        String value
    ) {}
}
