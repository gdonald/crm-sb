package com.crm.field;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface FieldRepository extends JpaRepository<Field, Long> {
    Optional<Field> findByUuid(String uuid);
    Optional<Field> findByIdAndTenantId(Long id, Long tenantId);
}
