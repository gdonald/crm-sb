package com.crm.tenant;

import com.crm.IntegrationTestBase;
import com.crm.company.Company;
import com.crm.company.CompanyRepository;
import com.crm.contact.Contact;
import com.crm.contact.ContactRepository;
import com.crm.user.User;
import com.crm.user.UserRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import tools.jackson.databind.JsonNode;

import java.util.UUID;

import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.startsWith;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class TenantCrudTests extends IntegrationTestBase {

    @Autowired UserRepository users;
    @Autowired CompanyRepository companies;
    @Autowired ContactRepository contacts;

    @Test
    void responseIncludesUserContactCompanyCounts() throws Exception {
        String token = signupAndGetToken();
        long tenantId = json.readTree(
            createTenant(token, "Counted").getResponse().getContentAsString()
        ).get("id").asLong();

        users.save(new User(tenantId, "u1-" + UUID.randomUUID() + "@x.test", "x", "Test", "User"));
        users.save(new User(tenantId, "u2-" + UUID.randomUUID() + "@x.test", "x", "Test", "User"));
        long companyId = companies.save(new Company(tenantId, "Co " + UUID.randomUUID())).getId();
        companies.save(new Company(tenantId, "Co " + UUID.randomUUID()));
        companies.save(new Company(tenantId, "Co " + UUID.randomUUID()));
        contacts.save(new Contact(tenantId, companyId, "Ada"));
        contacts.save(new Contact(tenantId, companyId, "Bea"));
        contacts.save(new Contact(tenantId, companyId, "Cal"));
        contacts.save(new Contact(tenantId, companyId, "Dot"));

        mvc.perform(authed(get("/api/v1/tenants/" + tenantId), token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.userCount").value(2))
            .andExpect(jsonPath("$.companyCount").value(3))
            .andExpect(jsonPath("$.contactCount").value(4));
    }

    @Test
    void listSupportsSortByUserCountDesc() throws Exception {
        String token = signupAndGetToken();
        long sparseId = json.readTree(createTenant(token, "Sparse").getResponse().getContentAsString())
            .get("id").asLong();
        long denseId = json.readTree(createTenant(token, "Dense").getResponse().getContentAsString())
            .get("id").asLong();

        users.save(new User(sparseId, "s1-" + UUID.randomUUID() + "@x.test", "x", "Test", "User"));
        users.save(new User(denseId, "d1-" + UUID.randomUUID() + "@x.test", "x", "Test", "User"));
        users.save(new User(denseId, "d2-" + UUID.randomUUID() + "@x.test", "x", "Test", "User"));
        users.save(new User(denseId, "d3-" + UUID.randomUUID() + "@x.test", "x", "Test", "User"));

        mvc.perform(authed(get("/api/v1/tenants").param("sort", "userCount,desc"), token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.content[0].id").value(denseId))
            .andExpect(jsonPath("$.content[0].userCount").value(3));
    }

    @Test
    void createListGetUpdateDelete_roundTrip() throws Exception {
        String token = signupAndGetToken();

        MvcResult created = mvc.perform(authed(post("/api/v1/tenants"), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"name":"Acme Org"}
                    """))
            .andExpect(status().isCreated())
            .andExpect(header().string("Location", startsWith("/api/v1/tenants/")))
            .andExpect(jsonPath("$.id").isNumber())
            .andExpect(jsonPath("$.name").value("Acme Org"))
            .andReturn();
        long id = json.readTree(created.getResponse().getContentAsString()).get("id").asLong();

        mvc.perform(authed(get("/api/v1/tenants"), token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.content[*].id", hasSize(2)));

        mvc.perform(authed(get("/api/v1/tenants/" + id), token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.name").value("Acme Org"));

        mvc.perform(authed(put("/api/v1/tenants/" + id), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"name":"Acme Inc"}
                    """))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.name").value("Acme Inc"));

        mvc.perform(authed(delete("/api/v1/tenants/" + id), token))
            .andExpect(status().isNoContent());

        mvc.perform(authed(get("/api/v1/tenants/" + id), token))
            .andExpect(status().isNotFound());
    }

    @Test
    void listTreatsBlankQAsNoFilter() throws Exception {
        String token = signupAndGetToken();
        createTenant(token, "Acme Org");
        mvc.perform(authed(get("/api/v1/tenants").param("q", "   "), token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.content[*].id", hasSize(2)));
    }

    @Test
    void listSupportsNameSearch() throws Exception {
        String token = signupAndGetToken();
        createTenant(token, "Acme Org");
        createTenant(token, "Globex Co");
        createTenant(token, "Acme Subsidiary");

        mvc.perform(authed(get("/api/v1/tenants").param("q", "acme"), token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.content[*].id", hasSize(2)));
    }

    @Test
    void createRejectsDuplicateName() throws Exception {
        String token = signupAndGetToken();
        createTenant(token, "Same Name");
        mvc.perform(authed(post("/api/v1/tenants"), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"name":"Same Name"}
                    """))
            .andExpect(status().isConflict());
    }

    @Test
    void updateRejectsDuplicateName() throws Exception {
        String token = signupAndGetToken();
        createTenant(token, "Alpha");
        long bId = json.readTree(
            createTenant(token, "Beta").getResponse().getContentAsString()
        ).get("id").asLong();

        mvc.perform(authed(put("/api/v1/tenants/" + bId), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"name":"Alpha"}
                    """))
            .andExpect(status().isConflict());
    }

    @Test
    void updateAllowsKeepingOwnName() throws Exception {
        String token = signupAndGetToken();
        long id = json.readTree(
            createTenant(token, "Stable").getResponse().getContentAsString()
        ).get("id").asLong();

        mvc.perform(authed(put("/api/v1/tenants/" + id), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"name":"Stable"}
                    """))
            .andExpect(status().isOk());
    }

    @Test
    void getReturnsNotFoundForUnknownId() throws Exception {
        String token = signupAndGetToken();
        mvc.perform(authed(get("/api/v1/tenants/999999"), token))
            .andExpect(status().isNotFound());
    }

    @Test
    void updateReturnsNotFoundForUnknownId() throws Exception {
        String token = signupAndGetToken();
        mvc.perform(authed(put("/api/v1/tenants/999999"), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"name":"Nope"}
                    """))
            .andExpect(status().isNotFound());
    }

    @Test
    void deleteReturnsNotFoundForUnknownId() throws Exception {
        String token = signupAndGetToken();
        mvc.perform(authed(delete("/api/v1/tenants/999999"), token))
            .andExpect(status().isNotFound());
    }

    @Test
    void requiresAuthentication() throws Exception {
        mvc.perform(get("/api/v1/tenants")).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/v1/tenants")
                .contentType(MediaType.APPLICATION_JSON).content("{\"name\":\"x\"}"))
            .andExpect(status().isUnauthorized());
    }

    @Test
    void validationRejectsBlankName() throws Exception {
        String token = signupAndGetToken();
        mvc.perform(authed(post("/api/v1/tenants"), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"name":""}
                    """))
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

    private MvcResult createTenant(String token, String name) throws Exception {
        return mvc.perform(authed(post("/api/v1/tenants"), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"name":"%s"}
                    """.formatted(name)))
            .andExpect(status().isCreated())
            .andReturn();
    }

    private static MockHttpServletRequestBuilder authed(MockHttpServletRequestBuilder req, String token) {
        return req.header("Authorization", "Bearer " + token);
    }
}
