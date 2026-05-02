package com.crm.lead;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface LeadRepository extends JpaRepository<Lead, Long> {

    @EntityGraph(attributePaths = "leadStatus")
    Optional<Lead> findByIdAndTenantId(Long id, Long tenantId);

    @EntityGraph(attributePaths = "leadStatus")
    Page<Lead> findAllByTenantId(Long tenantId, Pageable pageable);

    @EntityGraph(attributePaths = "leadStatus")
    Page<Lead> findAllByTenantIdAndLeadStatusId(Long tenantId, Long leadStatusId, Pageable pageable);

    long deleteByIdAndTenantId(Long id, Long tenantId);
}
