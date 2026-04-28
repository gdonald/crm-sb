package com.crm.formfieldoption;

import jakarta.validation.constraints.NotNull;

import java.util.List;

public record FormFieldOptionReorderRequest(
    @NotNull List<Long> optionIds
) {}
