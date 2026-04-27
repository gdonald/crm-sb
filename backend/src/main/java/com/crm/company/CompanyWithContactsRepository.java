package com.crm.company;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface CompanyWithContactsRepository extends JpaRepository<CompanyWithContacts, Long> {

    Optional<CompanyWithContacts> findByIdAndTenantId(Long id, Long tenantId);

    Page<CompanyWithContacts> findAllByTenantId(Long tenantId, Pageable pageable);

    Page<CompanyWithContacts> findAllByTenantIdAndNameContainingIgnoreCase(Long tenantId, String namePart, Pageable pageable);
}
