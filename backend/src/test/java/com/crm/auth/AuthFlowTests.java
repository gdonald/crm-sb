package com.crm.auth;

import com.crm.IntegrationTestBase;
import tools.jackson.databind.JsonNode;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MvcResult;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class AuthFlowTests extends IntegrationTestBase {

    @Test
    void signupCreatesTenantAndReturnsJwt() throws Exception {
        String body = """
            {"tenantName":"Acme Co","email":"owner@acme.test","password":"hunter2hunter2"}
            """;
        mvc.perform(post("/api/v1/auth/signup")
                .contentType(MediaType.APPLICATION_JSON).content(body))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.token").isNotEmpty())
            .andExpect(jsonPath("$.tenantId").isNumber())
            .andExpect(jsonPath("$.email").value("owner@acme.test"));
    }

    @Test
    void signupRejectsDuplicateTenantName() throws Exception {
        mvc.perform(post("/api/v1/auth/signup")
                .contentType(MediaType.APPLICATION_JSON).content("""
                    {"tenantName":"Dup Co","email":"a@x.test","password":"hunter2hunter2"}
                    """))
            .andExpect(status().isOk());

        mvc.perform(post("/api/v1/auth/signup")
                .contentType(MediaType.APPLICATION_JSON).content("""
                    {"tenantName":"Dup Co","email":"b@x.test","password":"hunter2hunter2"}
                    """))
            .andExpect(status().isConflict());
    }

    @Test
    void signupRejectsDuplicateEmail() throws Exception {
        mvc.perform(post("/api/v1/auth/signup")
                .contentType(MediaType.APPLICATION_JSON).content("""
                    {"tenantName":"First Co","email":"shared@x.test","password":"hunter2hunter2"}
                    """))
            .andExpect(status().isOk());

        mvc.perform(post("/api/v1/auth/signup")
                .contentType(MediaType.APPLICATION_JSON).content("""
                    {"tenantName":"Second Co","email":"shared@x.test","password":"hunter2hunter2"}
                    """))
            .andExpect(status().isConflict());
    }

    @Test
    void signupValidationRejectsBadEmailAndShortPassword() throws Exception {
        String badEmail = """
            {"tenantName":"X","email":"not-an-email","password":"hunter2hunter2"}
            """;
        mvc.perform(post("/api/v1/auth/signup")
                .contentType(MediaType.APPLICATION_JSON).content(badEmail))
            .andExpect(status().isBadRequest());

        String shortPwd = """
            {"tenantName":"X","email":"a@b.test","password":"short"}
            """;
        mvc.perform(post("/api/v1/auth/signup")
                .contentType(MediaType.APPLICATION_JSON).content(shortPwd))
            .andExpect(status().isBadRequest());
    }

    @Test
    void loginReturnsJwtAndRejectsBadPassword() throws Exception {
        String signup = """
            {"tenantName":"Login Co","email":"u@login.test","password":"correctpassword"}
            """;
        mvc.perform(post("/api/v1/auth/signup")
                .contentType(MediaType.APPLICATION_JSON).content(signup))
            .andExpect(status().isOk());

        String good = """
            {"email":"u@login.test","password":"correctpassword"}
            """;
        mvc.perform(post("/api/v1/auth/login")
                .contentType(MediaType.APPLICATION_JSON).content(good))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.token").isNotEmpty());

        String bad = """
            {"email":"u@login.test","password":"wrongpassword"}
            """;
        mvc.perform(post("/api/v1/auth/login")
                .contentType(MediaType.APPLICATION_JSON).content(bad))
            .andExpect(status().isUnauthorized());
    }

    @Test
    void loginRejectsUnknownEmail() throws Exception {
        String body = """
            {"email":"ghost@nope.test","password":"hunter2hunter2"}
            """;
        mvc.perform(post("/api/v1/auth/login")
                .contentType(MediaType.APPLICATION_JSON).content(body))
            .andExpect(status().isUnauthorized());
    }

    @Test
    void meEndpointReturnsAuthenticatedUserAndRequiresToken() throws Exception {
        String signup = """
            {"tenantName":"Me Co","email":"me@me.test","password":"hunter2hunter2"}
            """;
        MvcResult signupResult = mvc.perform(post("/api/v1/auth/signup")
                .contentType(MediaType.APPLICATION_JSON).content(signup))
            .andExpect(status().isOk())
            .andReturn();
        JsonNode auth = json.readTree(signupResult.getResponse().getContentAsString());
        String token = auth.get("token").asString();
        long tenantId = auth.get("tenantId").asLong();
        long userId = auth.get("userId").asLong();

        mvc.perform(get("/api/v1/me").header("Authorization", "Bearer " + token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.userId").value(userId))
            .andExpect(jsonPath("$.tenantId").value(tenantId))
            .andExpect(jsonPath("$.email").value("me@me.test"));

        mvc.perform(get("/api/v1/me"))
            .andExpect(status().isUnauthorized());

        assertThat(token).isNotBlank();
    }
}
