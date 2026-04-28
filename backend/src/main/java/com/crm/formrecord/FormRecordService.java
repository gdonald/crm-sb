package com.crm.formrecord;

import com.crm.auth.CurrentUser;
import com.crm.field.Field;
import com.crm.field.FieldRepository;
import com.crm.fieldtype.FieldType;
import com.crm.fieldtype.FieldTypeRepository;
import com.crm.form.FormRepository;
import com.crm.formfield.FormField;
import com.crm.formfield.FormFieldRepository;
import com.crm.formfieldoption.FormFieldOption;
import com.crm.formfieldoption.FormFieldOptionRepository;
import com.crm.formfieldrecord.FormFieldRecord;
import com.crm.formfieldrecord.FormFieldRecordRepository;
import com.crm.formfieldlargerecord.FormFieldLargeRecord;
import com.crm.formfieldlargerecord.FormFieldLargeRecordRepository;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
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
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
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
    private final FormFieldLargeRecordRepository formFieldLargeRecords;
    private final FormFieldOptionRepository formFieldOptions;
    private final ObjectMapper objectMapper;
    private final CurrentUser currentUser;

    FormRecordService(
        FormRepository forms,
        FormFieldRepository formFields,
        FieldRepository fields,
        FieldTypeRepository fieldTypes,
        FormRecordRepository formRecords,
        FormFieldRecordRepository formFieldRecords,
        FormFieldLargeRecordRepository formFieldLargeRecords,
        FormFieldOptionRepository formFieldOptions,
        ObjectMapper objectMapper,
        CurrentUser currentUser
    ) {
        this.forms = forms;
        this.formFields = formFields;
        this.fields = fields;
        this.fieldTypes = fieldTypes;
        this.formRecords = formRecords;
        this.formFieldRecords = formFieldRecords;
        this.formFieldLargeRecords = formFieldLargeRecords;
        this.formFieldOptions = formFieldOptions;
        this.objectMapper = objectMapper;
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

        List<Long> formFieldIds = formFieldList.stream().map(FormField::getId).toList();
        Map<Long, Set<Long>> optionIdsByFormFieldId = new HashMap<>();
        if (!formFieldIds.isEmpty()) {
            for (FormFieldOption o : formFieldOptions
                .findAllByFormFieldIdInOrderByFormFieldIdAscPositionAsc(formFieldIds)) {
                optionIdsByFormFieldId
                    .computeIfAbsent(o.getFormFieldId(), k -> new HashSet<>())
                    .add(o.getId());
            }
        }

        for (FormRecordCreateRequest.ValueRequest v : req.values()) {
            FormField ff = formFieldsById.get(v.formFieldId());
            if (ff == null) {
                throw new ResponseStatusException(BAD_REQUEST, "form_field does not belong to this form");
            }
            FieldType type = typesById.get(fieldsById.get(ff.getFieldId()).getFieldTypeId());
            validateValueForType(type.getName(), v.value(),
                optionIdsByFormFieldId.getOrDefault(ff.getId(), Set.of()));
        }

        FormRecord record = formRecords.save(new FormRecord(tenantId, formId, userId));

        List<FormFieldRecord> savedValues = new ArrayList<>();
        List<FormFieldLargeRecord> savedLargeValues = new ArrayList<>();
        for (FormRecordCreateRequest.ValueRequest v : req.values()) {
            FormField ff = formFieldsById.get(v.formFieldId());
            String typeName = typesById.get(fieldsById.get(ff.getFieldId()).getFieldTypeId()).getName();
            if (isLargeType(typeName)) {
                FormFieldLargeRecord lr = new FormFieldLargeRecord(
                    tenantId, record.getId(), v.formFieldId(), userId);
                lr.setValue(v.value());
                savedLargeValues.add(formFieldLargeRecords.save(lr));
            } else {
                FormFieldRecord ffr = new FormFieldRecord(
                    tenantId, record.getId(), v.formFieldId(), userId);
                ffr.setValue(v.value());
                savedValues.add(formFieldRecords.save(ffr));
            }
        }

        return toResponse(record, savedValues, savedLargeValues, formFieldList);
    }

    private static boolean isLargeType(String typeName) {
        return "textarea".equals(typeName) || "checkboxes".equals(typeName);
    }

    @Transactional(readOnly = true)
    public Page<FormRecordResponse> list(Long formId, Pageable pageable) {
        Long tenantId = currentUser.tenantId();
        if (forms.findByIdAndTenantId(formId, tenantId).isEmpty()) {
            throw new ResponseStatusException(NOT_FOUND, "form not found");
        }
        return formRecords.findAllByFormIdAndTenantIdOrderByCreatedAtDesc(formId, tenantId, pageable)
            .map(r -> toResponse(r, List.of(), List.of(), List.of()));
    }

    @Transactional(readOnly = true)
    public FormRecordResponse get(Long formId, Long recordId) {
        Long tenantId = currentUser.tenantId();
        FormRecord record = formRecords.findByIdAndFormIdAndTenantId(recordId, formId, tenantId)
            .orElseThrow(() -> new ResponseStatusException(NOT_FOUND, "form record not found"));
        List<FormField> formFieldList = formFields.findAllByFormIdOrderByPositionAsc(formId);
        List<FormFieldRecord> values = formFieldRecords.findAllByFormRecordId(record.getId());
        List<FormFieldLargeRecord> largeValues =
            formFieldLargeRecords.findAllByFormRecordId(record.getId());
        return toResponse(record, values, largeValues, formFieldList);
    }

    private static final Pattern EMAIL_PATTERN = Pattern.compile("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$");
    private static final Pattern COLOR_PATTERN = Pattern.compile("^#[0-9a-fA-F]{6}$");

    private void validateValueForType(String typeName, String value, Set<Long> validOptionIds) {
        if (value == null || value.isEmpty()) return;
        try {
            switch (typeName) {
                case "date" -> LocalDate.parse(value);
                case "time" -> LocalTime.parse(value);
                case "datetime" -> LocalDateTime.parse(value);
                case "number" -> Double.parseDouble(value);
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
                case "select", "radio" -> {
                    long id = Long.parseLong(value);
                    if (!validOptionIds.contains(id)) {
                        throw new ResponseStatusException(BAD_REQUEST, "invalid " + typeName + " value");
                    }
                }
                case "checkboxes" -> validateCheckboxesValue(value, validOptionIds);
                default -> { /* no format constraint */ }
            }
        } catch (DateTimeParseException | IllegalArgumentException e) {
            throw new ResponseStatusException(BAD_REQUEST, "invalid " + typeName + " value");
        }
    }

    private void validateCheckboxesValue(String value, Set<Long> validOptionIds) {
        JsonNode node;
        try {
            node = objectMapper.readTree(value);
        } catch (JacksonException e) {
            throw new ResponseStatusException(BAD_REQUEST, "invalid checkboxes value");
        }
        if (!node.isObject()) {
            throw new ResponseStatusException(BAD_REQUEST, "invalid checkboxes value");
        }
        for (Map.Entry<String, JsonNode> e : node.properties()) {
            long optionId;
            try {
                optionId = Long.parseLong(e.getKey());
            } catch (NumberFormatException ex) {
                throw new ResponseStatusException(BAD_REQUEST, "invalid checkboxes value");
            }
            if (!validOptionIds.contains(optionId)) {
                throw new ResponseStatusException(BAD_REQUEST, "invalid checkboxes value");
            }
            JsonNode val = e.getValue();
            if (!val.isInt() || (val.intValue() != 0 && val.intValue() != 1)) {
                throw new ResponseStatusException(BAD_REQUEST, "invalid checkboxes value");
            }
        }
    }

    private FormRecordResponse toResponse(
        FormRecord record,
        List<FormFieldRecord> values,
        List<FormFieldLargeRecord> largeValues,
        List<FormField> formFieldList
    ) {
        Map<Long, FormField> formFieldsById = new HashMap<>();
        formFieldList.forEach(ff -> formFieldsById.put(ff.getId(), ff));

        List<Long> fieldIds = formFieldList.stream().map(FormField::getFieldId).toList();
        Map<Long, Field> fieldsById = new HashMap<>();
        if (!fieldIds.isEmpty()) {
            fields.findAllById(fieldIds).forEach(f -> fieldsById.put(f.getId(), f));
        }

        List<FormRecordResponse.ValueResponse> valueResponses = new ArrayList<>();
        for (FormFieldRecord v : values) {
            FormField ff = formFieldsById.get(v.getFormFieldId());
            Field f = fieldsById.get(ff.getFieldId());
            valueResponses.add(new FormRecordResponse.ValueResponse(
                v.getId(), v.getFormFieldId(),
                f.getName(), f.getLabel(),
                ff.getPosition(),
                v.getValue()
            ));
        }
        for (FormFieldLargeRecord v : largeValues) {
            FormField ff = formFieldsById.get(v.getFormFieldId());
            Field f = fieldsById.get(ff.getFieldId());
            valueResponses.add(new FormRecordResponse.ValueResponse(
                v.getId(), v.getFormFieldId(),
                f.getName(), f.getLabel(),
                ff.getPosition(),
                v.getValue()
            ));
        }
        valueResponses.sort((a, b) -> Integer.compare(a.position(), b.position()));

        return new FormRecordResponse(
            record.getId(), record.getFormId(), record.getUserId(),
            valueResponses, record.getCreatedAt(), record.getUpdatedAt()
        );
    }
}
