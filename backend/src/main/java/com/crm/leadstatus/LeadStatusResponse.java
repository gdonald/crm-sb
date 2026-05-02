package com.crm.leadstatus;

public record LeadStatusResponse(Long id, String name) {
    public static LeadStatusResponse from(LeadStatus s) {
        return new LeadStatusResponse(s.getId(), s.getName());
    }
}
