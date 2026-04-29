package com.crm.formgroup;

import jakarta.validation.constraints.Size;

public record FormGroupUpdateRequest(
    @Size(max = 255) String title
) {}
