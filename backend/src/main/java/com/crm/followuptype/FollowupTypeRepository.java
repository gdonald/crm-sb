package com.crm.followuptype;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface FollowupTypeRepository extends JpaRepository<FollowupType, Long> {
    Optional<FollowupType> findByName(String name);
    boolean existsByName(String name);
}
