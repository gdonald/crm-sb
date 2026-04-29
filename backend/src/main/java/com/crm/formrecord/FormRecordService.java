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
import com.crm.formfieldrecordlarge.FormFieldRecordLarge;
import com.crm.formfieldrecordlarge.FormFieldRecordLargeRepository;
import com.crm.formgroup.FormGroup;
import com.crm.formgroup.FormGroupRepository;
import com.crm.formgrouprow.FormGroupRow;
import com.crm.formgrouprow.FormGroupRowRepository;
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
    private final FormGroupRepository formGroups;
    private final FormGroupRowRepository formGroupRows;
    private final FormFieldRepository formFields;
    private final FieldRepository fields;
    private final FieldTypeRepository fieldTypes;
    private final FormRecordRepository formRecords;
    private final FormFieldRecordRepository formFieldRecords;
    private final FormFieldRecordLargeRepository formFieldRecordsLarge;
    private final FormFieldOptionRepository formFieldOptions;
    private final ObjectMapper objectMapper;
    private final CurrentUser currentUser;

    FormRecordService(
        FormRepository forms,
        FormGroupRepository formGroups,
        FormGroupRowRepository formGroupRows,
        FormFieldRepository formFields,
        FieldRepository fields,
        FieldTypeRepository fieldTypes,
        FormRecordRepository formRecords,
        FormFieldRecordRepository formFieldRecords,
        FormFieldRecordLargeRepository formFieldRecordsLarge,
        FormFieldOptionRepository formFieldOptions,
        ObjectMapper objectMapper,
        CurrentUser currentUser
    ) {
        this.forms = forms;
        this.formGroups = formGroups;
        this.formGroupRows = formGroupRows;
        this.formFields = formFields;
        this.fields = fields;
        this.fieldTypes = fieldTypes;
        this.formRecords = formRecords;
        this.formFieldRecords = formFieldRecords;
        this.formFieldRecordsLarge = formFieldRecordsLarge;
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

        List<FormField> formFieldList = loadFormFields(formId);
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
        List<FormFieldRecordLarge> savedLargeValues = new ArrayList<>();
        for (FormRecordCreateRequest.ValueRequest v : req.values()) {
            FormField ff = formFieldsById.get(v.formFieldId());
            String typeName = typesById.get(fieldsById.get(ff.getFieldId()).getFieldTypeId()).getName();
            if (isLargeType(typeName)) {
                FormFieldRecordLarge lr = new FormFieldRecordLarge(
                    tenantId, record.getId(), v.formFieldId(), userId);
                lr.setValue(v.value());
                savedLargeValues.add(formFieldRecordsLarge.save(lr));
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
        List<FormField> formFieldList = loadFormFields(formId);
        List<FormFieldRecord> values = formFieldRecords.findAllByFormRecordId(record.getId());
        List<FormFieldRecordLarge> largeValues =
            formFieldRecordsLarge.findAllByFormRecordId(record.getId());
        return toResponse(record, values, largeValues, formFieldList);
    }

    private List<FormField> loadFormFields(Long formId) {
        List<FormGroup> groups = formGroups.findAllByFormIdOrderByPositionAsc(formId);
        if (groups.isEmpty()) return List.of();
        List<Long> groupIds = groups.stream().map(FormGroup::getId).toList();
        List<FormGroupRow> rows =
            formGroupRows.findAllByFormGroupIdInOrderByFormGroupIdAscPositionAsc(groupIds);
        if (rows.isEmpty()) return List.of();

        Map<Long, Integer> groupOrder = new HashMap<>();
        for (int i = 0; i < groups.size(); i++) groupOrder.put(groups.get(i).getId(), i);

        List<FormGroupRow> sortedRows = new ArrayList<>(rows);
        sortedRows.sort((a, b) -> {
            int ag = groupOrder.getOrDefault(a.getFormGroupId(), Integer.MAX_VALUE);
            int bg = groupOrder.getOrDefault(b.getFormGroupId(), Integer.MAX_VALUE);
            if (ag != bg) return Integer.compare(ag, bg);
            return Integer.compare(a.getPosition(), b.getPosition());
        });

        List<Long> rowIds = sortedRows.stream().map(FormGroupRow::getId).toList();
        Map<Long, Integer> rowOrder = new HashMap<>();
        for (int i = 0; i < sortedRows.size(); i++) rowOrder.put(sortedRows.get(i).getId(), i);

        List<FormField> attachments =
            formFields.findAllByFormGroupRowIdInOrderByFormGroupRowIdAscPositionAsc(rowIds);
        attachments.sort((a, b) -> {
            int ar = rowOrder.getOrDefault(a.getFormGroupRowId(), Integer.MAX_VALUE);
            int br = rowOrder.getOrDefault(b.getFormGroupRowId(), Integer.MAX_VALUE);
            if (ar != br) return Integer.compare(ar, br);
            return Integer.compare(a.getPosition(), b.getPosition());
        });
        return attachments;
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
        List<FormFieldRecordLarge> largeValues,
        List<FormField> formFieldList
    ) {
        Map<Long, FormField> formFieldsById = new HashMap<>();
        Map<Long, Integer> globalIndexByFormFieldId = new HashMap<>();
        for (int i = 0; i < formFieldList.size(); i++) {
            FormField ff = formFieldList.get(i);
            formFieldsById.put(ff.getId(), ff);
            globalIndexByFormFieldId.put(ff.getId(), i);
        }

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
                globalIndexByFormFieldId.getOrDefault(ff.getId(), 0),
                v.getValue()
            ));
        }
        for (FormFieldRecordLarge v : largeValues) {
            FormField ff = formFieldsById.get(v.getFormFieldId());
            Field f = fieldsById.get(ff.getFieldId());
            valueResponses.add(new FormRecordResponse.ValueResponse(
                v.getId(), v.getFormFieldId(),
                f.getName(), f.getLabel(),
                globalIndexByFormFieldId.getOrDefault(ff.getId(), 0),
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
