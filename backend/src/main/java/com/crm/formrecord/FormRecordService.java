package com.crm.formrecord;

import com.crm.auth.CurrentUser;
import com.crm.field.Field;
import com.crm.field.FieldRepository;
import com.crm.form.FormRepository;
import com.crm.formfield.FormField;
import com.crm.formfield.FormFieldRepository;
import com.crm.formfieldrecord.FormFieldRecord;
import com.crm.formfieldrecord.FormFieldRecordRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

import static org.springframework.http.HttpStatus.BAD_REQUEST;
import static org.springframework.http.HttpStatus.NOT_FOUND;

@Service
public class FormRecordService {

    private final FormRepository forms;
    private final FormFieldRepository formFields;
    private final FieldRepository fields;
    private final FormRecordRepository formRecords;
    private final FormFieldRecordRepository formFieldRecords;
    private final CurrentUser currentUser;

    FormRecordService(
        FormRepository forms,
        FormFieldRepository formFields,
        FieldRepository fields,
        FormRecordRepository formRecords,
        FormFieldRecordRepository formFieldRecords,
        CurrentUser currentUser
    ) {
        this.forms = forms;
        this.formFields = formFields;
        this.fields = fields;
        this.formRecords = formRecords;
        this.formFieldRecords = formFieldRecords;
        this.currentUser = currentUser;
    }

    @Transactional
    public FormRecordResponse create(Long formId, FormRecordCreateRequest req) {
        Long tenantId = currentUser.tenantId();
        Long userId = currentUser.userId();

        if (forms.findByIdAndTenantId(formId, tenantId).isEmpty()) {
            throw new ResponseStatusException(NOT_FOUND, "form not found");
        }

        List<FormField> formFieldList = formFields.findAllByFormIdOrderByPositionAsc(formId);
        Set<Long> validFormFieldIds = formFieldList.stream().map(FormField::getId).collect(Collectors.toSet());

        for (FormRecordCreateRequest.ValueRequest v : req.values()) {
            if (!validFormFieldIds.contains(v.formFieldId())) {
                throw new ResponseStatusException(BAD_REQUEST, "form_field does not belong to this form");
            }
        }

        FormRecord record = formRecords.save(new FormRecord(tenantId, formId, userId));

        List<FormFieldRecord> savedValues = req.values().stream().map(v -> {
            FormFieldRecord ffr = new FormFieldRecord(tenantId, record.getId(), v.formFieldId(), userId);
            ffr.setValue(v.value());
            return formFieldRecords.save(ffr);
        }).toList();

        return toResponse(record, savedValues, formFieldList);
    }

    @Transactional(readOnly = true)
    public Page<FormRecordResponse> list(Long formId, Pageable pageable) {
        Long tenantId = currentUser.tenantId();
        if (forms.findByIdAndTenantId(formId, tenantId).isEmpty()) {
            throw new ResponseStatusException(NOT_FOUND, "form not found");
        }
        return formRecords.findAllByFormIdAndTenantIdOrderByCreatedAtDesc(formId, tenantId, pageable)
            .map(r -> toResponse(r, List.of(), List.of()));
    }

    @Transactional(readOnly = true)
    public FormRecordResponse get(Long formId, Long recordId) {
        Long tenantId = currentUser.tenantId();
        FormRecord record = formRecords.findByIdAndFormIdAndTenantId(recordId, formId, tenantId)
            .orElseThrow(() -> new ResponseStatusException(NOT_FOUND, "form record not found"));
        List<FormField> formFieldList = formFields.findAllByFormIdOrderByPositionAsc(formId);
        List<FormFieldRecord> values = formFieldRecords.findAllByFormRecordId(record.getId());
        return toResponse(record, values, formFieldList);
    }

    private FormRecordResponse toResponse(
        FormRecord record, List<FormFieldRecord> values, List<FormField> formFieldList
    ) {
        Map<Long, FormField> formFieldsById = new HashMap<>();
        formFieldList.forEach(ff -> formFieldsById.put(ff.getId(), ff));

        List<Long> fieldIds = formFieldList.stream().map(FormField::getFieldId).toList();
        Map<Long, Field> fieldsById = new HashMap<>();
        if (!fieldIds.isEmpty()) {
            fields.findAllById(fieldIds).forEach(f -> fieldsById.put(f.getId(), f));
        }

        List<FormRecordResponse.ValueResponse> valueResponses = values.stream()
            .map(v -> {
                FormField ff = formFieldsById.get(v.getFormFieldId());
                Field f = fieldsById.get(ff.getFieldId());
                return new FormRecordResponse.ValueResponse(
                    v.getId(), v.getFormFieldId(),
                    f.getName(), f.getLabel(),
                    ff.getPosition(),
                    v.getValue()
                );
            })
            .sorted((a, b) -> Integer.compare(a.position(), b.position()))
            .toList();

        return new FormRecordResponse(
            record.getId(), record.getFormId(), record.getUserId(),
            valueResponses, record.getCreatedAt(), record.getUpdatedAt()
        );
    }
}
