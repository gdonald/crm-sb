package com.crm.deal;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface DealContactRepository extends JpaRepository<DealContact, Long> {

    List<DealContact> findAllByTenantIdAndDealId(Long tenantId, Long dealId);

    List<DealContact> findAllByTenantIdAndContactId(Long tenantId, Long contactId);

    @Modifying
    @Query("DELETE FROM DealContact dc WHERE dc.tenantId = :tenantId AND dc.dealId = :dealId")
    int deleteByTenantIdAndDealId(@Param("tenantId") Long tenantId, @Param("dealId") Long dealId);
}
