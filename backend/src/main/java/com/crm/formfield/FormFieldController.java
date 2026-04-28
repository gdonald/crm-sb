package com.crm.formfield;

import com.crm.form.FormResponse;
import com.crm.form.FormService;
import com.crm.formfieldoption.FormFieldOptionCreateRequest;
import com.crm.formfieldoption.FormFieldOptionReorderRequest;
import com.crm.formfieldoption.FormFieldOptionUpdateRequest;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/v1/forms/{formId}/fields")
class FormFieldController {

    private final FormService service;

    FormFieldController(FormService service) {
        this.service = service;
    }

    @PostMapping
    ResponseEntity<FormResponse.FieldResponse> create(
        @PathVariable Long formId,
        @Valid @RequestBody FormFieldCreateRequest req
    ) {
        return ResponseEntity.status(201).body(service.addField(formId, req));
    }

    @PatchMapping("/{fieldId}")
    FormResponse.FieldResponse update(
        @PathVariable Long formId,
        @PathVariable Long fieldId,
        @Valid @RequestBody FormFieldUpdateRequest req
    ) {
        return service.updateField(formId, fieldId, req);
    }

    @DeleteMapping("/{fieldId}")
    ResponseEntity<Void> delete(@PathVariable Long formId, @PathVariable Long fieldId) {
        service.deleteField(formId, fieldId);
        return ResponseEntity.noContent().build();
    }

    @PutMapping("/order")
    FormResponse reorder(
        @PathVariable Long formId,
        @Valid @RequestBody FormFieldReorderRequest req
    ) {
        return service.reorderFields(formId, req);
    }

    @PostMapping("/{fieldId}/options")
    ResponseEntity<FormResponse.OptionResponse> addOption(
        @PathVariable Long formId,
        @PathVariable Long fieldId,
        @Valid @RequestBody FormFieldOptionCreateRequest req
    ) {
        return ResponseEntity.status(201).body(service.addOption(formId, fieldId, req));
    }

    @PatchMapping("/{fieldId}/options/{optionId}")
    FormResponse.OptionResponse updateOption(
        @PathVariable Long formId,
        @PathVariable Long fieldId,
        @PathVariable Long optionId,
        @Valid @RequestBody FormFieldOptionUpdateRequest req
    ) {
        return service.updateOption(formId, fieldId, optionId, req);
    }

    @DeleteMapping("/{fieldId}/options/{optionId}")
    ResponseEntity<Void> deleteOption(
        @PathVariable Long formId,
        @PathVariable Long fieldId,
        @PathVariable Long optionId
    ) {
        service.deleteOption(formId, fieldId, optionId);
        return ResponseEntity.noContent().build();
    }

    @PutMapping("/{fieldId}/options/order")
    List<FormResponse.OptionResponse> reorderOptions(
        @PathVariable Long formId,
        @PathVariable Long fieldId,
        @Valid @RequestBody FormFieldOptionReorderRequest req
    ) {
        return service.reorderOptions(formId, fieldId, req);
    }
}
