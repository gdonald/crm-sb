package com.crm.contact;

import jakarta.validation.Valid;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.util.UriComponentsBuilder;

import java.net.URI;

@RestController
@RequestMapping("/api/v1")
class ContactController {

    private final ContactService service;

    ContactController(ContactService service) {
        this.service = service;
    }

    @GetMapping("/contacts")
    Page<ContactResponse> listForTenant(
        @RequestParam(required = false) String q,
        @RequestParam(required = false) Long companyId,
        @PageableDefault(size = 20) Pageable pageable
    ) {
        return service.listForTenant(q, companyId, pageable);
    }

    @GetMapping("/contacts/{id}")
    ContactResponse get(@PathVariable Long id) {
        return service.get(id);
    }

    @PutMapping("/contacts/{id}")
    ContactResponse update(@PathVariable Long id, @Valid @RequestBody ContactUpdateRequest req) {
        return service.update(id, req);
    }

    @DeleteMapping("/contacts/{id}")
    ResponseEntity<Void> delete(@PathVariable Long id) {
        service.delete(id);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/companies/{companyId}/contacts")
    Page<ContactResponse> listForCompany(
        @PathVariable Long companyId,
        @PageableDefault(size = 20) Pageable pageable
    ) {
        return service.listForCompany(companyId, pageable);
    }

    @PostMapping("/companies/{companyId}/contacts")
    ResponseEntity<ContactResponse> create(
        @PathVariable Long companyId,
        @Valid @RequestBody ContactCreateRequest req
    ) {
        ContactResponse created = service.create(companyId, req);
        URI location = UriComponentsBuilder.fromPath("/api/v1/contacts/{id}")
            .buildAndExpand(created.id()).toUri();
        return ResponseEntity.created(location).body(created);
    }
}
