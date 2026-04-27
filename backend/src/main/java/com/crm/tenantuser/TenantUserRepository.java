package com.crm.tenantuser;

import com.crm.user.User;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface TenantUserRepository extends JpaRepository<User, Long> {
    Page<User> findAllByTenantId(Long tenantId, Pageable pageable);
    Page<User> findAllByTenantIdAndEmailContainingIgnoreCase(Long tenantId, String emailPart, Pageable pageable);
    Optional<User> findByIdAndTenantId(Long id, Long tenantId);
    boolean existsByEmail(String email);
    boolean existsByEmailAndIdNot(String email, Long id);
}
