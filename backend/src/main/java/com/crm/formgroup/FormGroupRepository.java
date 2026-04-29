package com.crm.formgroup;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface FormGroupRepository extends JpaRepository<FormGroup, Long> {
    Optional<FormGroup> findByIdAndFormIdAndTenantId(Long id, Long formId, Long tenantId);
    List<FormGroup> findAllByFormIdOrderByPositionAsc(Long formId);
}
