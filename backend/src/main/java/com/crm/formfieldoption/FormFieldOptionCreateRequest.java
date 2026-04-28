package com.crm.formfieldoption;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record FormFieldOptionCreateRequest(
    @NotBlank @Size(max = 255) String name
) {}
