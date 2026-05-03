package com.crm.dealstage;

import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface DealStageRepository extends JpaRepository<DealStage, Long> {
    List<DealStage> findAllByTenantId(Long tenantId, Sort sort);
    Optional<DealStage> findByTenantIdAndName(Long tenantId, String name);
    boolean existsByTenantIdAndName(Long tenantId, String name);
}
