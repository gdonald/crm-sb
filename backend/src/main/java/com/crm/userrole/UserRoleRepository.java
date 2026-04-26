package com.crm.userrole;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface UserRoleRepository extends JpaRepository<UserRole, Long> {
    List<UserRole> findAllByUserId(Long userId);
    List<UserRole> findAllByTenantIdAndUserId(Long tenantId, Long userId);
    boolean existsByTenantIdAndUserIdAndRoleId(Long tenantId, Long userId, Long roleId);
}
