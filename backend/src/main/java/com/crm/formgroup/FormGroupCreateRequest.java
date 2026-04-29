package com.crm.formgroup;

import jakarta.validation.constraints.Size;

public record FormGroupCreateRequest(
    @Size(max = 255) String title
) {}
