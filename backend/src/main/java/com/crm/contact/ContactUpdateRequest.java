package com.crm.contact;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record ContactUpdateRequest(
    @NotNull Long companyId,
    @NotBlank @Size(max = 255) String firstName,
    @Size(max = 255) String lastName,
    @Email @Size(max = 255) String email,
    @Size(max = 64) String phone,
    @Size(max = 255) String title,
    String notes
) {}
