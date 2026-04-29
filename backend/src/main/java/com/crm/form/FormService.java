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
import com.crm.formgroup.FormGroup;
import com.crm.formgroup.FormGroupCreateRequest;
import com.crm.formgroup.FormGroupReorderRequest;
import com.crm.formgroup.FormGroupRepository;
import com.crm.formgroup.FormGroupUpdateRequest;
import com.crm.formgrouprow.FormGroupRow;
import com.crm.formgrouprow.FormGroupRowReorderRequest;
import com.crm.formgrouprow.FormGroupRowRepository;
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
    private final FormGroupRepository formGroups;
    private final FormGroupRowRepository formGroupRows;
    private final FormFieldRepository formFields;
    private final FormFieldOptionRepository formFieldOptions;
    private final FormRecordRepository formRecords;
    private final CurrentUser currentUser;

    FormService(
        FormRepository forms,
        FieldRepository fields,
        FieldTypeRepository fieldTypes,
        FormGroupRepository formGroups,
        FormGroupRowRepository formGroupRows,
        FormFieldRepository formFields,
        FormFieldOptionRepository formFieldOptions,
        FormRecordRepository formRecords,
        CurrentUser currentUser
    ) {
        this.forms = forms;
        this.fields = fields;
        this.fieldTypes = fieldTypes;
        this.formGroups = formGroups;
        this.formGroupRows = formGroupRows;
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
        return toResponse(form, hydrateGroups(form.getId()), countFor(form.getId()));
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
        return toResponse(form, hydrateGroups(form.getId()), countFor(form.getId()));
    }

    @Transactional
    public void delete(Long id) {
        long deleted = forms.deleteByIdAndTenantId(id, currentUser.tenantId());
        if (deleted == 0) {
            throw new ResponseStatusException(NOT_FOUND, "form not found");
        }
    }

    // ----- groups -----

    @Transactional
    public FormResponse.GroupResponse addGroup(Long formId, FormGroupCreateRequest req) {
        Form form = loadEditable(formId);
        int position = formGroups.findAllByFormIdOrderByPositionAsc(form.getId()).size();
        FormGroup group = formGroups.save(new FormGroup(form.getTenantId(), form.getId(), position));
        if (req != null && req.title() != null) {
            group.setTitle(req.title());
            formGroups.save(group);
        }
        return toGroupResponse(group, List.of());
    }

    @Transactional
    public FormResponse.GroupResponse updateGroup(Long formId, Long groupId, FormGroupUpdateRequest req) {
        Form form = loadEditable(formId);
        FormGroup group = loadGroup(form, groupId);
        if (req.title() != null) {
            group.setTitle(req.title().isEmpty() ? null : req.title());
            formGroups.save(group);
        }
        return toGroupResponse(group, hydrateRows(group.getId()));
    }

    @Transactional
    public void deleteGroup(Long formId, Long groupId) {
        Form form = loadEditable(formId);
        FormGroup group = loadGroup(form, groupId);
        try {
            formGroups.delete(group);
            formGroups.flush();
        } catch (DataIntegrityViolationException e) {
            throw new ResponseStatusException(CONFLICT, "group has submitted records; cannot delete");
        }
        compactGroups(form.getId());
    }

    @Transactional
    public FormResponse reorderGroups(Long formId, FormGroupReorderRequest req) {
        Form form = loadEditable(formId);
        List<FormGroup> existing = formGroups.findAllByFormIdOrderByPositionAsc(form.getId());
        Map<Long, FormGroup> byId = new HashMap<>();
        Set<Long> existingIds = new HashSet<>();
        for (FormGroup g : existing) {
            byId.put(g.getId(), g);
            existingIds.add(g.getId());
        }
        if (req.groupIds().size() != existingIds.size() || !existingIds.equals(new HashSet<>(req.groupIds()))) {
            throw new ResponseStatusException(BAD_REQUEST, "group id list must match form groups");
        }
        for (int i = 0; i < req.groupIds().size(); i++) {
            FormGroup g = byId.get(req.groupIds().get(i));
            if (g.getPosition() != i) {
                g.setPosition(i);
                formGroups.save(g);
            }
        }
        return toResponse(form, hydrateGroups(form.getId()), countFor(form.getId()));
    }

    // ----- rows -----

    @Transactional
    public FormResponse.RowResponse addRow(Long formId, Long groupId) {
        Form form = loadEditable(formId);
        FormGroup group = loadGroup(form, groupId);
        int position = formGroupRows.findAllByFormGroupIdOrderByPositionAsc(group.getId()).size();
        FormGroupRow row = formGroupRows.save(new FormGroupRow(form.getTenantId(), group.getId(), position));
        return toRowResponse(row, List.of());
    }

    @Transactional
    public void deleteRow(Long formId, Long groupId, Long rowId) {
        Form form = loadEditable(formId);
        FormGroup group = loadGroup(form, groupId);
        FormGroupRow row = loadRow(group, rowId);
        try {
            formGroupRows.delete(row);
            formGroupRows.flush();
        } catch (DataIntegrityViolationException e) {
            throw new ResponseStatusException(CONFLICT, "row has submitted records; cannot delete");
        }
        compactRows(group.getId());
    }

    @Transactional
    public FormResponse.GroupResponse reorderRows(Long formId, Long groupId, FormGroupRowReorderRequest req) {
        Form form = loadEditable(formId);
        FormGroup group = loadGroup(form, groupId);
        List<FormGroupRow> existing = formGroupRows.findAllByFormGroupIdOrderByPositionAsc(group.getId());
        Map<Long, FormGroupRow> byId = new HashMap<>();
        Set<Long> existingIds = new HashSet<>();
        for (FormGroupRow r : existing) {
            byId.put(r.getId(), r);
            existingIds.add(r.getId());
        }
        if (req.rowIds().size() != existingIds.size() || !existingIds.equals(new HashSet<>(req.rowIds()))) {
            throw new ResponseStatusException(BAD_REQUEST, "row id list must match group rows");
        }
        for (int i = 0; i < req.rowIds().size(); i++) {
            FormGroupRow r = byId.get(req.rowIds().get(i));
            if (r.getPosition() != i) {
                r.setPosition(i);
                formGroupRows.save(r);
            }
        }
        return toGroupResponse(group, hydrateRows(group.getId()));
    }

    // ----- fields -----

    @Transactional
    public FormResponse.FieldResponse addField(Long formId, Long rowId, FormFieldCreateRequest req) {
        Form form = loadEditable(formId);
        FormGroupRow row = loadRowInForm(form, rowId);
        FieldType type = fieldTypes.findById(req.fieldTypeId())
            .orElseThrow(() -> new ResponseStatusException(BAD_REQUEST, "unknown fieldTypeId"));

        Field field = new Field(form.getTenantId(), type.getId(), req.name(), req.label());
        field.setPlaceholder(req.placeholder());
        field.setHelp(req.help());
        field = fields.save(field);

        int position = formFields.findAllByFormGroupRowIdOrderByPositionAsc(row.getId()).size();
        FormField attachment = formFields.save(
            new FormField(form.getTenantId(), row.getId(), field.getId(), position)
        );
        return toFieldResponse(attachment, field, type, List.of());
    }

    @Transactional
    public FormResponse.FieldResponse updateField(Long formId, Long fieldId, FormFieldUpdateRequest req) {
        Form form = loadEditable(formId);
        FormField attachment = loadFieldInForm(form, fieldId);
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
        FormField attachment = loadFieldInForm(form, fieldId);

        formFieldOptions.findAllByFormFieldIdOrderByPositionAsc(attachment.getId())
            .forEach(formFieldOptions::delete);
        try {
            formFields.delete(attachment);
            formFields.flush();
        } catch (DataIntegrityViolationException e) {
            throw new ResponseStatusException(CONFLICT, "field has submitted records; cannot delete");
        }
        fields.findByIdAndTenantId(attachment.getFieldId(), form.getTenantId()).ifPresent(fields::delete);

        compactFields(attachment.getFormGroupRowId());
    }

    @Transactional
    public FormResponse.RowResponse reorderFields(Long formId, Long rowId, FormFieldReorderRequest req) {
        Form form = loadEditable(formId);
        FormGroupRow row = loadRowInForm(form, rowId);
        List<FormField> existing = formFields.findAllByFormGroupRowIdOrderByPositionAsc(row.getId());
        Map<Long, FormField> byId = new HashMap<>();
        Set<Long> existingIds = new HashSet<>();
        for (FormField ff : existing) {
            byId.put(ff.getId(), ff);
            existingIds.add(ff.getId());
        }
        if (req.fieldIds().size() != existingIds.size() || !existingIds.equals(new HashSet<>(req.fieldIds()))) {
            throw new ResponseStatusException(BAD_REQUEST, "field id list must match row fields");
        }
        for (int i = 0; i < req.fieldIds().size(); i++) {
            FormField ff = byId.get(req.fieldIds().get(i));
            if (ff.getPosition() != i) {
                ff.setPosition(i);
                formFields.save(ff);
            }
        }
        List<FormField> attachments = formFields.findAllByFormGroupRowIdOrderByPositionAsc(row.getId());
        return toRowResponse(row, hydrateFields(attachments));
    }

    // ----- options -----

    @Transactional
    public FormResponse.OptionResponse addOption(Long formId, Long fieldId, FormFieldOptionCreateRequest req) {
        Form form = loadEditable(formId);
        FormField attachment = loadFieldInForm(form, fieldId);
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
        FormField attachment = loadFieldInForm(form, fieldId);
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
        FormField attachment = loadFieldInForm(form, fieldId);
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
        FormField attachment = loadFieldInForm(form, fieldId);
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

    // ----- internal helpers -----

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

    private FormGroup loadGroup(Form form, Long groupId) {
        return formGroups.findByIdAndFormIdAndTenantId(groupId, form.getId(), form.getTenantId())
            .orElseThrow(() -> new ResponseStatusException(NOT_FOUND, "group not found"));
    }

    private FormGroupRow loadRow(FormGroup group, Long rowId) {
        return formGroupRows.findByIdAndFormGroupIdAndTenantId(rowId, group.getId(), group.getTenantId())
            .orElseThrow(() -> new ResponseStatusException(NOT_FOUND, "row not found"));
    }

    private FormGroupRow loadRowInForm(Form form, Long rowId) {
        return formGroupRows.findByIdAndFormIdAndTenantId(rowId, form.getId(), form.getTenantId())
            .orElseThrow(() -> new ResponseStatusException(NOT_FOUND, "row not found"));
    }

    private FormField loadFieldInForm(Form form, Long fieldId) {
        return formFields.findByIdAndFormIdAndTenantId(fieldId, form.getId(), form.getTenantId())
            .orElseThrow(() -> new ResponseStatusException(NOT_FOUND, "field not found"));
    }

    private long countFor(Long formId) {
        return formRecords.countByFormIdIn(List.of(formId)).stream()
            .findFirst().map(FormRecordRepository.FormCount::getTotal).orElse(0L);
    }

    private void compactGroups(Long formId) {
        List<FormGroup> remaining = formGroups.findAllByFormIdOrderByPositionAsc(formId);
        for (int i = 0; i < remaining.size(); i++) {
            FormGroup g = remaining.get(i);
            if (g.getPosition() != i) {
                g.setPosition(i);
                formGroups.save(g);
            }
        }
    }

    private void compactRows(Long groupId) {
        List<FormGroupRow> remaining = formGroupRows.findAllByFormGroupIdOrderByPositionAsc(groupId);
        for (int i = 0; i < remaining.size(); i++) {
            FormGroupRow r = remaining.get(i);
            if (r.getPosition() != i) {
                r.setPosition(i);
                formGroupRows.save(r);
            }
        }
    }

    private void compactFields(Long rowId) {
        List<FormField> remaining = formFields.findAllByFormGroupRowIdOrderByPositionAsc(rowId);
        for (int i = 0; i < remaining.size(); i++) {
            FormField ff = remaining.get(i);
            if (ff.getPosition() != i) {
                ff.setPosition(i);
                formFields.save(ff);
            }
        }
    }

    private void ensureOptionFieldType(FormField attachment) {
        Field field = fields.findById(attachment.getFieldId()).orElseThrow();
        FieldType type = fieldTypes.findById(field.getFieldTypeId()).orElseThrow();
        if (!OPTION_TYPE_NAMES.contains(type.getName())) {
            throw new ResponseStatusException(BAD_REQUEST, "field type does not support options");
        }
    }

    private List<FormResponse.GroupResponse> hydrateGroups(Long formId) {
        List<FormGroup> groups = formGroups.findAllByFormIdOrderByPositionAsc(formId);
        if (groups.isEmpty()) return List.of();

        List<Long> groupIds = groups.stream().map(FormGroup::getId).toList();
        Map<Long, List<FormGroupRow>> rowsByGroup = new HashMap<>();
        for (Long gid : groupIds) rowsByGroup.put(gid, new ArrayList<>());
        for (FormGroupRow r : formGroupRows.findAllByFormGroupIdInOrderByFormGroupIdAscPositionAsc(groupIds)) {
            rowsByGroup.get(r.getFormGroupId()).add(r);
        }

        List<Long> rowIds = new ArrayList<>();
        for (List<FormGroupRow> rs : rowsByGroup.values()) {
            for (FormGroupRow r : rs) rowIds.add(r.getId());
        }
        Map<Long, List<FormField>> fieldsByRow = new HashMap<>();
        for (Long rid : rowIds) fieldsByRow.put(rid, new ArrayList<>());
        if (!rowIds.isEmpty()) {
            for (FormField ff : formFields.findAllByFormGroupRowIdInOrderByFormGroupRowIdAscPositionAsc(rowIds)) {
                fieldsByRow.get(ff.getFormGroupRowId()).add(ff);
            }
        }

        List<FormField> allAttachments = new ArrayList<>();
        for (List<FormField> fs : fieldsByRow.values()) allAttachments.addAll(fs);
        Map<Long, FormResponse.FieldResponse> fieldResponseById = new HashMap<>();
        for (FormResponse.FieldResponse fr : hydrateFields(allAttachments)) {
            fieldResponseById.put(fr.id(), fr);
        }

        List<FormResponse.GroupResponse> result = new ArrayList<>();
        for (FormGroup g : groups) {
            List<FormResponse.RowResponse> rowResponses = new ArrayList<>();
            for (FormGroupRow r : rowsByGroup.get(g.getId())) {
                List<FormResponse.FieldResponse> fieldResponses = new ArrayList<>();
                for (FormField ff : fieldsByRow.get(r.getId())) {
                    fieldResponses.add(fieldResponseById.get(ff.getId()));
                }
                rowResponses.add(new FormResponse.RowResponse(r.getId(), r.getPosition(), fieldResponses));
            }
            result.add(new FormResponse.GroupResponse(g.getId(), g.getTitle(), g.getPosition(), rowResponses));
        }
        return result;
    }

    private List<FormResponse.RowResponse> hydrateRows(Long groupId) {
        List<FormGroupRow> rows = formGroupRows.findAllByFormGroupIdOrderByPositionAsc(groupId);
        if (rows.isEmpty()) return List.of();

        List<Long> rowIds = rows.stream().map(FormGroupRow::getId).toList();
        Map<Long, List<FormField>> fieldsByRow = new HashMap<>();
        for (Long rid : rowIds) fieldsByRow.put(rid, new ArrayList<>());
        for (FormField ff : formFields.findAllByFormGroupRowIdInOrderByFormGroupRowIdAscPositionAsc(rowIds)) {
            fieldsByRow.get(ff.getFormGroupRowId()).add(ff);
        }

        List<FormField> allAttachments = new ArrayList<>();
        for (List<FormField> fs : fieldsByRow.values()) allAttachments.addAll(fs);
        Map<Long, FormResponse.FieldResponse> fieldResponseById = new HashMap<>();
        for (FormResponse.FieldResponse fr : hydrateFields(allAttachments)) {
            fieldResponseById.put(fr.id(), fr);
        }

        List<FormResponse.RowResponse> result = new ArrayList<>();
        for (FormGroupRow r : rows) {
            List<FormResponse.FieldResponse> fieldResponses = new ArrayList<>();
            for (FormField ff : fieldsByRow.get(r.getId())) {
                fieldResponses.add(fieldResponseById.get(ff.getId()));
            }
            result.add(new FormResponse.RowResponse(r.getId(), r.getPosition(), fieldResponses));
        }
        return result;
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

    private static FormResponse.RowResponse toRowResponse(
        FormGroupRow row, List<FormResponse.FieldResponse> fields
    ) {
        return new FormResponse.RowResponse(row.getId(), row.getPosition(), fields);
    }

    private static FormResponse.GroupResponse toGroupResponse(
        FormGroup group, List<FormResponse.RowResponse> rows
    ) {
        return new FormResponse.GroupResponse(group.getId(), group.getTitle(), group.getPosition(), rows);
    }

    private static FormResponse toResponse(Form f, List<FormResponse.GroupResponse> groups, long recordCount) {
        return new FormResponse(
            f.getId(), f.getName(), f.isActive(),
            recordCount, groups, f.getCreatedAt(), f.getUpdatedAt()
        );
    }
}
