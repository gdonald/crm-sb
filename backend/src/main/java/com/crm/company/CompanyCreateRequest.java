package com.crm.company;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record CompanyCreateRequest(
    @NotBlank @Size(max = 255) String name
) {}
