package com.crm.form;

import com.crm.auth.CurrentUser;
import com.crm.field.Field;
import com.crm.field.FieldRepository;
import com.crm.fieldtype.FieldType;
import com.crm.fieldtype.FieldTypeRepository;
import com.crm.formfield.FormField;
import com.crm.formfield.FormFieldRepository;
import com.crm.formrecord.FormRecordRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.springframework.http.HttpStatus.BAD_REQUEST;
import static org.springframework.http.HttpStatus.CONFLICT;
import static org.springframework.http.HttpStatus.NOT_FOUND;

@Service
public class FormService {

    private final FormRepository forms;
    private final FieldRepository fields;
    private final FieldTypeRepository fieldTypes;
    private final FormFieldRepository formFields;
    private final FormRecordRepository formRecords;
    private final CurrentUser currentUser;

    FormService(
        FormRepository forms,
        FieldRepository fields,
        FieldTypeRepository fieldTypes,
        FormFieldRepository formFields,
        FormRecordRepository formRecords,
        CurrentUser currentUser
    ) {
        this.forms = forms;
        this.fields = fields;
        this.fieldTypes = fieldTypes;
        this.formFields = formFields;
        this.formRecords = formRecords;
        this.currentUser = currentUser;
    }

    @Transactional(readOnly = true)
    public Page<FormResponse> list(Pageable pageable) {
        Page<Form> page = forms.findAllByTenantId(currentUser.tenantId(), pageable);
        Map<Long, Long> counts = new HashMap<>();
        if (!page.isEmpty()) {
            List<Long> formIds = page.getContent().stream().map(Form::getId).toList();
            formRecords.countByFormIdIn(formIds).forEach(c -> counts.put(c.getFormId(), c.getTotal()));
        }
        return page.map(f -> toResponse(f, List.of(), counts.getOrDefault(f.getId(), 0L)));
    }

    @Transactional(readOnly = true)
    public FormResponse get(Long id) {
        Form form = loadOwned(id);
        List<FormField> attachments = formFields.findAllByFormIdOrderByPositionAsc(form.getId());
        long count = countFor(form.getId());
        return toResponse(form, hydrateFields(attachments), count);
    }

    @Transactional
    public FormResponse create(FormCreateRequest req) {
        Long tenantId = currentUser.tenantId();
        if (forms.existsByTenantIdAndName(tenantId, req.name())) {
            throw new ResponseStatusException(CONFLICT, "form name already exists");
        }

        Form form = forms.save(new Form(tenantId, UUID.randomUUID().toString(), req.name()));

        List<FormField> attachments = new java.util.ArrayList<>();
        for (int i = 0; i < req.fields().size(); i++) {
            FormCreateRequest.FieldRequest fr = req.fields().get(i);
            FieldType type = fieldTypes.findById(fr.fieldTypeId())
                .orElseThrow(() -> new ResponseStatusException(BAD_REQUEST, "unknown fieldTypeId"));
            Field field = new Field(tenantId, type.getId(), UUID.randomUUID().toString(), fr.name(), fr.label());
            field.setPlaceholder(fr.placeholder());
            field.setHelp(fr.help());
            field = fields.save(field);
            attachments.add(formFields.save(new FormField(tenantId, form.getId(), field.getId(), i)));
        }
        return toResponse(form, hydrateFields(attachments), 0L);
    }

    private long countFor(Long formId) {
        return formRecords.countByFormIdIn(List.of(formId)).stream()
            .findFirst().map(FormRecordRepository.FormCount::getTotal).orElse(0L);
    }

    @Transactional
    public void delete(Long id) {
        long deleted = forms.deleteByIdAndTenantId(id, currentUser.tenantId());
        if (deleted == 0) {
            throw new ResponseStatusException(NOT_FOUND, "form not found");
        }
    }

    private Form loadOwned(Long id) {
        return forms.findByIdAndTenantId(id, currentUser.tenantId())
            .orElseThrow(() -> new ResponseStatusException(NOT_FOUND, "form not found"));
    }

    private List<FormResponse.FieldResponse> hydrateFields(List<FormField> attachments) {
        if (attachments.isEmpty()) return List.of();

        List<Long> fieldIds = attachments.stream().map(FormField::getFieldId).toList();
        Map<Long, Field> fieldsById = new HashMap<>();
        fields.findAllById(fieldIds).forEach(f -> fieldsById.put(f.getId(), f));

        List<Long> typeIds = fieldsById.values().stream().map(Field::getFieldTypeId).distinct().toList();
        Map<Long, FieldType> typesById = new HashMap<>();
        fieldTypes.findAllById(typeIds).forEach(t -> typesById.put(t.getId(), t));

        return attachments.stream().map(att -> {
            Field f = fieldsById.get(att.getFieldId());
            FieldType t = typesById.get(f.getFieldTypeId());
            return new FormResponse.FieldResponse(
                f.getId(), f.getUuid(),
                t.getId(), t.getName(),
                f.getName(), f.getLabel(), f.getPlaceholder(), f.getHelp(),
                att.getPosition()
            );
        }).toList();
    }

    private static FormResponse toResponse(Form f, List<FormResponse.FieldResponse> fields, long recordCount) {
        return new FormResponse(
            f.getId(), f.getUuid(), f.getName(), f.isActive(),
            recordCount, fields, f.getCreatedAt(), f.getUpdatedAt()
        );
    }
}
