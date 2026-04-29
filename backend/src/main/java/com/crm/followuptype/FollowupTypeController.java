package com.crm.followuptype;

import org.springframework.data.domain.Sort;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/v1/followup-types")
class FollowupTypeController {

    private final FollowupTypeRepository repo;

    FollowupTypeController(FollowupTypeRepository repo) {
        this.repo = repo;
    }

    @GetMapping
    List<FollowupTypeResponse> list() {
        return repo.findAll(Sort.by("name")).stream().map(FollowupTypeResponse::from).toList();
    }
}
