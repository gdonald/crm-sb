package com.crm.auth;

import com.crm.TestcontainersConfiguration;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@Import(TestcontainersConfiguration.class)
@SpringBootTest
@AutoConfigureMockMvc
class AuthFlowTests {

    @Autowired MockMvc mockMvc;
    @Autowired ObjectMapper json;

    @Test
    void signupCreatesTenantAndReturnsJwt() throws Exception {
        String body = """
            {"tenantName":"Acme Co","email":"owner@acme.test","password":"hunter2hunter2"}
            """;
        mockMvc.perform(post("/api/v1/auth/signup")
                .contentType(MediaType.APPLICATION_JSON).content(body))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.token").isNotEmpty())
            .andExpect(jsonPath("$.tenantSlug").value("acme-co"))
            .andExpect(jsonPath("$.email").value("owner@acme.test"))
            .andExpect(jsonPath("$.role").value("OWNER"));
    }

    @Test
    void signupRejectsDuplicateTenantSlug() throws Exception {
        String body = """
            {"tenantName":"Dup Co","email":"a@x.test","password":"hunter2hunter2"}
            """;
        mockMvc.perform(post("/api/v1/auth/signup")
                .contentType(MediaType.APPLICATION_JSON).content(body))
            .andExpect(status().isOk());

        mockMvc.perform(post("/api/v1/auth/signup")
                .contentType(MediaType.APPLICATION_JSON).content(body.replace("a@x.test", "b@x.test")))
            .andExpect(status().isConflict());
    }

    @Test
    void signupValidationRejectsBadEmailAndShortPassword() throws Exception {
        String badEmail = """
            {"tenantName":"X","email":"not-an-email","password":"hunter2hunter2"}
            """;
        mockMvc.perform(post("/api/v1/auth/signup")
                .contentType(MediaType.APPLICATION_JSON).content(badEmail))
            .andExpect(status().isBadRequest());

        String shortPwd = """
            {"tenantName":"X","email":"a@b.test","password":"short"}
            """;
        mockMvc.perform(post("/api/v1/auth/signup")
                .contentType(MediaType.APPLICATION_JSON).content(shortPwd))
            .andExpect(status().isBadRequest());
    }

    @Test
    void loginReturnsJwtAndRejectsBadPassword() throws Exception {
        String signup = """
            {"tenantName":"Login Co","email":"u@login.test","password":"correctpassword"}
            """;
        mockMvc.perform(post("/api/v1/auth/signup")
                .contentType(MediaType.APPLICATION_JSON).content(signup))
            .andExpect(status().isOk());

        String good = """
            {"tenantSlug":"login-co","email":"u@login.test","password":"correctpassword"}
            """;
        mockMvc.perform(post("/api/v1/auth/login")
                .contentType(MediaType.APPLICATION_JSON).content(good))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.token").isNotEmpty());

        String bad = """
            {"tenantSlug":"login-co","email":"u@login.test","password":"wrongpassword"}
            """;
        mockMvc.perform(post("/api/v1/auth/login")
                .contentType(MediaType.APPLICATION_JSON).content(bad))
            .andExpect(status().isUnauthorized());
    }

    @Test
    void meEndpointReturnsAuthenticatedUserAndRequiresToken() throws Exception {
        String signup = """
            {"tenantName":"Me Co","email":"me@me.test","password":"hunter2hunter2"}
            """;
        MvcResult signupResult = mockMvc.perform(post("/api/v1/auth/signup")
                .contentType(MediaType.APPLICATION_JSON).content(signup))
            .andExpect(status().isOk())
            .andReturn();
        JsonNode auth = json.readTree(signupResult.getResponse().getContentAsString());
        String token = auth.get("token").asString();
        long tenantId = auth.get("tenantId").asLong();
        long userId = auth.get("userId").asLong();

        mockMvc.perform(get("/api/v1/me").header("Authorization", "Bearer " + token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.userId").value(userId))
            .andExpect(jsonPath("$.tenantId").value(tenantId))
            .andExpect(jsonPath("$.email").value("me@me.test"))
            .andExpect(jsonPath("$.role").value("OWNER"));

        mockMvc.perform(get("/api/v1/me"))
            .andExpect(status().isUnauthorized());

        assertThat(token).isNotBlank();
    }
}
