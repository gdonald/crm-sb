package com.crm.formrecord;

import com.crm.auth.CurrentUser;
import com.crm.field.Field;
import com.crm.field.FieldRepository;
import com.crm.fieldtype.FieldType;
import com.crm.fieldtype.FieldTypeRepository;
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

import java.net.URI;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.format.DateTimeParseException;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

import static org.springframework.http.HttpStatus.BAD_REQUEST;
import static org.springframework.http.HttpStatus.NOT_FOUND;

@Service
public class FormRecordService {

    private final FormRepository forms;
    private final FormFieldRepository formFields;
    private final FieldRepository fields;
    private final FieldTypeRepository fieldTypes;
    private final FormRecordRepository formRecords;
    private final FormFieldRecordRepository formFieldRecords;
    private final CurrentUser currentUser;

    FormRecordService(
        FormRepository forms,
        FormFieldRepository formFields,
        FieldRepository fields,
        FieldTypeRepository fieldTypes,
        FormRecordRepository formRecords,
        FormFieldRecordRepository formFieldRecords,
        CurrentUser currentUser
    ) {
        this.forms = forms;
        this.formFields = formFields;
        this.fields = fields;
        this.fieldTypes = fieldTypes;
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
        Map<Long, FormField> formFieldsById = formFieldList.stream()
            .collect(Collectors.toMap(FormField::getId, ff -> ff));

        List<Long> fieldIds = formFieldList.stream().map(FormField::getFieldId).toList();
        Map<Long, Field> fieldsById = new HashMap<>();
        fields.findAllById(fieldIds).forEach(f -> fieldsById.put(f.getId(), f));

        Set<Long> typeIds = fieldsById.values().stream().map(Field::getFieldTypeId).collect(Collectors.toSet());
        Map<Long, FieldType> typesById = new HashMap<>();
        fieldTypes.findAllById(typeIds).forEach(t -> typesById.put(t.getId(), t));

        for (FormRecordCreateRequest.ValueRequest v : req.values()) {
            FormField ff = formFieldsById.get(v.formFieldId());
            if (ff == null) {
                throw new ResponseStatusException(BAD_REQUEST, "form_field does not belong to this form");
            }
            FieldType type = typesById.get(fieldsById.get(ff.getFieldId()).getFieldTypeId());
            validateValueForType(type.getName(), v.value());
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

    private static final Pattern EMAIL_PATTERN = Pattern.compile("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$");
    private static final Pattern COLOR_PATTERN = Pattern.compile("^#[0-9a-fA-F]{6}$");

    private static void validateValueForType(String typeName, String value) {
        if (value == null || value.isEmpty()) return;
        try {
            switch (typeName) {
                case "date" -> LocalDate.parse(value);
                case "time" -> LocalTime.parse(value);
                case "datetime" -> LocalDateTime.parse(value);
                case "email" -> {
                    if (!EMAIL_PATTERN.matcher(value).matches()) {
                        throw new ResponseStatusException(BAD_REQUEST, "invalid email value");
                    }
                }
                case "url" -> {
                    URI uri = URI.create(value);
                    String scheme = uri.getScheme();
                    if (!uri.isAbsolute() || uri.getHost() == null
                        || (!"http".equalsIgnoreCase(scheme) && !"https".equalsIgnoreCase(scheme))) {
                        throw new ResponseStatusException(BAD_REQUEST, "invalid url value");
                    }
                }
                case "color" -> {
                    if (!COLOR_PATTERN.matcher(value).matches()) {
                        throw new ResponseStatusException(BAD_REQUEST, "invalid color value");
                    }
                }
                default -> { /* no format constraint */ }
            }
        } catch (DateTimeParseException | IllegalArgumentException e) {
            throw new ResponseStatusException(BAD_REQUEST, "invalid " + typeName + " value");
        }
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
