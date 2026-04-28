package com.crm.form;

import jakarta.validation.constraints.Size;

public record FormUpdateRequest(
    @Size(min = 1, max = 255) String name,
    Boolean active
) {}
