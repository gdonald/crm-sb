package com.crm.lead;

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
class LeadController {

    private final LeadService service;

    LeadController(LeadService service) {
        this.service = service;
    }

    @GetMapping("/leads")
    Page<LeadResponse> list(
        @RequestParam(required = false) Long leadStatusId,
        @PageableDefault(size = 20) Pageable pageable
    ) {
        return service.list(leadStatusId, pageable);
    }

    @GetMapping("/leads/{id}")
    LeadResponse get(@PathVariable Long id) {
        return service.get(id);
    }

    @PostMapping("/leads")
    ResponseEntity<LeadResponse> create(@Valid @RequestBody LeadCreateRequest req) {
        LeadResponse created = service.create(req);
        URI location = UriComponentsBuilder.fromPath("/api/v1/leads/{id}")
            .buildAndExpand(created.id()).toUri();
        return ResponseEntity.created(location).body(created);
    }

    @PutMapping("/leads/{id}")
    LeadResponse update(@PathVariable Long id, @Valid @RequestBody LeadUpdateRequest req) {
        return service.update(id, req);
    }

    @DeleteMapping("/leads/{id}")
    ResponseEntity<Void> delete(@PathVariable Long id) {
        service.delete(id);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/leads/{id}/convert")
    LeadConvertResponse convert(@PathVariable Long id) {
        return service.convert(id);
    }
}
