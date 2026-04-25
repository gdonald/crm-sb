package com.crm.company;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record CompanyUpdateRequest(
    @NotBlank @Size(max = 255) String name,
    @Size(max = 255) String domain,
    @Size(max = 255) String industry,
    @Size(max = 64) String size,
    String notes
) {}
