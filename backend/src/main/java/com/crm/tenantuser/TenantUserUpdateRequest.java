package com.crm.tenantuser;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record TenantUserUpdateRequest(
    @NotBlank @Email @Size(max = 255) String email,
    @Size(max = 255) String password,
    @NotBlank @Size(max = 255) String firstName,
    @NotBlank @Size(max = 255) String lastName
) {}
