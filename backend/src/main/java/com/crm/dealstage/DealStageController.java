package com.crm.dealstage;

import com.crm.auth.CurrentUser;
import org.springframework.data.domain.Sort;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/v1/deal-stages")
class DealStageController {

    private final DealStageRepository repo;
    private final CurrentUser currentUser;

    DealStageController(DealStageRepository repo, CurrentUser currentUser) {
        this.repo = repo;
        this.currentUser = currentUser;
    }

    @GetMapping
    List<DealStageResponse> list() {
        return repo.findAllByTenantId(currentUser.tenantId(), Sort.by("position")).stream()
            .map(DealStageResponse::from).toList();
    }
}
