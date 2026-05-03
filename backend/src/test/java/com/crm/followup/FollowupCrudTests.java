package com.crm.followup;

import com.crm.IntegrationTestBase;
import com.crm.followuptype.FollowupType;
import com.crm.followuptype.FollowupTypeRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import tools.jackson.databind.JsonNode;

import java.util.List;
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

class FollowupCrudTests extends IntegrationTestBase {

    @Autowired FollowupTypeRepository followupTypes;

    private long callTypeId;
    private long emailTypeId;

    @BeforeEach
    void seedFollowupTypes() {
        for (String name : List.of("call", "text", "email")) {
            if (!followupTypes.existsByName(name)) {
                followupTypes.save(new FollowupType(name));
            }
        }
        callTypeId = followupTypes.findByName("call").orElseThrow().getId();
        emailTypeId = followupTypes.findByName("email").orElseThrow().getId();
    }

    @Test
    void createListGetUpdateDelete_roundTrip() throws Exception {
        String token = signupAndGetToken();
        long companyId = createCompany(token, "Acme");
        long contactId = createContactWithLast(token, companyId, "Ada", "Lovelace");

        MvcResult created = mvc.perform(authed(post("/api/v1/followups"), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"contactId":%d,"followupTypeId":%d,"whenAt":"2026-05-01T15:00:00Z","notes":"call to confirm"}
                    """.formatted(contactId, callTypeId)))
            .andExpect(status().isCreated())
            .andExpect(header().string("Location", startsWith("/api/v1/followups/")))
            .andExpect(jsonPath("$.id").isNumber())
            .andExpect(jsonPath("$.contactId").value(contactId))
            .andExpect(jsonPath("$.contactName").value("Ada Lovelace"))
            .andExpect(jsonPath("$.followupTypeId").value(callTypeId))
            .andExpect(jsonPath("$.completed").value(false))
            .andExpect(jsonPath("$.notes").value("call to confirm"))
            .andReturn();
        long followupId = json.readTree(created.getResponse().getContentAsString()).get("id").asLong();

        mvc.perform(authed(get("/api/v1/followups"), token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.content[*].id", hasSize(1)));

        mvc.perform(authed(get("/api/v1/followups/" + followupId), token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.notes").value("call to confirm"));

        mvc.perform(authed(put("/api/v1/followups/" + followupId), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"contactId":%d,"followupTypeId":%d,"whenAt":"2026-06-02T10:00:00Z","completed":true,"notes":"done"}
                    """.formatted(contactId, emailTypeId)))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.completed").value(true))
            .andExpect(jsonPath("$.followupTypeId").value(emailTypeId))
            .andExpect(jsonPath("$.notes").value("done"));

        mvc.perform(authed(delete("/api/v1/followups/" + followupId), token))
            .andExpect(status().isNoContent());

        mvc.perform(authed(get("/api/v1/followups/" + followupId), token))
            .andExpect(status().isNotFound());
    }

    @Test
    void listFiltersByContactId() throws Exception {
        String token = signupAndGetToken();
        long companyId = createCompany(token, "Acme");
        long ada = createContact(token, companyId, "Ada");
        long bob = createContact(token, companyId, "Bob");

        createFollowup(token, ada, callTypeId, "2026-05-01T15:00:00Z");
        createFollowup(token, bob, callTypeId, "2026-05-02T15:00:00Z");

        mvc.perform(authed(get("/api/v1/followups").param("contactId", String.valueOf(ada)), token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.content[*].id", hasSize(1)))
            .andExpect(jsonPath("$.content[0].contactId").value(ada));

        mvc.perform(authed(get("/api/v1/followups"), token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.content[*].id", hasSize(2)));
    }

    @Test
    void listIsScopedToCurrentUser() throws Exception {
        String tokenA = signupAndGetToken();
        String tokenB = signupAndGetToken();
        long companyA = createCompany(tokenA, "A Co");
        long contactA = createContact(tokenA, companyA, "Ada");

        createFollowup(tokenA, contactA, callTypeId, "2026-05-01T15:00:00Z");

        mvc.perform(authed(get("/api/v1/followups"), tokenB))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.content[*].id", hasSize(0)));
    }

    @Test
    void cannotAccessFollowupOfAnotherUser() throws Exception {
        String tokenA = signupAndGetToken();
        String tokenB = signupAndGetToken();
        long companyA = createCompany(tokenA, "A Co");
        long contactA = createContact(tokenA, companyA, "Ada");
        long fid = createFollowup(tokenA, contactA, callTypeId, "2026-05-01T15:00:00Z");

        mvc.perform(authed(get("/api/v1/followups/" + fid), tokenB))
            .andExpect(status().isNotFound());
        mvc.perform(authed(delete("/api/v1/followups/" + fid), tokenB))
            .andExpect(status().isNotFound());
        mvc.perform(authed(put("/api/v1/followups/" + fid), tokenB)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"contactId":%d,"followupTypeId":%d,"whenAt":"2026-05-03T15:00:00Z","completed":false,"notes":""}
                    """.formatted(contactA, callTypeId)))
            .andExpect(status().isNotFound());
    }

    @Test
    void createRejectsContactFromAnotherTenant() throws Exception {
        String tokenA = signupAndGetToken();
        String tokenB = signupAndGetToken();
        long companyA = createCompany(tokenA, "A Co");
        long contactA = createContact(tokenA, companyA, "Ada");

        mvc.perform(authed(post("/api/v1/followups"), tokenB)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"contactId":%d,"followupTypeId":%d,"whenAt":"2026-05-01T15:00:00Z"}
                    """.formatted(contactA, callTypeId)))
            .andExpect(status().isNotFound());
    }

    @Test
    void createRejectsUnknownFollowupType() throws Exception {
        String token = signupAndGetToken();
        long companyId = createCompany(token, "Acme");
        long contactId = createContact(token, companyId, "Ada");
        mvc.perform(authed(post("/api/v1/followups"), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"contactId":%d,"followupTypeId":%d,"whenAt":"2026-05-01T15:00:00Z"}
                    """.formatted(contactId, 999_999)))
            .andExpect(status().isNotFound());
    }

    @Test
    void updateRejectsContactFromAnotherTenant() throws Exception {
        String tokenA = signupAndGetToken();
        String tokenB = signupAndGetToken();
        long companyA = createCompany(tokenA, "A Co");
        long contactA = createContact(tokenA, companyA, "Ada");
        long companyB = createCompany(tokenB, "B Co");
        long contactB = createContact(tokenB, companyB, "Bob");
        long fid = createFollowup(tokenB, contactB, callTypeId, "2026-05-01T15:00:00Z");

        mvc.perform(authed(put("/api/v1/followups/" + fid), tokenB)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"contactId":%d,"followupTypeId":%d,"whenAt":"2026-05-03T15:00:00Z","completed":false,"notes":""}
                    """.formatted(contactA, callTypeId)))
            .andExpect(status().isNotFound());
    }

    @Test
    void updateRejectsUnknownFollowupType() throws Exception {
        String token = signupAndGetToken();
        long companyId = createCompany(token, "Acme");
        long contactId = createContact(token, companyId, "Ada");
        long fid = createFollowup(token, contactId, callTypeId, "2026-05-01T15:00:00Z");

        mvc.perform(authed(put("/api/v1/followups/" + fid), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"contactId":%d,"followupTypeId":%d,"whenAt":"2026-05-03T15:00:00Z","completed":false,"notes":""}
                    """.formatted(contactId, 999_999)))
            .andExpect(status().isNotFound());
    }

    @Test
    void requiresAuthentication() throws Exception {
        mvc.perform(get("/api/v1/followups")).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/v1/followups")
                .contentType(MediaType.APPLICATION_JSON).content("{}"))
            .andExpect(status().isUnauthorized());
    }

    @Test
    void validationRejectsMissingContactId() throws Exception {
        String token = signupAndGetToken();
        mvc.perform(authed(post("/api/v1/followups"), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"followupTypeId":%d,"whenAt":"2026-05-01T15:00:00Z"}
                    """.formatted(callTypeId)))
            .andExpect(status().isBadRequest());
    }

    @Test
    void validationRejectsMissingFollowupTypeId() throws Exception {
        String token = signupAndGetToken();
        long companyId = createCompany(token, "Acme");
        long contactId = createContact(token, companyId, "Ada");
        mvc.perform(authed(post("/api/v1/followups"), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"contactId":%d,"whenAt":"2026-05-01T15:00:00Z"}
                    """.formatted(contactId)))
            .andExpect(status().isBadRequest());
    }

    @Test
    void validationRejectsMissingWhenAt() throws Exception {
        String token = signupAndGetToken();
        long companyId = createCompany(token, "Acme");
        long contactId = createContact(token, companyId, "Ada");
        mvc.perform(authed(post("/api/v1/followups"), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"contactId":%d,"followupTypeId":%d}
                    """.formatted(contactId, callTypeId)))
            .andExpect(status().isBadRequest());
    }

    @Test
    void updateCanMoveFollowupBetweenContactsInSameTenant() throws Exception {
        String token = signupAndGetToken();
        long companyId = createCompany(token, "Acme");
        long ada = createContact(token, companyId, "Ada");
        long bob = createContact(token, companyId, "Bob");
        long fid = createFollowup(token, ada, callTypeId, "2026-05-01T15:00:00Z");

        mvc.perform(authed(put("/api/v1/followups/" + fid), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"contactId":%d,"followupTypeId":%d,"whenAt":"2026-05-03T15:00:00Z","completed":false,"notes":""}
                    """.formatted(bob, callTypeId)))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.contactId").value(bob));
    }

    @Test
    void listIncludesContactName() throws Exception {
        String token = signupAndGetToken();
        long companyId = createCompany(token, "Acme");
        long contactId = createContactWithLast(token, companyId, "Ada", "Lovelace");
        createFollowup(token, contactId, callTypeId, "2026-05-01T15:00:00Z");

        mvc.perform(authed(get("/api/v1/followups"), token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.content[0].contactName").value("Ada Lovelace"));
    }

    @Test
    void contactNameUsesFirstNameOnlyWhenLastNameMissing() throws Exception {
        String token = signupAndGetToken();
        long companyId = createCompany(token, "Acme");
        long contactId = createContact(token, companyId, "Ada");
        long fid = createFollowup(token, contactId, callTypeId, "2026-05-01T15:00:00Z");

        mvc.perform(authed(get("/api/v1/followups/" + fid), token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.contactName").value("Ada"));
    }

    @Test
    void completedDefaultsToFalseWhenOmitted() throws Exception {
        String token = signupAndGetToken();
        long companyId = createCompany(token, "Acme");
        long contactId = createContact(token, companyId, "Ada");

        mvc.perform(authed(post("/api/v1/followups"), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"contactId":%d,"followupTypeId":%d,"whenAt":"2026-05-01T15:00:00Z"}
                    """.formatted(contactId, callTypeId)))
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.completed").value(false));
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

    private long createContact(String token, long companyId, String firstName) throws Exception {
        MvcResult res = mvc.perform(authed(post("/api/v1/companies/" + companyId + "/contacts"), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"firstName":"%s"}
                    """.formatted(firstName)))
            .andExpect(status().isCreated())
            .andReturn();
        return json.readTree(res.getResponse().getContentAsString()).get("id").asLong();
    }

    private long createContactWithLast(String token, long companyId, String firstName, String lastName) throws Exception {
        MvcResult res = mvc.perform(authed(post("/api/v1/companies/" + companyId + "/contacts"), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"firstName":"%s","lastName":"%s"}
                    """.formatted(firstName, lastName)))
            .andExpect(status().isCreated())
            .andReturn();
        return json.readTree(res.getResponse().getContentAsString()).get("id").asLong();
    }

    private long createFollowup(String token, long contactId, long typeId, String whenAt) throws Exception {
        MvcResult res = mvc.perform(authed(post("/api/v1/followups"), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"contactId":%d,"followupTypeId":%d,"whenAt":"%s"}
                    """.formatted(contactId, typeId, whenAt)))
            .andExpect(status().isCreated())
            .andReturn();
        return json.readTree(res.getResponse().getContentAsString()).get("id").asLong();
    }

    private static MockHttpServletRequestBuilder authed(MockHttpServletRequestBuilder req, String token) {
        return req.header("Authorization", "Bearer " + token);
    }
}
