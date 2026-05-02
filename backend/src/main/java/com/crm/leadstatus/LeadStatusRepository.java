package com.crm.leadstatus;

import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface LeadStatusRepository extends JpaRepository<LeadStatus, Long> {
    List<LeadStatus> findAllByTenantId(Long tenantId, Sort sort);
    Optional<LeadStatus> findByTenantIdAndName(Long tenantId, String name);
    boolean existsByIdAndTenantId(Long id, Long tenantId);
    boolean existsByTenantIdAndName(Long tenantId, String name);
}
