package com.crm.user;

import com.crm.IntegrationTestBase;
import com.crm.tenant.Tenant;
import com.crm.tenant.TenantRepository;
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

class UserCrudTests extends IntegrationTestBase {

    @Autowired TenantRepository tenants;
    @Autowired UserRepository users;
    @Autowired PasswordEncoder passwords;

    @Test
    void createListGetUpdateDelete_roundTrip() throws Exception {
        String token = signupAndGetToken();
        String tenantName = "Crud Co " + UUID.randomUUID();
        long tenantId = tenants.save(new Tenant(tenantName)).getId();

        MvcResult created = mvc.perform(authed(post("/api/v1/users"), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"tenantId":%d,"email":"alpha@crud.test","password":"hunter2hunter2","firstName":"Alpha","lastName":"Crud"}
                    """.formatted(tenantId)))
            .andExpect(status().isCreated())
            .andExpect(header().string("Location", startsWith("/api/v1/users/")))
            .andExpect(jsonPath("$.id").isNumber())
            .andExpect(jsonPath("$.tenantId").value(tenantId))
            .andExpect(jsonPath("$.tenantName").value(tenantName))
            .andExpect(jsonPath("$.email").value("alpha@crud.test"))
            .andExpect(jsonPath("$.firstName").value("Alpha"))
            .andExpect(jsonPath("$.lastName").value("Crud"))
            .andReturn();
        long id = json.readTree(created.getResponse().getContentAsString()).get("id").asLong();
        String originalHash = users.findById(id).orElseThrow().getPasswordHash();

        mvc.perform(authed(get("/api/v1/users"), token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.content[*].id", hasSize(greaterThanOrEqualTo(2))))
            .andExpect(jsonPath("$.content[?(@.id == " + id + ")].tenantName").value(tenantName));

        mvc.perform(authed(get("/api/v1/users/" + id), token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.email").value("alpha@crud.test"))
            .andExpect(jsonPath("$.tenantName").value(tenantName));

        mvc.perform(authed(put("/api/v1/users/" + id), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"tenantId":%d,"email":"alpha2@crud.test","password":"newpassword123","firstName":"Alpha2","lastName":"Crud2"}
                    """.formatted(tenantId)))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.email").value("alpha2@crud.test"))
            .andExpect(jsonPath("$.firstName").value("Alpha2"))
            .andExpect(jsonPath("$.lastName").value("Crud2"));
        String updatedHash = users.findById(id).orElseThrow().getPasswordHash();
        assertThat(updatedHash).isNotEqualTo(originalHash);
        assertThat(passwords.matches("newpassword123", updatedHash)).isTrue();

        mvc.perform(authed(delete("/api/v1/users/" + id), token))
            .andExpect(status().isNoContent());

        mvc.perform(authed(get("/api/v1/users/" + id), token))
            .andExpect(status().isNotFound());
    }

    @Test
    void listTreatsBlankQAsNoFilter() throws Exception {
        String token = signupAndGetToken();
        long tenantId = tenants.save(new Tenant("Blank Co " + UUID.randomUUID())).getId();
        createUser(token, tenantId, "blank-q-1@x.test");

        mvc.perform(authed(get("/api/v1/users").param("q", "   "), token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.content[*].id", hasSize(greaterThanOrEqualTo(2))));
    }

    @Test
    void listSupportsEmailSearch() throws Exception {
        String token = signupAndGetToken();
        long tenantId = tenants.save(new Tenant("Search Co " + UUID.randomUUID())).getId();
        String tag = "search-" + UUID.randomUUID();
        createUser(token, tenantId, tag + "-1@x.test");
        createUser(token, tenantId, tag + "-2@x.test");
        createUser(token, tenantId, "unrelated-" + UUID.randomUUID() + "@x.test");

        mvc.perform(authed(get("/api/v1/users").param("q", tag), token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.content[*].id", hasSize(2)));
    }

    @Test
    void listFiltersByTenantId() throws Exception {
        String token = signupAndGetToken();
        long tenantA = tenants.save(new Tenant("Filter A " + UUID.randomUUID())).getId();
        long tenantB = tenants.save(new Tenant("Filter B " + UUID.randomUUID())).getId();
        createUser(token, tenantA, "filter-a-1-" + UUID.randomUUID() + "@x.test");
        createUser(token, tenantA, "filter-a-2-" + UUID.randomUUID() + "@x.test");
        createUser(token, tenantB, "filter-b-" + UUID.randomUUID() + "@x.test");

        MvcResult res = mvc.perform(authed(get("/api/v1/users").param("tenantId", String.valueOf(tenantA)), token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.content[*].id", hasSize(2)))
            .andReturn();
        JsonNode page = json.readTree(res.getResponse().getContentAsString());
        for (JsonNode entry : page.get("content")) {
            assertThat(entry.get("tenantId").asLong()).isEqualTo(tenantA);
        }
    }

    @Test
    void listCombinesTenantIdAndEmailSearch() throws Exception {
        String token = signupAndGetToken();
        long tenantA = tenants.save(new Tenant("Combo A " + UUID.randomUUID())).getId();
        long tenantB = tenants.save(new Tenant("Combo B " + UUID.randomUUID())).getId();
        String tag = "combo-" + UUID.randomUUID();
        createUser(token, tenantA, tag + "-keep@x.test");
        createUser(token, tenantA, "drop-" + UUID.randomUUID() + "@x.test");
        createUser(token, tenantB, tag + "-other@x.test");

        mvc.perform(authed(get("/api/v1/users")
                .param("tenantId", String.valueOf(tenantA))
                .param("q", tag), token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.content[*].id", hasSize(1)))
            .andExpect(jsonPath("$.content[0].tenantId").value(tenantA));
    }

    @Test
    void createRejectsDuplicateEmail() throws Exception {
        String token = signupAndGetToken();
        long tenantId = tenants.save(new Tenant("Dup Co " + UUID.randomUUID())).getId();
        String email = "dup-" + UUID.randomUUID() + "@x.test";
        createUser(token, tenantId, email);
        mvc.perform(authed(post("/api/v1/users"), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"tenantId":%d,"email":"%s","password":"hunter2hunter2","firstName":"Test","lastName":"User"}
                    """.formatted(tenantId, email)))
            .andExpect(status().isConflict());
    }

    @Test
    void updateRejectsDuplicateEmail() throws Exception {
        String token = signupAndGetToken();
        long tenantId = tenants.save(new Tenant("UpdDup Co " + UUID.randomUUID())).getId();
        String emailA = "a-" + UUID.randomUUID() + "@x.test";
        String emailB = "b-" + UUID.randomUUID() + "@x.test";
        createUser(token, tenantId, emailA);
        long bId = json.readTree(
            createUser(token, tenantId, emailB).getResponse().getContentAsString()
        ).get("id").asLong();

        mvc.perform(authed(put("/api/v1/users/" + bId), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"tenantId":%d,"email":"%s","password":"","firstName":"Test","lastName":"User"}
                    """.formatted(tenantId, emailA)))
            .andExpect(status().isConflict());
    }

    @Test
    void updateAllowsKeepingOwnEmail() throws Exception {
        String token = signupAndGetToken();
        long tenantId = tenants.save(new Tenant("Keep Co " + UUID.randomUUID())).getId();
        String email = "keep-" + UUID.randomUUID() + "@x.test";
        long id = json.readTree(
            createUser(token, tenantId, email).getResponse().getContentAsString()
        ).get("id").asLong();
        String originalHash = users.findById(id).orElseThrow().getPasswordHash();

        mvc.perform(authed(put("/api/v1/users/" + id), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"tenantId":%d,"email":"%s","password":"","firstName":"Test","lastName":"User"}
                    """.formatted(tenantId, email)))
            .andExpect(status().isOk());
        assertThat(users.findById(id).orElseThrow().getPasswordHash()).isEqualTo(originalHash);
    }

    @Test
    void createRejectsUnknownTenantId() throws Exception {
        String token = signupAndGetToken();
        mvc.perform(authed(post("/api/v1/users"), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"tenantId":999999,"email":"ghost@x.test","password":"hunter2hunter2","firstName":"Test","lastName":"User"}
                    """))
            .andExpect(status().isBadRequest());
    }

    @Test
    void updateRejectsUnknownTenantId() throws Exception {
        String token = signupAndGetToken();
        long tenantId = tenants.save(new Tenant("Bad Tenant Co " + UUID.randomUUID())).getId();
        long id = json.readTree(
            createUser(token, tenantId, "tenant-move-" + UUID.randomUUID() + "@x.test")
                .getResponse().getContentAsString()
        ).get("id").asLong();

        mvc.perform(authed(put("/api/v1/users/" + id), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"tenantId":999999,"email":"new@x.test","password":"","firstName":"Test","lastName":"User"}
                    """))
            .andExpect(status().isBadRequest());
    }

    @Test
    void updateAcceptsOmittedPasswordField() throws Exception {
        String token = signupAndGetToken();
        long tenantId = tenants.save(new Tenant("OmitPw Co " + UUID.randomUUID())).getId();
        String email = "omit-" + UUID.randomUUID() + "@x.test";
        long id = json.readTree(
            createUser(token, tenantId, email).getResponse().getContentAsString()
        ).get("id").asLong();
        String originalHash = users.findById(id).orElseThrow().getPasswordHash();

        mvc.perform(authed(put("/api/v1/users/" + id), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"tenantId":%d,"email":"%s","firstName":"Test","lastName":"User"}
                    """.formatted(tenantId, email)))
            .andExpect(status().isOk());
        assertThat(users.findById(id).orElseThrow().getPasswordHash()).isEqualTo(originalHash);
    }

    @Test
    void updateRejectsTooShortPassword() throws Exception {
        String token = signupAndGetToken();
        long tenantId = tenants.save(new Tenant("ShortPw Co " + UUID.randomUUID())).getId();
        long id = json.readTree(
            createUser(token, tenantId, "shortpw-" + UUID.randomUUID() + "@x.test")
                .getResponse().getContentAsString()
        ).get("id").asLong();

        mvc.perform(authed(put("/api/v1/users/" + id), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"tenantId":%d,"email":"new-shortpw@x.test","password":"abc","firstName":"Test","lastName":"User"}
                    """.formatted(tenantId)))
            .andExpect(status().isBadRequest());
    }

    @Test
    void getReturnsNotFoundForUnknownId() throws Exception {
        String token = signupAndGetToken();
        mvc.perform(authed(get("/api/v1/users/999999"), token))
            .andExpect(status().isNotFound());
    }

    @Test
    void updateReturnsNotFoundForUnknownId() throws Exception {
        String token = signupAndGetToken();
        long tenantId = tenants.save(new Tenant("UpdMissing Co " + UUID.randomUUID())).getId();
        mvc.perform(authed(put("/api/v1/users/999999"), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"tenantId":%d,"email":"nope@x.test","password":"","firstName":"Test","lastName":"User"}
                    """.formatted(tenantId)))
            .andExpect(status().isNotFound());
    }

    @Test
    void deleteReturnsNotFoundForUnknownId() throws Exception {
        String token = signupAndGetToken();
        mvc.perform(authed(delete("/api/v1/users/999999"), token))
            .andExpect(status().isNotFound());
    }

    @Test
    void deleteRejectsDeletingOwnAccount() throws Exception {
        MvcResult signup = mvc.perform(post("/api/v1/auth/signup")
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"tenantName":"Self Co %s","email":"self-%s@x.test","password":"hunter2hunter2","firstName":"Test","lastName":"User"}
                    """.formatted(UUID.randomUUID(), UUID.randomUUID())))
            .andExpect(status().isOk())
            .andReturn();
        JsonNode tree = json.readTree(signup.getResponse().getContentAsString());
        String token = tree.get("token").asString();
        long ownId = tree.get("userId").asLong();

        mvc.perform(authed(delete("/api/v1/users/" + ownId), token))
            .andExpect(status().isBadRequest());
        assertThat(users.findById(ownId)).isPresent();
    }

    @Test
    void requiresAuthentication() throws Exception {
        mvc.perform(get("/api/v1/users")).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/v1/users")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"tenantId\":1,\"email\":\"x@x.test\",\"password\":\"hunter2hunter2\"}"))
            .andExpect(status().isUnauthorized());
    }

    @Test
    void validationRejectsBlankEmail() throws Exception {
        String token = signupAndGetToken();
        long tenantId = tenants.save(new Tenant("Validation Co " + UUID.randomUUID())).getId();
        mvc.perform(authed(post("/api/v1/users"), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"tenantId":%d,"email":"","password":"hunter2hunter2","firstName":"Test","lastName":"User"}
                    """.formatted(tenantId)))
            .andExpect(status().isBadRequest());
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
        JsonNode tree = json.readTree(res.getResponse().getContentAsString());
        return tree.get("token").asString();
    }

    private MvcResult createUser(String token, long tenantId, String email) throws Exception {
        return mvc.perform(authed(post("/api/v1/users"), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"tenantId":%d,"email":"%s","password":"hunter2hunter2","firstName":"Test","lastName":"User"}
                    """.formatted(tenantId, email)))
            .andExpect(status().isCreated())
            .andReturn();
    }

    private static MockHttpServletRequestBuilder authed(MockHttpServletRequestBuilder req, String token) {
        return req.header("Authorization", "Bearer " + token);
    }
}
