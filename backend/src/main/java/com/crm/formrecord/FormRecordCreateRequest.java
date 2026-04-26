package com.crm.formrecord;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.util.List;

public record FormRecordCreateRequest(
    @NotNull @Valid List<ValueRequest> values
) {
    public record ValueRequest(
        @NotNull Long formFieldId,
        @Size(max = 255) String value
    ) {}
}
