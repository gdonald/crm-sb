package com.crm.form;

import java.time.Instant;
import java.util.List;

public record FormResponse(
    Long id,
    String name,
    boolean active,
    long recordCount,
    List<GroupResponse> groups,
    Instant createdAt,
    Instant updatedAt
) {
    public record GroupResponse(
        Long id,
        String title,
        int position,
        List<RowResponse> rows
    ) {}

    public record RowResponse(
        Long id,
        int position,
        List<FieldResponse> fields
    ) {}

    public record FieldResponse(
        Long id,
        Long fieldTypeId,
        String fieldTypeName,
        String name,
        String label,
        String placeholder,
        String help,
        int position,
        List<OptionResponse> options
    ) {}

    public record OptionResponse(
        Long id,
        String name,
        int position
    ) {}
}
