package com.crm.deal;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface DealRepository extends JpaRepository<Deal, Long> {

    @EntityGraph(attributePaths = "dealStage")
    Optional<Deal> findByIdAndTenantId(Long id, Long tenantId);

    @EntityGraph(attributePaths = "dealStage")
    Page<Deal> findAllByTenantIdAndArchivedAtIsNull(Long tenantId, Pageable pageable);

    @EntityGraph(attributePaths = "dealStage")
    Page<Deal> findAllByTenantIdAndArchivedAtIsNotNull(Long tenantId, Pageable pageable);

    @EntityGraph(attributePaths = "dealStage")
    List<Deal> findAllByTenantIdAndArchivedAtIsNullOrderByDealStageIdAscPositionAsc(Long tenantId);

    @EntityGraph(attributePaths = "dealStage")
    List<Deal> findAllByTenantIdAndCompanyIdAndArchivedAtIsNull(Long tenantId, Long companyId);

    long deleteByIdAndTenantId(Long id, Long tenantId);

    boolean existsByTenantIdAndCompanyId(Long tenantId, Long companyId);

    boolean existsByTenantIdAndOwnerId(Long tenantId, Long ownerId);

    boolean existsByTenantIdAndDealStageId(Long tenantId, Long dealStageId);
}
