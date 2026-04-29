package com.crm.formfield;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface FormFieldRepository extends JpaRepository<FormField, Long> {
    Optional<FormField> findByIdAndTenantId(Long id, Long tenantId);
    List<FormField> findAllByFormGroupRowIdOrderByPositionAsc(Long formGroupRowId);
    List<FormField> findAllByFormGroupRowIdInOrderByFormGroupRowIdAscPositionAsc(Collection<Long> formGroupRowIds);

    @Query("""
        SELECT f FROM FormField f
        WHERE f.id = :id
          AND f.tenantId = :tenantId
          AND f.formGroupRowId IN (
              SELECT r.id FROM com.crm.formgrouprow.FormGroupRow r
              WHERE r.tenantId = :tenantId
                AND r.formGroupId IN (
                    SELECT g.id FROM com.crm.formgroup.FormGroup g
                    WHERE g.formId = :formId AND g.tenantId = :tenantId
                )
          )
        """)
    Optional<FormField> findByIdAndFormIdAndTenantId(
        @Param("id") Long id, @Param("formId") Long formId, @Param("tenantId") Long tenantId
    );
}
