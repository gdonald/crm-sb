package com.crm.leadstatus;

import com.crm.auth.CurrentUser;
import org.springframework.data.domain.Sort;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/v1/lead-statuses")
class LeadStatusController {

    private final LeadStatusRepository repo;
    private final CurrentUser currentUser;

    LeadStatusController(LeadStatusRepository repo, CurrentUser currentUser) {
        this.repo = repo;
        this.currentUser = currentUser;
    }

    @GetMapping
    List<LeadStatusResponse> list() {
        return repo.findAllByTenantId(currentUser.tenantId(), Sort.by("name")).stream()
            .map(LeadStatusResponse::from).toList();
    }
}
