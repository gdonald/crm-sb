package com.crm.formfieldlargerecord;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class FormFieldLargeRecordTests {

    @Test
    void exposesFieldsViaGetters() {
        FormFieldLargeRecord r = new FormFieldLargeRecord(11L, 22L, 33L, 44L);
        r.setValue("hello");

        assertThat(r.getId()).isNull();
        assertThat(r.getTenantId()).isEqualTo(11L);
        assertThat(r.getFormRecordId()).isEqualTo(22L);
        assertThat(r.getFormFieldId()).isEqualTo(33L);
        assertThat(r.getUserId()).isEqualTo(44L);
        assertThat(r.getValue()).isEqualTo("hello");
        assertThat(r.getCreatedAt()).isNull();
        assertThat(r.getUpdatedAt()).isNull();
    }
}
