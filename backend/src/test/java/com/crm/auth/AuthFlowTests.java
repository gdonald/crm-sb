package com.crm.auth;

import com.crm.IntegrationTestBase;
import com.crm.role.Role;
import com.crm.role.RoleRepository;
import com.crm.user.User;
import com.crm.user.UserRepository;
import com.crm.userrole.UserRole;
import com.crm.userrole.UserRoleRepository;
import tools.jackson.databind.JsonNode;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MvcResult;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class AuthFlowTests extends IntegrationTestBase {

    @Autowired private RoleRepository roleRepository;
    @Autowired private UserRepository userRepository;
    @Autowired private UserRoleRepository userRoleRepository;

    @Test
    void signupCreatesTenantAndReturnsJwt() throws Exception {
        String body = """
            {"tenantName":"Acme Co","email":"owner@acme.test","password":"hunter2hunter2","firstName":"Ada","lastName":"Lovelace"}
            """;
        mvc.perform(post("/api/v1/auth/signup")
                .contentType(MediaType.APPLICATION_JSON).content(body))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.token").isNotEmpty())
            .andExpect(jsonPath("$.tenantId").isNumber())
            .andExpect(jsonPath("$.email").value("owner@acme.test"))
            .andExpect(jsonPath("$.firstName").value("Ada"))
            .andExpect(jsonPath("$.lastName").value("Lovelace"))
            .andExpect(jsonPath("$.roles").isArray())
            .andExpect(jsonPath("$.roles.length()").value(0));
    }

    @Test
    void signupRejectsBlankFirstOrLastName() throws Exception {
        mvc.perform(post("/api/v1/auth/signup")
                .contentType(MediaType.APPLICATION_JSON).content("""
                    {"tenantName":"NoFirst Co","email":"nf@x.test","password":"hunter2hunter2","firstName":"","lastName":"Doe"}
                    """))
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.errors.firstName").exists());

        mvc.perform(post("/api/v1/auth/signup")
                .contentType(MediaType.APPLICATION_JSON).content("""
                    {"tenantName":"NoLast Co","email":"nl@x.test","password":"hunter2hunter2","firstName":"Ada","lastName":""}
                    """))
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.errors.lastName").exists());
    }

    @Test
    void signupRejectsDuplicateTenantName() throws Exception {
        mvc.perform(post("/api/v1/auth/signup")
                .contentType(MediaType.APPLICATION_JSON).content("""
                    {"tenantName":"Dup Co","email":"a@x.test","password":"hunter2hunter2","firstName":"Test","lastName":"User"}
                    """))
            .andExpect(status().isOk());

        mvc.perform(post("/api/v1/auth/signup")
                .contentType(MediaType.APPLICATION_JSON).content("""
                    {"tenantName":"Dup Co","email":"b@x.test","password":"hunter2hunter2","firstName":"Test","lastName":"User"}
                    """))
            .andExpect(status().isConflict());
    }

    @Test
    void signupRejectsDuplicateEmail() throws Exception {
        mvc.perform(post("/api/v1/auth/signup")
                .contentType(MediaType.APPLICATION_JSON).content("""
                    {"tenantName":"First Co","email":"shared@x.test","password":"hunter2hunter2","firstName":"Test","lastName":"User"}
                    """))
            .andExpect(status().isOk());

        mvc.perform(post("/api/v1/auth/signup")
                .contentType(MediaType.APPLICATION_JSON).content("""
                    {"tenantName":"Second Co","email":"shared@x.test","password":"hunter2hunter2","firstName":"Test","lastName":"User"}
                    """))
            .andExpect(status().isConflict());
    }

    @Test
    void signupValidationRejectsBadEmailAndShortPassword() throws Exception {
        String badEmail = """
            {"tenantName":"X","email":"not-an-email","password":"hunter2hunter2","firstName":"Test","lastName":"User"}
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
            {"tenantName":"Login Co","email":"u@login.test","password":"correctpassword","firstName":"Test","lastName":"User"}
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
            .andExpect(status().isUnauthorized())
            .andExpect(jsonPath("$.title").value("Unauthorized"))
            .andExpect(jsonPath("$.status").value(401))
            .andExpect(jsonPath("$.detail").value("Invalid credentials"));
    }

    @Test
    void signupValidationErrorReturnsProblemDetailWithFieldErrors() throws Exception {
        String body = """
            {"tenantName":"","email":"not-an-email","password":"short"}
            """;
        mvc.perform(post("/api/v1/auth/signup")
                .contentType(MediaType.APPLICATION_JSON).content(body))
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.title").value("Bad Request"))
            .andExpect(jsonPath("$.status").value(400))
            .andExpect(jsonPath("$.detail").value("Validation failed"))
            .andExpect(jsonPath("$.errors.email").exists())
            .andExpect(jsonPath("$.errors.tenantName").exists())
            .andExpect(jsonPath("$.errors.password").exists());
    }

    @Test
    void loginRejectsUnknownEmail() throws Exception {
        String body = """
            {"email":"ghost@nope.test","password":"hunter2hunter2","firstName":"Test","lastName":"User"}
            """;
        mvc.perform(post("/api/v1/auth/login")
                .contentType(MediaType.APPLICATION_JSON).content(body))
            .andExpect(status().isUnauthorized());
    }

    @Test
    void meEndpointReturnsAuthenticatedUserAndRequiresToken() throws Exception {
        String signup = """
            {"tenantName":"Me Co","email":"me@me.test","password":"hunter2hunter2","firstName":"Test","lastName":"User"}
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
            .andExpect(jsonPath("$.email").value("me@me.test"))
            .andExpect(jsonPath("$.firstName").value("Test"))
            .andExpect(jsonPath("$.lastName").value("User"))
            .andExpect(jsonPath("$.roles").isArray());

        mvc.perform(get("/api/v1/me"))
            .andExpect(status().isUnauthorized());

        assertThat(token).isNotBlank();
    }

    @Test
    void meReturns404WhenAuthenticatedUserNoLongerExists() throws Exception {
        String signup = """
            {"tenantName":"Ghost Co","email":"ghost-me@me.test","password":"hunter2hunter2","firstName":"Test","lastName":"User"}
            """;
        MvcResult signupResult = mvc.perform(post("/api/v1/auth/signup")
                .contentType(MediaType.APPLICATION_JSON).content(signup))
            .andExpect(status().isOk())
            .andReturn();
        JsonNode auth = json.readTree(signupResult.getResponse().getContentAsString());
        String token = auth.get("token").asString();
        long userId = auth.get("userId").asLong();
        userRepository.deleteById(userId);

        mvc.perform(get("/api/v1/me").header("Authorization", "Bearer " + token))
            .andExpect(status().isNotFound());
    }

    @Test
    void loginIncludesAssignedRoleNames() throws Exception {
        String signup = """
            {"tenantName":"Roled Co","email":"admin@role.test","password":"hunter2hunter2","firstName":"Test","lastName":"User"}
            """;
        MvcResult signupResult = mvc.perform(post("/api/v1/auth/signup")
                .contentType(MediaType.APPLICATION_JSON).content(signup))
            .andExpect(status().isOk())
            .andReturn();
        JsonNode auth = json.readTree(signupResult.getResponse().getContentAsString());
        long tenantId = auth.get("tenantId").asLong();
        long userId = auth.get("userId").asLong();

        Role admin = roleRepository.save(new Role("Admin"));
        userRoleRepository.save(new UserRole(tenantId, userId, admin.getId()));

        String login = """
            {"email":"admin@role.test","password":"hunter2hunter2","firstName":"Test","lastName":"User"}
            """;
        MvcResult loginResult = mvc.perform(post("/api/v1/auth/login")
                .contentType(MediaType.APPLICATION_JSON).content(login))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.roles[0]").value("Admin"))
            .andReturn();

        String token = json.readTree(loginResult.getResponse().getContentAsString()).get("token").asString();
        mvc.perform(get("/api/v1/me").header("Authorization", "Bearer " + token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.roles[0]").value("Admin"));

        User user = userRepository.findById(userId).orElseThrow();
        assertThat(user.getEmail()).isEqualTo("admin@role.test");
    }
}
