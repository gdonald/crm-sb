package com.crm.deal;

import jakarta.validation.Valid;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.util.UriComponentsBuilder;

import java.net.URI;
import java.util.List;

@RestController
@RequestMapping("/api/v1")
class DealController {

    private final DealService service;

    DealController(DealService service) {
        this.service = service;
    }

    @GetMapping("/deals")
    Page<DealResponse> list(
        @RequestParam(defaultValue = "false") boolean archived,
        @PageableDefault(size = 20) Pageable pageable
    ) {
        return service.list(archived, pageable);
    }

    @GetMapping("/deals/board")
    List<DealResponse> board() {
        return service.board();
    }

    @GetMapping("/deals/{id}")
    DealResponse get(@PathVariable Long id) {
        return service.get(id);
    }

    @PostMapping("/deals")
    ResponseEntity<DealResponse> create(@Valid @RequestBody DealCreateRequest req) {
        DealResponse created = service.create(req);
        URI location = UriComponentsBuilder.fromPath("/api/v1/deals/{id}")
            .buildAndExpand(created.id()).toUri();
        return ResponseEntity.created(location).body(created);
    }

    @PutMapping("/deals/{id}")
    DealResponse update(@PathVariable Long id, @Valid @RequestBody DealUpdateRequest req) {
        return service.update(id, req);
    }

    @PatchMapping("/deals/{id}/move")
    DealResponse move(@PathVariable Long id, @Valid @RequestBody DealMoveRequest req) {
        return service.move(id, req);
    }

    @PostMapping("/deals/{id}/archive")
    DealResponse archive(@PathVariable Long id) {
        return service.archive(id);
    }

    @PostMapping("/deals/{id}/unarchive")
    DealResponse unarchive(@PathVariable Long id) {
        return service.unarchive(id);
    }

    @DeleteMapping("/deals/{id}")
    ResponseEntity<Void> delete(@PathVariable Long id) {
        service.delete(id);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/companies/{companyId}/deals")
    List<DealResponse> listForCompany(@PathVariable Long companyId) {
        return service.listForCompany(companyId);
    }

    @GetMapping("/contacts/{contactId}/deals")
    List<DealResponse> listForContact(@PathVariable Long contactId) {
        return service.listForContact(contactId);
    }
}
