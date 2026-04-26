package com.crm.form;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.util.List;

public record FormCreateRequest(
    @NotBlank @Size(max = 255) String name,
    @NotNull @Valid List<FieldRequest> fields
) {
    public record FieldRequest(
        @NotNull Long fieldTypeId,
        @NotBlank @Size(max = 255) String name,
        @NotBlank @Size(max = 255) String label,
        @Size(max = 255) String placeholder,
        @Size(max = 255) String help
    ) {}
}
