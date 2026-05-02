package com.crm.lead;

import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record LeadUpdateRequest(
    @Size(max = 255) String firstName,
    @NotBlank @Size(max = 255) String lastName,
    @Size(max = 255) String companyName,
    @Size(max = 50) String phone,
    @Email @Size(max = 255) String email,
    @NotNull Long leadStatusId
) {
    @AssertTrue(message = "email or phone required")
    public boolean isContactable() {
        return notBlank(email) || notBlank(phone);
    }
    private static boolean notBlank(String s) { return s != null && !s.isBlank(); }
}
