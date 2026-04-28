package com.crm.formfieldoption;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface FormFieldOptionRepository extends JpaRepository<FormFieldOption, Long> {
    Optional<FormFieldOption> findByIdAndTenantId(Long id, Long tenantId);
    Optional<FormFieldOption> findByIdAndFormFieldIdAndTenantId(Long id, Long formFieldId, Long tenantId);
    List<FormFieldOption> findAllByFormFieldIdOrderByPositionAsc(Long formFieldId);
    List<FormFieldOption> findAllByFormFieldIdInOrderByFormFieldIdAscPositionAsc(Collection<Long> formFieldIds);
}
