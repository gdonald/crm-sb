package com.crm.tenantuser;

import com.crm.IntegrationTestBase;
import com.crm.role.Role;
import com.crm.role.RoleRepository;
import com.crm.user.UserRepository;
import com.crm.userrole.UserRole;
import com.crm.userrole.UserRoleRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import tools.jackson.databind.JsonNode;

import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.greaterThanOrEqualTo;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.startsWith;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class TenantUserCrudTests extends IntegrationTestBase {

    @Autowired RoleRepository roles;
    @Autowired UserRoleRepository userRoles;
    @Autowired UserRepository users;
    @Autowired PasswordEncoder passwords;

    @Test
    void createListGetUpdateDelete_roundTrip() throws Exception {
        Session admin = signupAndGrant("Admin");

        MvcResult created = mvc.perform(authed(post("/api/v1/tenant/users"), admin.token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"email":"alpha@tu.test","password":"hunter2hunter2","firstName":"Alpha","lastName":"Tu"}
                    """))
            .andExpect(status().isCreated())
            .andExpect(header().string("Location", startsWith("/api/v1/tenant/users/")))
            .andExpect(jsonPath("$.id").isNumber())
            .andExpect(jsonPath("$.email").value("alpha@tu.test"))
            .andExpect(jsonPath("$.firstName").value("Alpha"))
            .andExpect(jsonPath("$.lastName").value("Tu"))
            .andExpect(jsonPath("$.createdAt").isNotEmpty())
            .andExpect(jsonPath("$.updatedAt").isNotEmpty())
            .andReturn();
        long id = json.readTree(created.getResponse().getContentAsString()).get("id").asLong();
        String originalHash = users.findById(id).orElseThrow().getPasswordHash();

        mvc.perform(authed(get("/api/v1/tenant/users"), admin.token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.content[*].id", hasSize(greaterThanOrEqualTo(2))))
            .andExpect(jsonPath("$.content[?(@.id == " + id + ")].email").value("alpha@tu.test"));

        mvc.perform(authed(get("/api/v1/tenant/users/" + id), admin.token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.email").value("alpha@tu.test"));

        mvc.perform(authed(put("/api/v1/tenant/users/" + id), admin.token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"email":"alpha2@tu.test","password":"newpassword123","firstName":"Alpha2","lastName":"Tu2"}
                    """))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.email").value("alpha2@tu.test"))
            .andExpect(jsonPath("$.firstName").value("Alpha2"))
            .andExpect(jsonPath("$.lastName").value("Tu2"));
        String updatedHash = users.findById(id).orElseThrow().getPasswordHash();
        assertThat(updatedHash).isNotEqualTo(originalHash);
        assertThat(passwords.matches("newpassword123", updatedHash)).isTrue();

        mvc.perform(authed(delete("/api/v1/tenant/users/" + id), admin.token))
            .andExpect(status().isNoContent());

        mvc.perform(authed(get("/api/v1/tenant/users/" + id), admin.token))
            .andExpect(status().isNotFound());
    }

    @Test
    void ownerRoleAlsoGrantsAccess() throws Exception {
        Session owner = signupAndGrant("Owner");
        mvc.perform(authed(get("/api/v1/tenant/users"), owner.token))
            .andExpect(status().isOk());
    }

    @Test
    void listSupportsEmailSearch() throws Exception {
        Session admin = signupAndGrant("Admin");
        String tag = "search-" + UUID.randomUUID();
        createTenantUser(admin.token, tag + "-1@x.test");
        createTenantUser(admin.token, tag + "-2@x.test");
        createTenantUser(admin.token, "unrelated-" + UUID.randomUUID() + "@x.test");

        mvc.perform(authed(get("/api/v1/tenant/users").param("q", tag), admin.token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.content[*].id", hasSize(2)));
    }

    @Test
    void listTreatsBlankQAsNoFilter() throws Exception {
        Session admin = signupAndGrant("Admin");
        createTenantUser(admin.token, "blank-q@x.test");

        mvc.perform(authed(get("/api/v1/tenant/users").param("q", "   "), admin.token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.content[*].id", hasSize(greaterThanOrEqualTo(2))));
    }

    @Test
    void listScopesToCurrentTenant() throws Exception {
        Session admin = signupAndGrant("Admin");
        Session other = signupAndGrant("Admin");
        createTenantUser(other.token, "other-" + UUID.randomUUID() + "@x.test");

        MvcResult res = mvc.perform(authed(get("/api/v1/tenant/users"), admin.token))
            .andExpect(status().isOk())
            .andReturn();
        JsonNode page = json.readTree(res.getResponse().getContentAsString());
        for (JsonNode entry : page.get("content")) {
            assertThat(entry.get("id").asLong()).isNotEqualTo(other.userId);
        }
    }

    @Test
    void getReturnsNotFoundForUnknownId() throws Exception {
        Session admin = signupAndGrant("Admin");
        mvc.perform(authed(get("/api/v1/tenant/users/999999"), admin.token))
            .andExpect(status().isNotFound());
    }

    @Test
    void getRejectsCrossTenantUser() throws Exception {
        Session admin = signupAndGrant("Admin");
        Session other = signupAndGrant("Admin");
        mvc.perform(authed(get("/api/v1/tenant/users/" + other.userId), admin.token))
            .andExpect(status().isNotFound());
    }

    @Test
    void createRejectsDuplicateEmail() throws Exception {
        Session admin = signupAndGrant("Admin");
        String email = "dup-" + UUID.randomUUID() + "@x.test";
        createTenantUser(admin.token, email);
        mvc.perform(authed(post("/api/v1/tenant/users"), admin.token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"email":"%s","password":"hunter2hunter2","firstName":"Test","lastName":"User"}
                    """.formatted(email)))
            .andExpect(status().isConflict());
    }

    @Test
    void createValidationRejectsBadEmailAndShortPassword() throws Exception {
        Session admin = signupAndGrant("Admin");
        mvc.perform(authed(post("/api/v1/tenant/users"), admin.token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"email":"not-an-email","password":"hunter2hunter2","firstName":"Test","lastName":"User"}
                    """))
            .andExpect(status().isBadRequest());
        mvc.perform(authed(post("/api/v1/tenant/users"), admin.token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"email":"ok@x.test","password":"short"}
                    """))
            .andExpect(status().isBadRequest());
    }

    @Test
    void updateRejectsDuplicateEmail() throws Exception {
        Session admin = signupAndGrant("Admin");
        String emailA = "a-" + UUID.randomUUID() + "@x.test";
        String emailB = "b-" + UUID.randomUUID() + "@x.test";
        createTenantUser(admin.token, emailA);
        long bId = json.readTree(
            createTenantUser(admin.token, emailB).getResponse().getContentAsString()
        ).get("id").asLong();

        mvc.perform(authed(put("/api/v1/tenant/users/" + bId), admin.token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"email":"%s","password":"","firstName":"Test","lastName":"User"}
                    """.formatted(emailA)))
            .andExpect(status().isConflict());
    }

    @Test
    void updateAllowsKeepingOwnEmail() throws Exception {
        Session admin = signupAndGrant("Admin");
        String email = "keep-" + UUID.randomUUID() + "@x.test";
        long id = json.readTree(
            createTenantUser(admin.token, email).getResponse().getContentAsString()
        ).get("id").asLong();
        String originalHash = users.findById(id).orElseThrow().getPasswordHash();

        mvc.perform(authed(put("/api/v1/tenant/users/" + id), admin.token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"email":"%s","password":"","firstName":"Test","lastName":"User"}
                    """.formatted(email)))
            .andExpect(status().isOk());
        assertThat(users.findById(id).orElseThrow().getPasswordHash()).isEqualTo(originalHash);
    }

    @Test
    void updateAcceptsOmittedPasswordField() throws Exception {
        Session admin = signupAndGrant("Admin");
        String email = "omit-" + UUID.randomUUID() + "@x.test";
        long id = json.readTree(
            createTenantUser(admin.token, email).getResponse().getContentAsString()
        ).get("id").asLong();
        String originalHash = users.findById(id).orElseThrow().getPasswordHash();

        mvc.perform(authed(put("/api/v1/tenant/users/" + id), admin.token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"email":"%s","firstName":"Test","lastName":"User"}
                    """.formatted(email)))
            .andExpect(status().isOk());
        assertThat(users.findById(id).orElseThrow().getPasswordHash()).isEqualTo(originalHash);
    }

    @Test
    void updateRejectsTooShortPassword() throws Exception {
        Session admin = signupAndGrant("Admin");
        long id = json.readTree(
            createTenantUser(admin.token, "shortpw-" + UUID.randomUUID() + "@x.test")
                .getResponse().getContentAsString()
        ).get("id").asLong();

        mvc.perform(authed(put("/api/v1/tenant/users/" + id), admin.token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"email":"new-shortpw@x.test","password":"abc","firstName":"Test","lastName":"User"}
                    """))
            .andExpect(status().isBadRequest());
    }

    @Test
    void updateReturnsNotFoundForUnknownId() throws Exception {
        Session admin = signupAndGrant("Admin");
        mvc.perform(authed(put("/api/v1/tenant/users/999999"), admin.token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"email":"nope@x.test","password":"","firstName":"Test","lastName":"User"}
                    """))
            .andExpect(status().isNotFound());
    }

    @Test
    void deleteRejectsSelf() throws Exception {
        Session admin = signupAndGrant("Admin");
        mvc.perform(authed(delete("/api/v1/tenant/users/" + admin.userId), admin.token))
            .andExpect(status().isBadRequest());
    }

    @Test
    void deleteReturnsNotFoundForUnknownId() throws Exception {
        Session admin = signupAndGrant("Admin");
        mvc.perform(authed(delete("/api/v1/tenant/users/999999"), admin.token))
            .andExpect(status().isNotFound());
    }

    @Test
    void nonManageRoleStillForbidden() throws Exception {
        Session viewer = signupAndGrant("Viewer");
        mvc.perform(authed(get("/api/v1/tenant/users"), viewer.token))
            .andExpect(status().isForbidden());
    }

    @Test
    void requiresManageRole() throws Exception {
        String token = signupRaw().token;
        mvc.perform(authed(get("/api/v1/tenant/users"), token))
            .andExpect(status().isForbidden());
        mvc.perform(authed(get("/api/v1/tenant/users/1"), token))
            .andExpect(status().isForbidden());
        mvc.perform(authed(post("/api/v1/tenant/users"), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"email":"x@x.test","password":"hunter2hunter2","firstName":"Test","lastName":"User"}
                    """))
            .andExpect(status().isForbidden());
        mvc.perform(authed(put("/api/v1/tenant/users/1"), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"email":"x@x.test","password":"","firstName":"Test","lastName":"User"}
                    """))
            .andExpect(status().isForbidden());
        mvc.perform(authed(delete("/api/v1/tenant/users/1"), token))
            .andExpect(status().isForbidden());
    }

    @Test
    void requiresAuthentication() throws Exception {
        mvc.perform(get("/api/v1/tenant/users")).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/v1/tenant/users")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"email\":\"x@x.test\",\"password\":\"hunter2hunter2\"}"))
            .andExpect(status().isUnauthorized());
    }

    private record Session(String token, long tenantId, long userId, String email, String password) {}

    private Session signupRaw() throws Exception {
        String tenant = "Tenant-" + UUID.randomUUID();
        String email = "user-" + UUID.randomUUID() + "@x.test";
        String password = "hunter2hunter2";
        String body = """
            {"tenantName":"%s","email":"%s","password":"%s","firstName":"Test","lastName":"User"}
            """.formatted(tenant, email, password);
        MvcResult res = mvc.perform(post("/api/v1/auth/signup")
                .contentType(MediaType.APPLICATION_JSON).content(body))
            .andExpect(status().isOk())
            .andReturn();
        JsonNode tree = json.readTree(res.getResponse().getContentAsString());
        return new Session(
            tree.get("token").asString(),
            tree.get("tenantId").asLong(),
            tree.get("userId").asLong(),
            email,
            password
        );
    }

    private Session signupAndGrant(String roleName) throws Exception {
        Session s = signupRaw();
        Role role = roles.findByName(roleName).orElseGet(() -> roles.save(new Role(roleName)));
        userRoles.save(new UserRole(s.tenantId, s.userId, role.getId()));
        MvcResult res = mvc.perform(post("/api/v1/auth/login")
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"email":"%s","password":"%s","firstName":"Test","lastName":"User"}
                    """.formatted(s.email, s.password)))
            .andExpect(status().isOk())
            .andReturn();
        String freshToken = json.readTree(res.getResponse().getContentAsString()).get("token").asString();
        return new Session(freshToken, s.tenantId, s.userId, s.email, s.password);
    }

    private MvcResult createTenantUser(String token, String email) throws Exception {
        return mvc.perform(authed(post("/api/v1/tenant/users"), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"email":"%s","password":"hunter2hunter2","firstName":"Test","lastName":"User"}
                    """.formatted(email)))
            .andExpect(status().isCreated())
            .andReturn();
    }

    private static MockHttpServletRequestBuilder authed(MockHttpServletRequestBuilder req, String token) {
        return req.header("Authorization", "Bearer " + token);
    }
}
