package com.crm.contact;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Optional;

public interface ContactRepository extends JpaRepository<Contact, Long> {

    Optional<Contact> findByIdAndTenantId(Long id, Long tenantId);

    Page<Contact> findAllByTenantId(Long tenantId, Pageable pageable);

    Page<Contact> findAllByTenantIdAndCompanyId(Long tenantId, Long companyId, Pageable pageable);

    @Query("""
        SELECT c FROM Contact c
        WHERE c.tenantId = :tenantId
          AND (LOWER(c.firstName) LIKE LOWER(CONCAT('%', :q, '%'))
               OR LOWER(COALESCE(c.lastName, '')) LIKE LOWER(CONCAT('%', :q, '%'))
               OR LOWER(COALESCE(c.email, '')) LIKE LOWER(CONCAT('%', :q, '%')))
        """)
    Page<Contact> searchByTenantId(@Param("tenantId") Long tenantId, @Param("q") String q, Pageable pageable);

    long deleteByIdAndTenantId(Long id, Long tenantId);

    boolean existsByTenantIdAndLeadId(Long tenantId, Long leadId);
}
