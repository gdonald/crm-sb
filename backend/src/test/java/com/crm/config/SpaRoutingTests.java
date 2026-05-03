package com.crm.config;

import com.crm.IntegrationTestBase;
import tools.jackson.databind.JsonNode;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;

import static org.hamcrest.Matchers.containsString;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.forwardedUrl;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class SpaRoutingTests extends IntegrationTestBase {

    private String authedToken() throws Exception {
        var result = mvc.perform(post("/api/v1/auth/signup")
                .contentType(MediaType.APPLICATION_JSON).content("""
                    {"tenantName":"Spa Co","email":"spa@test.test","password":"hunter2hunter2","firstName":"Spa","lastName":"Tester"}
                    """))
            .andExpect(status().isOk())
            .andReturn();
        JsonNode body = json.readTree(result.getResponse().getContentAsString());
        return body.get("token").asString();
    }

    @Test
    void rootForwardsToIndexHtml() throws Exception {
        mvc.perform(get("/"))
            .andExpect(status().isOk())
            .andExpect(forwardedUrl("/index.html"));
    }

    @Test
    void indexHtmlServesUserShell() throws Exception {
        mvc.perform(get("/index.html"))
            .andExpect(status().isOk())
            .andExpect(content().string(containsString("CRM Test User Shell")));
    }

    @Test
    void unknownTopLevelPathServesIndexHtml() throws Exception {
        mvc.perform(get("/login"))
            .andExpect(status().isOk())
            .andExpect(content().string(containsString("CRM Test User Shell")));
    }

    @Test
    void deepUserSpaPathServesIndexHtml() throws Exception {
        mvc.perform(get("/companies/42/edit"))
            .andExpect(status().isOk())
            .andExpect(content().string(containsString("CRM Test User Shell")));
    }

    @Test
    void adminRootServesAdminHtml() throws Exception {
        mvc.perform(get("/admin"))
            .andExpect(status().isOk())
            .andExpect(content().string(containsString("CRM Test Admin Shell")));
    }

    @Test
    void deepAdminPathServesAdminHtml() throws Exception {
        mvc.perform(get("/admin/tenants"))
            .andExpect(status().isOk())
            .andExpect(content().string(containsString("CRM Test Admin Shell")));
    }

    @Test
    void existingStaticAssetIsServedDirectly() throws Exception {
        mvc.perform(get("/assets/sample.js"))
            .andExpect(status().isOk())
            .andExpect(content().string(containsString("console.log")));
    }

    @Test
    void unauthenticatedApiPathReturns401() throws Exception {
        mvc.perform(get("/api/v1/does-not-exist"))
            .andExpect(status().isUnauthorized());
    }

    @Test
    void unauthenticatedActuatorPathReturns401() throws Exception {
        mvc.perform(get("/actuator/metrics"))
            .andExpect(status().isUnauthorized());
    }

    @Test
    void authedRequestForUnknownApiPathReturns404NotIndexHtml() throws Exception {
        String token = authedToken();
        mvc.perform(get("/api/v1/does-not-exist").header("Authorization", "Bearer " + token))
            .andExpect(status().isNotFound());
    }

    @Test
    void authedRequestForUnknownActuatorPathReturns404NotIndexHtml() throws Exception {
        String token = authedToken();
        mvc.perform(get("/actuator/does-not-exist").header("Authorization", "Bearer " + token))
            .andExpect(status().isNotFound());
    }
}
