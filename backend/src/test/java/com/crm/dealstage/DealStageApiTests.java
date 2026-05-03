package com.crm.dealstage;

import com.crm.IntegrationTestBase;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import tools.jackson.databind.JsonNode;

import java.util.UUID;

import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class DealStageApiTests extends IntegrationTestBase {

    @Test
    void listsDefaultStagesInPositionOrder() throws Exception {
        Session s = signupSession();

        mvc.perform(authed(get("/api/v1/deal-stages"), s.token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$[*]", hasSize(5)))
            .andExpect(jsonPath("$[0].name").value("Discovery"))
            .andExpect(jsonPath("$[0].position").value(0))
            .andExpect(jsonPath("$[0].closed").value(false))
            .andExpect(jsonPath("$[3].name").value("Closed Won"))
            .andExpect(jsonPath("$[3].closed").value(true))
            .andExpect(jsonPath("$[4].name").value("Closed Lost"))
            .andExpect(jsonPath("$[4].closed").value(true));
    }

    @Test
    void listIsTenantScoped() throws Exception {
        Session a = signupSession();
        Session b = signupSession();

        MvcResult resA = mvc.perform(authed(get("/api/v1/deal-stages"), a.token))
            .andReturn();
        MvcResult resB = mvc.perform(authed(get("/api/v1/deal-stages"), b.token))
            .andReturn();

        long firstA = json.readTree(resA.getResponse().getContentAsString()).get(0).get("id").asLong();
        long firstB = json.readTree(resB.getResponse().getContentAsString()).get(0).get("id").asLong();
        org.junit.jupiter.api.Assertions.assertNotEquals(firstA, firstB);
    }

    @Test
    void requiresAuthentication() throws Exception {
        mvc.perform(get("/api/v1/deal-stages")).andExpect(status().isUnauthorized());
    }

    @Autowired DealStageRepository dealStages;
    @Autowired DealStageSeeder dealStageSeeder;

    @Test
    void seedDefaultsIsIdempotent() throws Exception {
        Session s = signupSession();
        long countBefore = dealStages.findAllByTenantId(s.tenantId, org.springframework.data.domain.Sort.by("position")).size();

        dealStageSeeder.seedDefaults(s.tenantId);

        long countAfter = dealStages.findAllByTenantId(s.tenantId, org.springframework.data.domain.Sort.by("position")).size();
        org.junit.jupiter.api.Assertions.assertEquals(countBefore, countAfter);
    }

    @Test
    void dealStageEntityExposesTimestamps() throws Exception {
        Session s = signupSession();
        DealStage stage = dealStages.findByTenantIdAndName(s.tenantId, "Discovery").orElseThrow();
        org.junit.jupiter.api.Assertions.assertNotNull(stage.getCreatedAt());
        org.junit.jupiter.api.Assertions.assertNotNull(stage.getUpdatedAt());
    }

    private record Session(String token, long tenantId) {}

    private Session signupSession() throws Exception {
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
        return new Session(tree.get("token").asString(), tree.get("tenantId").asLong());
    }

    private static MockHttpServletRequestBuilder authed(MockHttpServletRequestBuilder req, String token) {
        return req.header("Authorization", "Bearer " + token);
    }
}
