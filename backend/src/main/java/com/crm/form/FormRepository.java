package com.crm.form;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface FormRepository extends JpaRepository<Form, Long> {
    Optional<Form> findByUuid(String uuid);
    Optional<Form> findByIdAndTenantId(Long id, Long tenantId);
    Page<Form> findAllByTenantId(Long tenantId, Pageable pageable);
    boolean existsByTenantIdAndName(Long tenantId, String name);
    long deleteByIdAndTenantId(Long id, Long tenantId);
}
