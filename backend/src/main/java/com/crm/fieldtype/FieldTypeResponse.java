package com.crm.fieldtype;

public record FieldTypeResponse(Long id, String name) {
    public static FieldTypeResponse from(FieldType t) {
        return new FieldTypeResponse(t.getId(), t.getName());
    }
}
