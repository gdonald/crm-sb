package com.crm.leadstatus;

import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Component
public class LeadStatusSeeder {

    public static final List<String> DEFAULT_NAMES = List.of(
        "new", "contacted", "qualified", "unqualified", "converted", "lost"
    );

    private final LeadStatusRepository repo;

    LeadStatusSeeder(LeadStatusRepository repo) {
        this.repo = repo;
    }

    @Transactional
    public void seedDefaults(Long tenantId) {
        for (String name : DEFAULT_NAMES) {
            if (!repo.existsByTenantIdAndName(tenantId, name)) {
                repo.save(new LeadStatus(tenantId, name));
            }
        }
    }
}
