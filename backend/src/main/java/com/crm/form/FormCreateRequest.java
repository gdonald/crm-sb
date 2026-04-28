package com.crm.form;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record FormCreateRequest(
    @NotBlank @Size(max = 255) String name
) {}
