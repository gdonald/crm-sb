package com.crm.fieldtype;

import org.springframework.data.domain.Sort;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/v1/field-types")
class FieldTypeController {

    private final FieldTypeRepository repo;

    FieldTypeController(FieldTypeRepository repo) {
        this.repo = repo;
    }

    @GetMapping
    List<FieldTypeResponse> list() {
        return repo.findAll(Sort.by("name")).stream().map(FieldTypeResponse::from).toList();
    }
}
