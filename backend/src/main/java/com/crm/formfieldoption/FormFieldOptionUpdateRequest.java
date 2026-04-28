package com.crm.formfieldoption;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record FormFieldOptionUpdateRequest(
    @NotBlank @Size(max = 255) String name
) {}
