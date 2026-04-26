package com.crm.form;

import java.time.Instant;
import java.util.List;

public record FormResponse(
    Long id,
    String uuid,
    String name,
    boolean active,
    long recordCount,
    List<FieldResponse> fields,
    Instant createdAt,
    Instant updatedAt
) {
    public record FieldResponse(
        Long id,
        String uuid,
        Long fieldTypeId,
        String fieldTypeName,
        String name,
        String label,
        String placeholder,
        String help,
        int position
    ) {}
}
