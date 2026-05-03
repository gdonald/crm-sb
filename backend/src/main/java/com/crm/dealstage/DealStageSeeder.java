package com.crm.dealstage;

import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Component
public class DealStageSeeder {

    public record Stage(String name, int position, boolean closed) {}

    public static final List<Stage> DEFAULT_STAGES = List.of(
        new Stage("Discovery", 0, false),
        new Stage("Proposal", 1, false),
        new Stage("Negotiation", 2, false),
        new Stage("Closed Won", 3, true),
        new Stage("Closed Lost", 4, true)
    );

    private final DealStageRepository repo;

    DealStageSeeder(DealStageRepository repo) {
        this.repo = repo;
    }

    @Transactional
    public void seedDefaults(Long tenantId) {
        for (Stage s : DEFAULT_STAGES) {
            if (!repo.existsByTenantIdAndName(tenantId, s.name())) {
                repo.save(new DealStage(tenantId, s.name(), s.position(), s.closed()));
            }
        }
    }
}
