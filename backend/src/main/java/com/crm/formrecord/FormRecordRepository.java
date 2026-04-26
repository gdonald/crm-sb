package com.crm.formrecord;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface FormRecordRepository extends JpaRepository<FormRecord, Long> {
    Optional<FormRecord> findByIdAndTenantId(Long id, Long tenantId);
    Optional<FormRecord> findByIdAndFormIdAndTenantId(Long id, Long formId, Long tenantId);
    Page<FormRecord> findAllByFormIdAndTenantIdOrderByCreatedAtDesc(Long formId, Long tenantId, Pageable pageable);

    @Query("SELECT fr.formId AS formId, COUNT(fr) AS total FROM FormRecord fr WHERE fr.formId IN :ids GROUP BY fr.formId")
    List<FormCount> countByFormIdIn(@Param("ids") List<Long> ids);

    interface FormCount {
        Long getFormId();
        Long getTotal();
    }
}
