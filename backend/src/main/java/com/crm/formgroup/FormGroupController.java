package com.crm.formgroup;

import com.crm.form.FormResponse;
import com.crm.form.FormService;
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

@RestController
@RequestMapping("/api/v1/forms/{formId}/groups")
class FormGroupController {

    private final FormService service;

    FormGroupController(FormService service) {
        this.service = service;
    }

    @PostMapping
    ResponseEntity<FormResponse.GroupResponse> create(
        @PathVariable Long formId,
        @Valid @RequestBody(required = false) FormGroupCreateRequest req
    ) {
        return ResponseEntity.status(201).body(service.addGroup(formId, req));
    }

    @PatchMapping("/{groupId}")
    FormResponse.GroupResponse update(
        @PathVariable Long formId,
        @PathVariable Long groupId,
        @Valid @RequestBody FormGroupUpdateRequest req
    ) {
        return service.updateGroup(formId, groupId, req);
    }

    @DeleteMapping("/{groupId}")
    ResponseEntity<Void> delete(@PathVariable Long formId, @PathVariable Long groupId) {
        service.deleteGroup(formId, groupId);
        return ResponseEntity.noContent().build();
    }

    @PutMapping("/order")
    FormResponse reorder(
        @PathVariable Long formId,
        @Valid @RequestBody FormGroupReorderRequest req
    ) {
        return service.reorderGroups(formId, req);
    }
}
