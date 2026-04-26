package com.crm.formfieldrecord;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface FormFieldRecordRepository extends JpaRepository<FormFieldRecord, Long> {
    Optional<FormFieldRecord> findByIdAndTenantId(Long id, Long tenantId);
    List<FormFieldRecord> findAllByFormRecordId(Long formRecordId);
}
