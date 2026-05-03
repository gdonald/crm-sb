package com.crm.dealstage;

public record DealStageResponse(Long id, String name, int position, boolean closed) {
    public static DealStageResponse from(DealStage s) {
        return new DealStageResponse(s.getId(), s.getName(), s.getPosition(), s.isClosed());
    }
}
