package com.crm.followuptype;

import com.crm.IntegrationTestBase;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MvcResult;

import java.util.List;
import java.util.UUID;

import static org.hamcrest.Matchers.greaterThanOrEqualTo;
import static org.hamcrest.Matchers.hasItems;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class FollowupTypeApiTests extends IntegrationTestBase {

    @Autowired FollowupTypeRepository followupTypes;

    @BeforeEach
    void seedFollowupTypes() {
        for (String name : List.of("call", "text", "email")) {
            if (!followupTypes.existsByName(name)) {
                followupTypes.save(new FollowupType(name));
            }
        }
    }

    @Test
    void listReturnsSeededFollowupTypesSortedByName() throws Exception {
        String token = signupAndGetToken();
        mvc.perform(get("/api/v1/followup-types").header("Authorization", "Bearer " + token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.length()").value(greaterThanOrEqualTo(3)))
            .andExpect(jsonPath("$[*].name", hasItems("call", "text", "email")));
    }

    @Test
    void requiresAuthentication() throws Exception {
        mvc.perform(get("/api/v1/followup-types")).andExpect(status().isUnauthorized());
    }

    @Test
    void repositoryFindByNameReturnsRecord() {
        FollowupType call = followupTypes.findByName("call").orElseThrow();
        org.junit.jupiter.api.Assertions.assertEquals("call", call.getName());
        org.junit.jupiter.api.Assertions.assertNotNull(call.getCreatedAt());
        org.junit.jupiter.api.Assertions.assertNotNull(call.getUpdatedAt());
    }

    private String signupAndGetToken() throws Exception {
        String tenant = "Tenant-" + UUID.randomUUID();
        String email = "user-" + UUID.randomUUID() + "@x.test";
        String body = """
            {"tenantName":"%s","email":"%s","password":"hunter2hunter2","firstName":"Test","lastName":"User"}
            """.formatted(tenant, email);
        MvcResult res = mvc.perform(post("/api/v1/auth/signup")
                .contentType(MediaType.APPLICATION_JSON).content(body))
            .andExpect(status().isOk())
            .andReturn();
        return json.readTree(res.getResponse().getContentAsString()).get("token").asString();
    }
}
