package com.crm.formrecord;

import jakarta.validation.Valid;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.util.UriComponentsBuilder;

import java.net.URI;

@RestController
@RequestMapping("/api/v1/forms/{formId}/records")
class FormRecordController {

    private final FormRecordService service;

    FormRecordController(FormRecordService service) {
        this.service = service;
    }

    @GetMapping
    Page<FormRecordResponse> list(
        @PathVariable Long formId,
        @PageableDefault(size = 20) Pageable pageable
    ) {
        return service.list(formId, pageable);
    }

    @GetMapping("/{recordId}")
    FormRecordResponse get(@PathVariable Long formId, @PathVariable Long recordId) {
        return service.get(formId, recordId);
    }

    @PostMapping
    ResponseEntity<FormRecordResponse> create(
        @PathVariable Long formId,
        @Valid @RequestBody FormRecordCreateRequest req
    ) {
        FormRecordResponse created = service.create(formId, req);
        URI location = UriComponentsBuilder.fromPath("/api/v1/forms/{formId}/records/{id}")
            .buildAndExpand(formId, created.id()).toUri();
        return ResponseEntity.created(location).body(created);
    }
}
