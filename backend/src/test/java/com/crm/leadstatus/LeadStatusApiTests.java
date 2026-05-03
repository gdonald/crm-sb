package com.crm.leadstatus;

import com.crm.IntegrationTestBase;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MvcResult;
import tools.jackson.databind.JsonNode;

import java.util.UUID;

import static org.hamcrest.Matchers.contains;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class LeadStatusApiTests extends IntegrationTestBase {

    @Autowired LeadStatusRepository leadStatuses;

    @Test
    void signupSeedsDefaultStatusesPerTenantAndListReturnsThemSortedByName() throws Exception {
        String token = signupAndGetToken();
        mvc.perform(get("/api/v1/lead-statuses").header("Authorization", "Bearer " + token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.length()").value(LeadStatusSeeder.DEFAULT_NAMES.size()))
            .andExpect(jsonPath("$[*].name", contains(
                "contacted", "converted", "lost", "new", "qualified", "unqualified")));
    }

    @Test
    void listIsScopedToTheCallersTenant() throws Exception {
        String tokenA = signupAndGetToken();
        String tokenB = signupAndGetToken();

        MvcResult resA = mvc.perform(get("/api/v1/lead-statuses").header("Authorization", "Bearer " + tokenA))
            .andExpect(status().isOk()).andReturn();
        MvcResult resB = mvc.perform(get("/api/v1/lead-statuses").header("Authorization", "Bearer " + tokenB))
            .andExpect(status().isOk()).andReturn();

        JsonNode a = json.readTree(resA.getResponse().getContentAsString());
        JsonNode b = json.readTree(resB.getResponse().getContentAsString());
        for (int i = 0; i < a.size(); i++) {
            org.junit.jupiter.api.Assertions.assertNotEquals(
                a.get(i).get("id").asLong(), b.get(i).get("id").asLong(),
                "tenants must have distinct lead_status rows");
        }
    }

    @Test
    void requiresAuthentication() throws Exception {
        mvc.perform(get("/api/v1/lead-statuses")).andExpect(status().isUnauthorized());
    }

    @Autowired LeadStatusSeeder leadStatusSeeder;

    @Test
    void seederIsIdempotent() throws Exception {
        long tenantId = signupAndGetTenantId();
        long countBefore = leadStatuses.findAllByTenantId(tenantId, org.springframework.data.domain.Sort.by("id")).size();

        leadStatusSeeder.seedDefaults(tenantId);

        long countAfter = leadStatuses.findAllByTenantId(tenantId, org.springframework.data.domain.Sort.by("id")).size();
        org.junit.jupiter.api.Assertions.assertEquals(countBefore, countAfter);
    }

    @Test
    void leadStatusEntityExposesTimestamps() throws Exception {
        long tenantId = signupAndGetTenantId();
        LeadStatus newStatus = leadStatuses.findByTenantIdAndName(tenantId, "new").orElseThrow();
        org.junit.jupiter.api.Assertions.assertNotNull(newStatus.getCreatedAt());
        org.junit.jupiter.api.Assertions.assertNotNull(newStatus.getUpdatedAt());
    }

    private String signupAndGetToken() throws Exception {
        return signupAndGetField("token").asString();
    }

    private long signupAndGetTenantId() throws Exception {
        return signupAndGetField("tenantId").asLong();
    }

    private JsonNode signupAndGetField(String field) throws Exception {
        String tenant = "Tenant-" + UUID.randomUUID();
        String email = "user-" + UUID.randomUUID() + "@x.test";
        String body = """
            {"tenantName":"%s","email":"%s","password":"hunter2hunter2","firstName":"Test","lastName":"User"}
            """.formatted(tenant, email);
        MvcResult res = mvc.perform(post("/api/v1/auth/signup")
                .contentType(MediaType.APPLICATION_JSON).content(body))
            .andExpect(status().isOk())
            .andReturn();
        return json.readTree(res.getResponse().getContentAsString()).get(field);
    }
}
