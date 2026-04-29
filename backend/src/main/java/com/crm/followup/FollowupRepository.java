package com.crm.followup;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface FollowupRepository extends JpaRepository<Followup, Long> {

    Optional<Followup> findByIdAndTenantIdAndUserId(Long id, Long tenantId, Long userId);

    Page<Followup> findAllByTenantIdAndUserId(Long tenantId, Long userId, Pageable pageable);

    Page<Followup> findAllByTenantIdAndUserIdAndContactId(
        Long tenantId, Long userId, Long contactId, Pageable pageable);

    long deleteByIdAndTenantIdAndUserId(Long id, Long tenantId, Long userId);
}
