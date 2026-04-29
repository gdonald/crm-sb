package com.crm.formgrouprow;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface FormGroupRowRepository extends JpaRepository<FormGroupRow, Long> {
    Optional<FormGroupRow> findByIdAndFormGroupIdAndTenantId(Long id, Long formGroupId, Long tenantId);
    List<FormGroupRow> findAllByFormGroupIdOrderByPositionAsc(Long formGroupId);
    List<FormGroupRow> findAllByFormGroupIdInOrderByFormGroupIdAscPositionAsc(Collection<Long> formGroupIds);

    @Query("""
        SELECT r FROM FormGroupRow r
        WHERE r.id = :id
          AND r.tenantId = :tenantId
          AND r.formGroupId IN (
              SELECT g.id FROM com.crm.formgroup.FormGroup g
              WHERE g.formId = :formId AND g.tenantId = :tenantId
          )
        """)
    Optional<FormGroupRow> findByIdAndFormIdAndTenantId(
        @Param("id") Long id, @Param("formId") Long formId, @Param("tenantId") Long tenantId
    );
}
