package com.crm.auth;

import com.crm.user.User;
import com.crm.user.UserRepository;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;

import static org.springframework.http.HttpStatus.NOT_FOUND;

@RestController
@RequestMapping("/api/v1/me")
class MeController {

    private final CurrentUser currentUser;
    private final UserRepository users;

    MeController(CurrentUser currentUser, UserRepository users) {
        this.currentUser = currentUser;
        this.users = users;
    }

    @GetMapping
    Me get() {
        User u = users.findById(currentUser.userId())
            .orElseThrow(() -> new ResponseStatusException(NOT_FOUND, "user not found"));
        return new Me(
            u.getId(),
            u.getTenantId(),
            u.getEmail(),
            u.getFirstName(),
            u.getLastName(),
            currentUser.roles()
        );
    }

    record Me(Long userId, Long tenantId, String email, String firstName, String lastName, List<String> roles) {}
}
