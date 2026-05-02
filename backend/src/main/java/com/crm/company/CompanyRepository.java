package com.crm.company;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface CompanyRepository extends JpaRepository<Company, Long> {

    Optional<Company> findByIdAndTenantId(Long id, Long tenantId);

    Optional<Company> findByTenantIdAndName(Long tenantId, String name);

    boolean existsByIdAndTenantId(Long id, Long tenantId);

    Page<Company> findAllByTenantId(Long tenantId, Pageable pageable);

    Page<Company> findAllByTenantIdAndNameContainingIgnoreCase(Long tenantId, String namePart, Pageable pageable);

    boolean existsByTenantIdAndName(Long tenantId, String name);

    boolean existsByTenantIdAndNameAndIdNot(Long tenantId, String name, Long id);

    long deleteByIdAndTenantId(Long id, Long tenantId);
}
