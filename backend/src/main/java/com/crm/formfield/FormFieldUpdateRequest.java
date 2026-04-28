package com.crm.formfield;

import jakarta.validation.constraints.Size;

public record FormFieldUpdateRequest(
    Long fieldTypeId,
    @Size(min = 1, max = 255) String name,
    @Size(min = 1, max = 255) String label,
    @Size(max = 255) String placeholder,
    @Size(max = 255) String help
) {}
