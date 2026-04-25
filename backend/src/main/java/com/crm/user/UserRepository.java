package com.crm.user;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface UserRepository extends JpaRepository<User, Long> {
    Optional<User> findByTenantIdAndEmail(Long tenantId, String email);
    boolean existsByTenantIdAndEmail(Long tenantId, String email);
}
