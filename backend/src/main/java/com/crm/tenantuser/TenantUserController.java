package com.crm.tenantuser;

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
@RequestMapping("/api/v1/tenant/users")
class TenantUserController {

    private final TenantUserService service;

    TenantUserController(TenantUserService service) {
        this.service = service;
    }

    @GetMapping
    Page<TenantUserResponse> list(
        @RequestParam(required = false) String q,
        @PageableDefault(size = 20) Pageable pageable
    ) {
        return service.list(q, pageable);
    }

    @GetMapping("/{id}")
    TenantUserResponse get(@PathVariable Long id) {
        return service.get(id);
    }

    @PostMapping
    ResponseEntity<TenantUserResponse> create(@Valid @RequestBody TenantUserCreateRequest req) {
        TenantUserResponse created = service.create(req);
        URI location = UriComponentsBuilder.fromPath("/api/v1/tenant/users/{id}")
            .buildAndExpand(created.id()).toUri();
        return ResponseEntity.created(location).body(created);
    }

    @PutMapping("/{id}")
    TenantUserResponse update(@PathVariable Long id, @Valid @RequestBody TenantUserUpdateRequest req) {
        return service.update(id, req);
    }

    @DeleteMapping("/{id}")
    ResponseEntity<Void> delete(@PathVariable Long id) {
        service.delete(id);
        return ResponseEntity.noContent().build();
    }
}
