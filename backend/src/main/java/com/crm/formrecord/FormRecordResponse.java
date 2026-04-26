package com.crm.formrecord;

import java.time.Instant;
import java.util.List;

public record FormRecordResponse(
    Long id,
    Long formId,
    Long userId,
    List<ValueResponse> values,
    Instant createdAt,
    Instant updatedAt
) {
    public record ValueResponse(
        Long id,
        Long formFieldId,
        String fieldName,
        String fieldLabel,
        int position,
        String value
    ) {}
}
