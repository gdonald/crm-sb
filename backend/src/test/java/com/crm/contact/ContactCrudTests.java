package com.crm.contact;

import com.crm.IntegrationTestBase;
import org.junit.jupiter.api.Test;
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

class ContactCrudTests extends IntegrationTestBase {

    @Test
    void createListGetUpdateDelete_roundTrip() throws Exception {
        String token = signupAndGetToken();
        long companyId = createCompany(token, "Acme");

        MvcResult created = mvc.perform(authed(post("/api/v1/companies/" + companyId + "/contacts"), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"firstName":"Ada","lastName":"Lovelace","email":"ada@acme.test"}
                    """))
            .andExpect(status().isCreated())
            .andExpect(header().string("Location", startsWith("/api/v1/contacts/")))
            .andExpect(jsonPath("$.id").isNumber())
            .andExpect(jsonPath("$.companyId").value(companyId))
            .andExpect(jsonPath("$.firstName").value("Ada"))
            .andReturn();
        long contactId = json.readTree(created.getResponse().getContentAsString()).get("id").asLong();

        mvc.perform(authed(get("/api/v1/companies/" + companyId + "/contacts"), token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.content[*].id", hasSize(1)));

        mvc.perform(authed(get("/api/v1/contacts"), token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.content[*].id", hasSize(1)));

        mvc.perform(authed(get("/api/v1/contacts/" + contactId), token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.lastName").value("Lovelace"));

        mvc.perform(authed(put("/api/v1/contacts/" + contactId), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"companyId":%d,"firstName":"Ada","lastName":"Byron","email":"ada@acme.test"}
                    """.formatted(companyId)))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.lastName").value("Byron"));

        mvc.perform(authed(delete("/api/v1/contacts/" + contactId), token))
            .andExpect(status().isNoContent());

        mvc.perform(authed(get("/api/v1/contacts/" + contactId), token))
            .andExpect(status().isNotFound());
    }

    @Test
    void tenantWideListSupportsSearchAndCompanyFilter() throws Exception {
        String token = signupAndGetToken();
        long acme = createCompany(token, "Acme");
        long globex = createCompany(token, "Globex");

        createContact(token, acme, "Ada", "Lovelace", "ada@acme.test");
        createContact(token, acme, "Bob", "Jones", "bob@acme.test");
        createContact(token, globex, "Cynthia", "Wright", "cynthia@globex.test");

        mvc.perform(authed(get("/api/v1/contacts").param("q", "ada"), token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.content[*].id", hasSize(1)))
            .andExpect(jsonPath("$.content[0].firstName").value("Ada"));

        mvc.perform(authed(get("/api/v1/contacts").param("companyId", String.valueOf(acme)), token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.content[*].id", hasSize(2)));

        mvc.perform(authed(get("/api/v1/contacts").param("q", "globex.test"), token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.content[*].id", hasSize(1)))
            .andExpect(jsonPath("$.content[0].firstName").value("Cynthia"));
    }

    @Test
    void tenantWideListSortsByJoinedCompanyName() throws Exception {
        String token = signupAndGetToken();
        long acme = createCompany(token, "Acme");
        long zappa = createCompany(token, "Zappa");

        createContact(token, zappa, "Zelda", "Z", "z@x.test");
        createContact(token, acme, "Ada", "A", "a@x.test");

        mvc.perform(authed(get("/api/v1/contacts").param("sort", "company.name,asc"), token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.content[0].firstName").value("Ada"))
            .andExpect(jsonPath("$.content[1].firstName").value("Zelda"));

        mvc.perform(authed(get("/api/v1/contacts").param("sort", "company.name,desc"), token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.content[0].firstName").value("Zelda"))
            .andExpect(jsonPath("$.content[1].firstName").value("Ada"));
    }

    @Test
    void tenantWideListTreatsBlankQAsNoFilter() throws Exception {
        String token = signupAndGetToken();
        long acme = createCompany(token, "Acme");
        createContact(token, acme, "Ada", "L", "ada@x.test");

        mvc.perform(authed(get("/api/v1/contacts").param("q", "   "), token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.content[*].id", hasSize(1)));
    }

    @Test
    void canMoveContactBetweenCompaniesInSameTenant() throws Exception {
        String token = signupAndGetToken();
        long acme = createCompany(token, "Acme");
        long globex = createCompany(token, "Globex");
        long contactId = createContact(token, acme, "Ada", "Lovelace", "ada@acme.test");

        mvc.perform(authed(put("/api/v1/contacts/" + contactId), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"companyId":%d,"firstName":"Ada","lastName":"Lovelace","email":"ada@globex.test"}
                    """.formatted(globex)))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.companyId").value(globex));
    }

    @Test
    void crossTenantAccessIsBlocked() throws Exception {
        String tokenA = signupAndGetToken();
        String tokenB = signupAndGetToken();

        long companyA = createCompany(tokenA, "A Co");
        long companyB = createCompany(tokenB, "B Co");
        long contactA = createContact(tokenA, companyA, "Alice", "A", "alice@a.test");

        mvc.perform(authed(get("/api/v1/contacts"), tokenB))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.content[*].id", hasSize(0)));

        mvc.perform(authed(get("/api/v1/contacts/" + contactA), tokenB))
            .andExpect(status().isNotFound());

        mvc.perform(authed(delete("/api/v1/contacts/" + contactA), tokenB))
            .andExpect(status().isNotFound());

        mvc.perform(authed(post("/api/v1/companies/" + companyA + "/contacts"), tokenB)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"firstName":"Mallory"}
                    """))
            .andExpect(status().isNotFound());

        long contactB = createContact(tokenB, companyB, "Beth", "B", "beth@b.test");
        mvc.perform(authed(put("/api/v1/contacts/" + contactB), tokenB)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"companyId":%d,"firstName":"Beth"}
                    """.formatted(companyA)))
            .andExpect(status().isNotFound());
    }

    @Test
    void requiresAuthentication() throws Exception {
        mvc.perform(get("/api/v1/contacts")).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/v1/companies/1/contacts")
                .contentType(MediaType.APPLICATION_JSON).content("{\"firstName\":\"x\"}"))
            .andExpect(status().isUnauthorized());
    }

    @Test
    void validationRejectsBlankFirstName() throws Exception {
        String token = signupAndGetToken();
        long companyId = createCompany(token, "Acme");
        mvc.perform(authed(post("/api/v1/companies/" + companyId + "/contacts"), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"firstName":""}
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

    private long createCompany(String token, String name) throws Exception {
        MvcResult res = mvc.perform(authed(post("/api/v1/companies"), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"name":"%s"}
                    """.formatted(name)))
            .andExpect(status().isCreated())
            .andReturn();
        return json.readTree(res.getResponse().getContentAsString()).get("id").asLong();
    }

    private long createContact(String token, long companyId, String firstName, String lastName, String email) throws Exception {
        MvcResult res = mvc.perform(authed(post("/api/v1/companies/" + companyId + "/contacts"), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"firstName":"%s","lastName":"%s","email":"%s"}
                    """.formatted(firstName, lastName, email)))
            .andExpect(status().isCreated())
            .andReturn();
        return json.readTree(res.getResponse().getContentAsString()).get("id").asLong();
    }

    private static MockHttpServletRequestBuilder authed(MockHttpServletRequestBuilder req, String token) {
        return req.header("Authorization", "Bearer " + token);
    }
}
