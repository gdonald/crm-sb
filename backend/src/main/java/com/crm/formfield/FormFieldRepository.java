package com.crm.formfield;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface FormFieldRepository extends JpaRepository<FormField, Long> {
    Optional<FormField> findByIdAndTenantId(Long id, Long tenantId);
    List<FormField> findAllByFormIdOrderByPositionAsc(Long formId);
}
