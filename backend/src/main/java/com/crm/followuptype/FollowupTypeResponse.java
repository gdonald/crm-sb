package com.crm.followuptype;

public record FollowupTypeResponse(Long id, String name) {
    public static FollowupTypeResponse from(FollowupType t) {
        return new FollowupTypeResponse(t.getId(), t.getName());
    }
}
