package com.crm.auth;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/v1/me")
class MeController {

    private final CurrentUser currentUser;

    MeController(CurrentUser currentUser) {
        this.currentUser = currentUser;
    }

    @GetMapping
    Me get() {
        return new Me(
            currentUser.userId(),
            currentUser.tenantId(),
            currentUser.email(),
            currentUser.roles()
        );
    }

    record Me(Long userId, Long tenantId, String email, List<String> roles) {}
}
