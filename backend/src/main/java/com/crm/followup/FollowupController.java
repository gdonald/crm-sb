package com.crm.followup;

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
class FollowupController {

    private final FollowupService service;

    FollowupController(FollowupService service) {
        this.service = service;
    }

    @GetMapping("/followups")
    Page<FollowupResponse> list(
        @RequestParam(required = false) Long contactId,
        @PageableDefault(size = 20) Pageable pageable
    ) {
        return service.list(contactId, pageable);
    }

    @GetMapping("/followups/{id}")
    FollowupResponse get(@PathVariable Long id) {
        return service.get(id);
    }

    @PostMapping("/followups")
    ResponseEntity<FollowupResponse> create(@Valid @RequestBody FollowupCreateRequest req) {
        FollowupResponse created = service.create(req);
        URI location = UriComponentsBuilder.fromPath("/api/v1/followups/{id}")
            .buildAndExpand(created.id()).toUri();
        return ResponseEntity.created(location).body(created);
    }

    @PutMapping("/followups/{id}")
    FollowupResponse update(@PathVariable Long id, @Valid @RequestBody FollowupUpdateRequest req) {
        return service.update(id, req);
    }

    @DeleteMapping("/followups/{id}")
    ResponseEntity<Void> delete(@PathVariable Long id) {
        service.delete(id);
        return ResponseEntity.noContent().build();
    }
}
