package com.crm.tenant;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

public interface TenantWithCountsRepository extends JpaRepository<TenantWithCounts, Long> {
    Page<TenantWithCounts> findAllByNameContainingIgnoreCase(String namePart, Pageable pageable);
}
