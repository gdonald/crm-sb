package com.crm.user;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface UserRepository extends JpaRepository<User, Long> {
    Optional<User> findByEmail(String email);
    boolean existsByEmail(String email);
    boolean existsByEmailAndIdNot(String email, Long id);

    Page<User> findAllByEmailContainingIgnoreCase(String emailPart, Pageable pageable);
    Page<User> findAllByTenantId(Long tenantId, Pageable pageable);
    Page<User> findAllByTenantIdAndEmailContainingIgnoreCase(Long tenantId, String emailPart, Pageable pageable);
}
