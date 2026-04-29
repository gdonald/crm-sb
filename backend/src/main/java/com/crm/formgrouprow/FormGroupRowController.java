package com.crm.formgrouprow;

import com.crm.form.FormResponse;
import com.crm.form.FormService;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/forms/{formId}/groups/{groupId}/rows")
class FormGroupRowController {

    private final FormService service;

    FormGroupRowController(FormService service) {
        this.service = service;
    }

    @PostMapping
    ResponseEntity<FormResponse.RowResponse> create(
        @PathVariable Long formId,
        @PathVariable Long groupId
    ) {
        return ResponseEntity.status(201).body(service.addRow(formId, groupId));
    }

    @DeleteMapping("/{rowId}")
    ResponseEntity<Void> delete(
        @PathVariable Long formId,
        @PathVariable Long groupId,
        @PathVariable Long rowId
    ) {
        service.deleteRow(formId, groupId, rowId);
        return ResponseEntity.noContent().build();
    }

    @PutMapping("/order")
    FormResponse.GroupResponse reorder(
        @PathVariable Long formId,
        @PathVariable Long groupId,
        @Valid @RequestBody FormGroupRowReorderRequest req
    ) {
        return service.reorderRows(formId, groupId, req);
    }
}
