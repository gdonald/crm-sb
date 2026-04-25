package com.crm.company;

import com.crm.TestcontainersConfiguration;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import java.util.UUID;

import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@Import(TestcontainersConfiguration.class)
@SpringBootTest
@AutoConfigureMockMvc
class CompanyCrudTests {

    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;

    @Test
    void createListGetUpdateDelete_roundTrip() throws Exception {
        String token = signupAndGetToken();

        MvcResult created = mvc.perform(authed(post("/api/v1/companies"), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"name":"Acme","domain":"acme.test","industry":"SaaS","size":"50-200","notes":"hot lead"}
                    """))
            .andExpect(status().isCreated())
            .andExpect(header().string("Location", org.hamcrest.Matchers.startsWith("/api/v1/companies/")))
            .andExpect(jsonPath("$.id").isNumber())
            .andExpect(jsonPath("$.name").value("Acme"))
            .andExpect(jsonPath("$.domain").value("acme.test"))
            .andReturn();
        long id = json.readTree(created.getResponse().getContentAsString()).get("id").asLong();

        mvc.perform(authed(get("/api/v1/companies"), token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.content[*].id", hasSize(1)))
            .andExpect(jsonPath("$.content[0].name").value("Acme"));

        mvc.perform(authed(get("/api/v1/companies/" + id), token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.industry").value("SaaS"));

        mvc.perform(authed(put("/api/v1/companies/" + id), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"name":"Acme Inc","domain":"acme.io","industry":"SaaS","size":"200-500","notes":"closed"}
                    """))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.name").value("Acme Inc"))
            .andExpect(jsonPath("$.size").value("200-500"));

        mvc.perform(authed(delete("/api/v1/companies/" + id), token))
            .andExpect(status().isNoContent());

        mvc.perform(authed(get("/api/v1/companies/" + id), token))
            .andExpect(status().isNotFound());
    }

    @Test
    void listSupportsNameSearch() throws Exception {
        String token = signupAndGetToken();
        createCompany(token, "Acme Corp");
        createCompany(token, "Globex");
        createCompany(token, "Acme Subsidiary");

        mvc.perform(authed(get("/api/v1/companies").param("q", "acme"), token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.content[*].id", hasSize(2)));
    }

    @Test
    void crossTenantAccessIsBlocked() throws Exception {
        String tokenA = signupAndGetToken();
        String tokenB = signupAndGetToken();

        long companyId = json.readTree(
            createCompany(tokenA, "Tenant A Company").getResponse().getContentAsString()
        ).get("id").asLong();

        mvc.perform(authed(get("/api/v1/companies"), tokenB))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.content[*].id", hasSize(0)));

        mvc.perform(authed(get("/api/v1/companies/" + companyId), tokenB))
            .andExpect(status().isNotFound());

        mvc.perform(authed(put("/api/v1/companies/" + companyId), tokenB)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"name":"hacked"}
                    """))
            .andExpect(status().isNotFound());

        mvc.perform(authed(delete("/api/v1/companies/" + companyId), tokenB))
            .andExpect(status().isNotFound());

        mvc.perform(authed(get("/api/v1/companies/" + companyId), tokenA))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.name").value("Tenant A Company"));
    }

    @Test
    void requiresAuthentication() throws Exception {
        mvc.perform(get("/api/v1/companies")).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/v1/companies")
                .contentType(MediaType.APPLICATION_JSON).content("{\"name\":\"x\"}"))
            .andExpect(status().isUnauthorized());
    }

    @Test
    void validationRejectsBlankName() throws Exception {
        String token = signupAndGetToken();
        mvc.perform(authed(post("/api/v1/companies"), token)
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
            {"tenantName":"%s","email":"%s","password":"hunter2hunter2"}
            """.formatted(tenant, email);
        MvcResult res = mvc.perform(post("/api/v1/auth/signup")
                .contentType(MediaType.APPLICATION_JSON).content(body))
            .andExpect(status().isOk())
            .andReturn();
        JsonNode tree = json.readTree(res.getResponse().getContentAsString());
        return tree.get("token").asString();
    }

    private MvcResult createCompany(String token, String name) throws Exception {
        return mvc.perform(authed(post("/api/v1/companies"), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"name":"%s"}
                    """.formatted(name)))
            .andExpect(status().isCreated())
            .andReturn();
    }

    private static org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder authed(
        org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder req, String token
    ) {
        return req.header("Authorization", "Bearer " + token);
    }
}
