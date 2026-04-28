package com.crm.formfield;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record FormFieldCreateRequest(
    @NotNull Long fieldTypeId,
    @NotBlank @Size(max = 255) String name,
    @NotBlank @Size(max = 255) String label,
    @Size(max = 255) String placeholder,
    @Size(max = 255) String help
) {}
