package com.crm.form;

import com.crm.auth.CurrentUser;
import com.crm.field.Field;
import com.crm.field.FieldRepository;
import com.crm.fieldtype.FieldType;
import com.crm.fieldtype.FieldTypeRepository;
import com.crm.formfield.FormField;
import com.crm.formfield.FormFieldCreateRequest;
import com.crm.formfield.FormFieldReorderRequest;
import com.crm.formfield.FormFieldRepository;
import com.crm.formfield.FormFieldUpdateRequest;
import com.crm.formfieldoption.FormFieldOption;
import com.crm.formfieldoption.FormFieldOptionCreateRequest;
import com.crm.formfieldoption.FormFieldOptionReorderRequest;
import com.crm.formfieldoption.FormFieldOptionRepository;
import com.crm.formfieldoption.FormFieldOptionUpdateRequest;
import com.crm.formrecord.FormRecordRepository;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

import static org.springframework.http.HttpStatus.BAD_REQUEST;
import static org.springframework.http.HttpStatus.CONFLICT;
import static org.springframework.http.HttpStatus.NOT_FOUND;

@Service
public class FormService {

    static final Set<String> OPTION_TYPE_NAMES = Set.of("select", "radio", "checkboxes");

    private final FormRepository forms;
    private final FieldRepository fields;
    private final FieldTypeRepository fieldTypes;
    private final FormFieldRepository formFields;
    private final FormFieldOptionRepository formFieldOptions;
    private final FormRecordRepository formRecords;
    private final CurrentUser currentUser;

    FormService(
        FormRepository forms,
        FieldRepository fields,
        FieldTypeRepository fieldTypes,
        FormFieldRepository formFields,
        FormFieldOptionRepository formFieldOptions,
        FormRecordRepository formRecords,
        CurrentUser currentUser
    ) {
        this.forms = forms;
        this.fields = fields;
        this.fieldTypes = fieldTypes;
        this.formFields = formFields;
        this.formFieldOptions = formFieldOptions;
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
        return toResponse(form, hydrateFields(loadFields(form.getId())), countFor(form.getId()));
    }

    @Transactional
    public FormResponse create(FormCreateRequest req) {
        Long tenantId = currentUser.tenantId();
        if (forms.existsByTenantIdAndName(tenantId, req.name())) {
            throw new ResponseStatusException(CONFLICT, "form name already exists");
        }
        Form form = forms.save(new Form(tenantId, req.name()));
        return toResponse(form, List.of(), 0L);
    }

    @Transactional
    public FormResponse update(Long id, FormUpdateRequest req) {
        Form form = loadOwned(id);
        boolean nameChanging = req.name() != null && !req.name().equals(form.getName());
        boolean activeChanging = req.active() != null && req.active() != form.isActive();

        if (form.isActive() && nameChanging) {
            throw new ResponseStatusException(CONFLICT, "form is active; deactivate before editing");
        }
        if (nameChanging) {
            if (forms.existsByTenantIdAndName(form.getTenantId(), req.name())) {
                throw new ResponseStatusException(CONFLICT, "form name already exists");
            }
            form.setName(req.name());
        }
        if (activeChanging) {
            form.setActive(req.active());
        }
        forms.save(form);
        return toResponse(form, hydrateFields(loadFields(form.getId())), countFor(form.getId()));
    }

    @Transactional
    public void delete(Long id) {
        long deleted = forms.deleteByIdAndTenantId(id, currentUser.tenantId());
        if (deleted == 0) {
            throw new ResponseStatusException(NOT_FOUND, "form not found");
        }
    }

    @Transactional
    public FormResponse.FieldResponse addField(Long formId, FormFieldCreateRequest req) {
        Form form = loadEditable(formId);
        FieldType type = fieldTypes.findById(req.fieldTypeId())
            .orElseThrow(() -> new ResponseStatusException(BAD_REQUEST, "unknown fieldTypeId"));

        Field field = new Field(form.getTenantId(), type.getId(), req.name(), req.label());
        field.setPlaceholder(req.placeholder());
        field.setHelp(req.help());
        field = fields.save(field);

        int position = formFields.findAllByFormIdOrderByPositionAsc(form.getId()).size();
        FormField attachment = formFields.save(
            new FormField(form.getTenantId(), form.getId(), field.getId(), position)
        );
        return toFieldResponse(attachment, field, type, List.of());
    }

    @Transactional
    public FormResponse.FieldResponse updateField(Long formId, Long fieldId, FormFieldUpdateRequest req) {
        Form form = loadEditable(formId);
        FormField attachment = formFields.findByIdAndFormIdAndTenantId(fieldId, form.getId(), form.getTenantId())
            .orElseThrow(() -> new ResponseStatusException(NOT_FOUND, "field not found"));
        Field field = fields.findById(attachment.getFieldId()).orElseThrow();

        boolean typeChanged = false;
        if (req.fieldTypeId() != null && !req.fieldTypeId().equals(field.getFieldTypeId())) {
            FieldType type = fieldTypes.findById(req.fieldTypeId())
                .orElseThrow(() -> new ResponseStatusException(BAD_REQUEST, "unknown fieldTypeId"));
            field.setFieldTypeId(type.getId());
            typeChanged = true;
        }
        if (req.name() != null) field.setName(req.name());
        if (req.label() != null) field.setLabel(req.label());
        if (req.placeholder() != null) field.setPlaceholder(req.placeholder());
        if (req.help() != null) field.setHelp(req.help());
        fields.save(field);

        FieldType type = fieldTypes.findById(field.getFieldTypeId()).orElseThrow();
        if (typeChanged && !OPTION_TYPE_NAMES.contains(type.getName())) {
            formFieldOptions.findAllByFormFieldIdOrderByPositionAsc(attachment.getId())
                .forEach(formFieldOptions::delete);
        }

        List<FormResponse.OptionResponse> options = formFieldOptions
            .findAllByFormFieldIdOrderByPositionAsc(attachment.getId())
            .stream()
            .map(o -> new FormResponse.OptionResponse(o.getId(), o.getName(), o.getPosition()))
            .toList();
        return toFieldResponse(attachment, field, type, options);
    }

    @Transactional
    public void deleteField(Long formId, Long fieldId) {
        Form form = loadEditable(formId);
        FormField attachment = formFields.findByIdAndFormIdAndTenantId(fieldId, form.getId(), form.getTenantId())
            .orElseThrow(() -> new ResponseStatusException(NOT_FOUND, "field not found"));

        formFieldOptions.findAllByFormFieldIdOrderByPositionAsc(attachment.getId())
            .forEach(formFieldOptions::delete);
        try {
            formFields.delete(attachment);
            formFields.flush();
        } catch (DataIntegrityViolationException e) {
            throw new ResponseStatusException(CONFLICT, "field has submitted records; cannot delete");
        }
        fields.findByIdAndTenantId(attachment.getFieldId(), form.getTenantId()).ifPresent(fields::delete);

        List<FormField> remaining = formFields.findAllByFormIdOrderByPositionAsc(form.getId());
        for (int i = 0; i < remaining.size(); i++) {
            FormField ff = remaining.get(i);
            if (ff.getPosition() != i) {
                ff.setPosition(i);
                formFields.save(ff);
            }
        }
    }

    @Transactional
    public FormResponse reorderFields(Long formId, FormFieldReorderRequest req) {
        Form form = loadEditable(formId);
        List<FormField> existing = formFields.findAllByFormIdOrderByPositionAsc(form.getId());
        Set<Long> existingIds = new HashSet<>();
        Map<Long, FormField> byId = new HashMap<>();
        for (FormField ff : existing) {
            existingIds.add(ff.getId());
            byId.put(ff.getId(), ff);
        }
        if (req.fieldIds().size() != existingIds.size() || !existingIds.equals(new HashSet<>(req.fieldIds()))) {
            throw new ResponseStatusException(BAD_REQUEST, "field id list must match form fields");
        }
        for (int i = 0; i < req.fieldIds().size(); i++) {
            FormField ff = byId.get(req.fieldIds().get(i));
            if (ff.getPosition() != i) {
                ff.setPosition(i);
                formFields.save(ff);
            }
        }
        return toResponse(form, hydrateFields(loadFields(form.getId())), countFor(form.getId()));
    }

    @Transactional
    public FormResponse.OptionResponse addOption(Long formId, Long fieldId, FormFieldOptionCreateRequest req) {
        Form form = loadEditable(formId);
        FormField attachment = formFields.findByIdAndFormIdAndTenantId(fieldId, form.getId(), form.getTenantId())
            .orElseThrow(() -> new ResponseStatusException(NOT_FOUND, "field not found"));
        ensureOptionFieldType(attachment);

        int position = formFieldOptions.findAllByFormFieldIdOrderByPositionAsc(attachment.getId()).size();
        FormFieldOption option = formFieldOptions.save(
            new FormFieldOption(form.getTenantId(), attachment.getId(), req.name(), position)
        );
        return new FormResponse.OptionResponse(option.getId(), option.getName(), option.getPosition());
    }

    @Transactional
    public FormResponse.OptionResponse updateOption(Long formId, Long fieldId, Long optionId, FormFieldOptionUpdateRequest req) {
        Form form = loadEditable(formId);
        FormField attachment = formFields.findByIdAndFormIdAndTenantId(fieldId, form.getId(), form.getTenantId())
            .orElseThrow(() -> new ResponseStatusException(NOT_FOUND, "field not found"));
        FormFieldOption option = formFieldOptions
            .findByIdAndFormFieldIdAndTenantId(optionId, attachment.getId(), form.getTenantId())
            .orElseThrow(() -> new ResponseStatusException(NOT_FOUND, "option not found"));
        option.setName(req.name());
        formFieldOptions.save(option);
        return new FormResponse.OptionResponse(option.getId(), option.getName(), option.getPosition());
    }

    @Transactional
    public void deleteOption(Long formId, Long fieldId, Long optionId) {
        Form form = loadEditable(formId);
        FormField attachment = formFields.findByIdAndFormIdAndTenantId(fieldId, form.getId(), form.getTenantId())
            .orElseThrow(() -> new ResponseStatusException(NOT_FOUND, "field not found"));
        FormFieldOption option = formFieldOptions
            .findByIdAndFormFieldIdAndTenantId(optionId, attachment.getId(), form.getTenantId())
            .orElseThrow(() -> new ResponseStatusException(NOT_FOUND, "option not found"));
        formFieldOptions.delete(option);

        List<FormFieldOption> remaining = formFieldOptions.findAllByFormFieldIdOrderByPositionAsc(attachment.getId());
        for (int i = 0; i < remaining.size(); i++) {
            FormFieldOption opt = remaining.get(i);
            if (opt.getPosition() != i) {
                opt.setPosition(i);
                formFieldOptions.save(opt);
            }
        }
    }

    @Transactional
    public List<FormResponse.OptionResponse> reorderOptions(Long formId, Long fieldId, FormFieldOptionReorderRequest req) {
        Form form = loadEditable(formId);
        FormField attachment = formFields.findByIdAndFormIdAndTenantId(fieldId, form.getId(), form.getTenantId())
            .orElseThrow(() -> new ResponseStatusException(NOT_FOUND, "field not found"));
        List<FormFieldOption> existing = formFieldOptions.findAllByFormFieldIdOrderByPositionAsc(attachment.getId());
        Set<Long> existingIds = new HashSet<>();
        Map<Long, FormFieldOption> byId = new HashMap<>();
        for (FormFieldOption opt : existing) {
            existingIds.add(opt.getId());
            byId.put(opt.getId(), opt);
        }
        if (req.optionIds().size() != existingIds.size() || !existingIds.equals(new HashSet<>(req.optionIds()))) {
            throw new ResponseStatusException(BAD_REQUEST, "option id list must match field options");
        }
        for (int i = 0; i < req.optionIds().size(); i++) {
            FormFieldOption opt = byId.get(req.optionIds().get(i));
            if (opt.getPosition() != i) {
                opt.setPosition(i);
                formFieldOptions.save(opt);
            }
        }
        return formFieldOptions.findAllByFormFieldIdOrderByPositionAsc(attachment.getId()).stream()
            .map(o -> new FormResponse.OptionResponse(o.getId(), o.getName(), o.getPosition()))
            .toList();
    }

    private Form loadOwned(Long id) {
        return forms.findByIdAndTenantId(id, currentUser.tenantId())
            .orElseThrow(() -> new ResponseStatusException(NOT_FOUND, "form not found"));
    }

    private Form loadEditable(Long id) {
        Form form = loadOwned(id);
        if (form.isActive()) {
            throw new ResponseStatusException(CONFLICT, "form is active; deactivate before editing");
        }
        return form;
    }

    private long countFor(Long formId) {
        return formRecords.countByFormIdIn(List.of(formId)).stream()
            .findFirst().map(FormRecordRepository.FormCount::getTotal).orElse(0L);
    }

    private List<FormField> loadFields(Long formId) {
        return formFields.findAllByFormIdOrderByPositionAsc(formId);
    }

    private void ensureOptionFieldType(FormField attachment) {
        Field field = fields.findById(attachment.getFieldId()).orElseThrow();
        FieldType type = fieldTypes.findById(field.getFieldTypeId()).orElseThrow();
        if (!OPTION_TYPE_NAMES.contains(type.getName())) {
            throw new ResponseStatusException(BAD_REQUEST, "field type does not support options");
        }
    }

    private List<FormResponse.FieldResponse> hydrateFields(List<FormField> attachments) {
        if (attachments.isEmpty()) return List.of();

        List<Long> fieldIds = attachments.stream().map(FormField::getFieldId).toList();
        Map<Long, Field> fieldsById = new HashMap<>();
        fields.findAllById(fieldIds).forEach(f -> fieldsById.put(f.getId(), f));

        List<Long> typeIds = fieldsById.values().stream().map(Field::getFieldTypeId).distinct().toList();
        Map<Long, FieldType> typesById = new HashMap<>();
        fieldTypes.findAllById(typeIds).forEach(t -> typesById.put(t.getId(), t));

        List<Long> attachmentIds = attachments.stream().map(FormField::getId).toList();
        Map<Long, List<FormResponse.OptionResponse>> optionsByField = new HashMap<>();
        formFieldOptions.findAllByFormFieldIdInOrderByFormFieldIdAscPositionAsc(attachmentIds)
            .forEach(o -> optionsByField
                .computeIfAbsent(o.getFormFieldId(), k -> new ArrayList<>())
                .add(new FormResponse.OptionResponse(o.getId(), o.getName(), o.getPosition())));

        return attachments.stream().map(att -> {
            Field f = fieldsById.get(att.getFieldId());
            FieldType t = typesById.get(f.getFieldTypeId());
            return toFieldResponse(att, f, t, optionsByField.getOrDefault(att.getId(), List.of()));
        }).toList();
    }

    private static FormResponse.FieldResponse toFieldResponse(
        FormField attachment, Field field, FieldType type, List<FormResponse.OptionResponse> options
    ) {
        return new FormResponse.FieldResponse(
            attachment.getId(),
            type.getId(), type.getName(),
            field.getName(), field.getLabel(), field.getPlaceholder(), field.getHelp(),
            attachment.getPosition(),
            options
        );
    }

    private static FormResponse toResponse(Form f, List<FormResponse.FieldResponse> fields, long recordCount) {
        return new FormResponse(
            f.getId(), f.getName(), f.isActive(),
            recordCount, fields, f.getCreatedAt(), f.getUpdatedAt()
        );
    }
}
