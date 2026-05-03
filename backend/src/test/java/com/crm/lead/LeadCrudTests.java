package com.crm.lead;

import com.crm.IntegrationTestBase;
import com.crm.contact.ContactRepository;
import com.crm.leadstatus.LeadStatusRepository;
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

class LeadCrudTests extends IntegrationTestBase {

    @Autowired LeadStatusRepository leadStatuses;
    @Autowired LeadRepository leadRepo;
    @Autowired ContactRepository contactRepo;

    @Test
    void createListGetUpdateDelete_roundTrip() throws Exception {
        Session s = signupSession();

        MvcResult created = mvc.perform(authed(post("/api/v1/leads"), s.token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"firstName":"Ada","lastName":"Lovelace","companyName":"Acme",
                     "email":"ada@example.test","phone":"555-1212"}
                    """))
            .andExpect(status().isCreated())
            .andExpect(header().string("Location", startsWith("/api/v1/leads/")))
            .andExpect(jsonPath("$.id").isNumber())
            .andExpect(jsonPath("$.firstName").value("Ada"))
            .andExpect(jsonPath("$.lastName").value("Lovelace"))
            .andExpect(jsonPath("$.companyName").value("Acme"))
            .andExpect(jsonPath("$.email").value("ada@example.test"))
            .andExpect(jsonPath("$.phone").value("555-1212"))
            .andExpect(jsonPath("$.leadStatusName").value("new"))
            .andReturn();
        long leadId = json.readTree(created.getResponse().getContentAsString()).get("id").asLong();

        mvc.perform(authed(get("/api/v1/leads"), s.token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.content[*].id", hasSize(1)));

        mvc.perform(authed(get("/api/v1/leads/" + leadId), s.token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.firstName").value("Ada"));

        long contactedStatusId = statusId(s.tenantId, "contacted");
        mvc.perform(authed(put("/api/v1/leads/" + leadId), s.token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"firstName":"Ada","lastName":"Byron","companyName":"Acme",
                     "email":"ada@example.test","phone":"555-1212","leadStatusId":%d}
                    """.formatted(contactedStatusId)))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.lastName").value("Byron"))
            .andExpect(jsonPath("$.leadStatusId").value(contactedStatusId))
            .andExpect(jsonPath("$.leadStatusName").value("contacted"));

        mvc.perform(authed(delete("/api/v1/leads/" + leadId), s.token))
            .andExpect(status().isNoContent());

        mvc.perform(authed(get("/api/v1/leads/" + leadId), s.token))
            .andExpect(status().isNotFound());
    }

    @Test
    void listFiltersByLeadStatusId() throws Exception {
        Session s = signupSession();
        long newId = statusId(s.tenantId, "new");
        long qualifiedId = statusId(s.tenantId, "qualified");

        createLead(s.token, "Ada", "Lovelace", null);
        createLead(s.token, "Bea", "Arthur", qualifiedId);

        mvc.perform(authed(get("/api/v1/leads").param("leadStatusId", String.valueOf(qualifiedId)), s.token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.content[*].id", hasSize(1)))
            .andExpect(jsonPath("$.content[0].leadStatusId").value(qualifiedId));

        mvc.perform(authed(get("/api/v1/leads").param("leadStatusId", String.valueOf(newId)), s.token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.content[*].id", hasSize(1)))
            .andExpect(jsonPath("$.content[0].leadStatusName").value("new"));
    }

    @Test
    void listIsScopedToCallersTenant() throws Exception {
        Session a = signupSession();
        Session b = signupSession();
        createLead(a.token, "Ada", "Lovelace", null);

        mvc.perform(authed(get("/api/v1/leads"), b.token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.content[*].id", hasSize(0)));
    }

    @Test
    void cannotAccessLeadOfAnotherTenant() throws Exception {
        Session a = signupSession();
        Session b = signupSession();
        long lid = createLead(a.token, "Ada", "Lovelace", null);

        mvc.perform(authed(get("/api/v1/leads/" + lid), b.token))
            .andExpect(status().isNotFound());
        mvc.perform(authed(delete("/api/v1/leads/" + lid), b.token))
            .andExpect(status().isNotFound());
        long bStatus = statusId(b.tenantId, "new");
        mvc.perform(authed(put("/api/v1/leads/" + lid), b.token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"firstName":"x","lastName":"y","email":"x@y.test","leadStatusId":%d}
                    """.formatted(bStatus)))
            .andExpect(status().isNotFound());
    }

    @Test
    void createRejectsLeadStatusFromAnotherTenant() throws Exception {
        Session a = signupSession();
        Session b = signupSession();
        long aStatus = statusId(a.tenantId, "qualified");

        mvc.perform(authed(post("/api/v1/leads"), b.token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"firstName":"X","lastName":"Y","email":"x@y.test","leadStatusId":%d}
                    """.formatted(aStatus)))
            .andExpect(status().isNotFound());
    }

    @Test
    void updateRejectsLeadStatusFromAnotherTenant() throws Exception {
        Session a = signupSession();
        Session b = signupSession();
        long lid = createLead(b.token, "Bob", "Bee", null);
        long aStatus = statusId(a.tenantId, "qualified");

        mvc.perform(authed(put("/api/v1/leads/" + lid), b.token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"firstName":"Bob","lastName":"Bee","email":"b@b.test","leadStatusId":%d}
                    """.formatted(aStatus)))
            .andExpect(status().isNotFound());
    }

    @Test
    void requiresAuthentication() throws Exception {
        mvc.perform(get("/api/v1/leads")).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/v1/leads")
                .contentType(MediaType.APPLICATION_JSON).content("{}"))
            .andExpect(status().isUnauthorized());
    }

    @Test
    void validationRejectsMissingLastName() throws Exception {
        Session s = signupSession();
        mvc.perform(authed(post("/api/v1/leads"), s.token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"firstName":"Ada","email":"a@b.test"}
                    """))
            .andExpect(status().isBadRequest());
    }

    @Test
    void validationRejectsMissingEmailAndPhone() throws Exception {
        Session s = signupSession();
        mvc.perform(authed(post("/api/v1/leads"), s.token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"firstName":"Ada","lastName":"Lovelace"}
                    """))
            .andExpect(status().isBadRequest());
    }

    @Test
    void createAcceptsPhoneOnlyContact() throws Exception {
        Session s = signupSession();
        mvc.perform(authed(post("/api/v1/leads"), s.token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"firstName":"Ada","lastName":"Lovelace","phone":"555-1212"}
                    """))
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.phone").value("555-1212"));
    }

    @Test
    void createDefaultsLeadStatusToNew() throws Exception {
        Session s = signupSession();
        long expected = statusId(s.tenantId, "new");

        mvc.perform(authed(post("/api/v1/leads"), s.token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"firstName":"Ada","lastName":"Lovelace","email":"a@b.test"}
                    """))
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.leadStatusId").value(expected))
            .andExpect(jsonPath("$.leadStatusName").value("new"));
    }

    @Test
    void updateRejectsBlankEmailAndPhone() throws Exception {
        Session s = signupSession();
        long lid = createLead(s.token, "Ada", "Lovelace", null);
        long contactedId = statusId(s.tenantId, "contacted");

        mvc.perform(authed(put("/api/v1/leads/" + lid), s.token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"firstName":"Ada","lastName":"Lovelace","leadStatusId":%d}
                    """.formatted(contactedId)))
            .andExpect(status().isBadRequest());
    }

    @Test
    void convertCreatesCompanyAndContactAndMarksLeadConverted() throws Exception {
        Session s = signupSession();
        long lid = createLeadFull(s.token, "Ada", "Lovelace", "Acme", "ada@example.test", "555-1212", null);

        MvcResult res = mvc.perform(authed(post("/api/v1/leads/" + lid + "/convert"), s.token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.leadId").value(lid))
            .andExpect(jsonPath("$.companyId").isNumber())
            .andExpect(jsonPath("$.contactId").isNumber())
            .andReturn();
        JsonNode body = json.readTree(res.getResponse().getContentAsString());
        long companyId = body.get("companyId").asLong();
        long contactId = body.get("contactId").asLong();

        mvc.perform(authed(get("/api/v1/companies/" + companyId), s.token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.name").value("Acme"));
        mvc.perform(authed(get("/api/v1/contacts/" + contactId), s.token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.firstName").value("Ada"))
            .andExpect(jsonPath("$.lastName").value("Lovelace"))
            .andExpect(jsonPath("$.email").value("ada@example.test"));
        mvc.perform(authed(get("/api/v1/leads/" + lid), s.token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.leadStatusName").value("converted"));
    }

    @Test
    void convertReusesExistingCompanyByName() throws Exception {
        Session s = signupSession();

        MvcResult firstCompany = mvc.perform(authed(post("/api/v1/companies"), s.token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"name":"Acme"}
                    """))
            .andExpect(status().isCreated())
            .andReturn();
        long existingCompanyId = json.readTree(firstCompany.getResponse().getContentAsString()).get("id").asLong();

        long lid = createLeadFull(s.token, "Ada", "Lovelace", "Acme", "ada@example.test", null, null);

        MvcResult res = mvc.perform(authed(post("/api/v1/leads/" + lid + "/convert"), s.token))
            .andExpect(status().isOk())
            .andReturn();
        long companyId = json.readTree(res.getResponse().getContentAsString()).get("companyId").asLong();
        org.junit.jupiter.api.Assertions.assertEquals(existingCompanyId, companyId);
    }

    @Test
    void convertRequiresCompanyName() throws Exception {
        Session s = signupSession();
        long lid = createLeadFull(s.token, "Ada", "Lovelace", null, "ada@example.test", null, null);

        mvc.perform(authed(post("/api/v1/leads/" + lid + "/convert"), s.token))
            .andExpect(status().isBadRequest());
    }

    @Test
    void convertRequiresFirstName() throws Exception {
        Session s = signupSession();
        long lid = createLeadFull(s.token, null, "Lovelace", "Acme", "ada@example.test", null, null);

        mvc.perform(authed(post("/api/v1/leads/" + lid + "/convert"), s.token))
            .andExpect(status().isBadRequest());
    }

    @Test
    void convertRejectsAlreadyConvertedLead() throws Exception {
        Session s = signupSession();
        long convertedStatus = statusId(s.tenantId, "converted");
        long lid = createLeadFull(s.token, "Ada", "Lovelace", "Acme", "ada@example.test", null, convertedStatus);

        mvc.perform(authed(post("/api/v1/leads/" + lid + "/convert"), s.token))
            .andExpect(status().isConflict());
    }

    @Test
    void updatePreservesStatusWhenLeadStatusIdUnchanged() throws Exception {
        Session s = signupSession();
        long lid = createLead(s.token, "Ada", "Lovelace", null);
        long newId = statusId(s.tenantId, "new");

        mvc.perform(authed(put("/api/v1/leads/" + lid), s.token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"firstName":"Ada","lastName":"Lovelace","email":"x@y.test","leadStatusId":%d}
                    """.formatted(newId)))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.leadStatusName").value("new"));
    }

    @Test
    void convertRejectsBlankCompanyNameString() throws Exception {
        Session s = signupSession();
        long lid = createLeadFull(s.token, "Ada", "Lovelace", "", "ada@example.test", null, null);

        mvc.perform(authed(post("/api/v1/leads/" + lid + "/convert"), s.token))
            .andExpect(status().isBadRequest());
    }

    @Test
    void createAcceptsBlankEmailWhenPhonePresent() throws Exception {
        Session s = signupSession();
        mvc.perform(authed(post("/api/v1/leads"), s.token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"firstName":"Ada","lastName":"Lovelace","email":"","phone":"555-1212"}
                    """))
            .andExpect(status().isCreated());
    }

    @Test
    void createRejectsBlankEmailAndBlankPhone() throws Exception {
        Session s = signupSession();
        mvc.perform(authed(post("/api/v1/leads"), s.token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"firstName":"Ada","lastName":"Lovelace","email":"","phone":""}
                    """))
            .andExpect(status().isBadRequest());
    }

    @Test
    void updateAcceptsBlankEmailWhenPhonePresent() throws Exception {
        Session s = signupSession();
        long lid = createLead(s.token, "Ada", "Lovelace", null);
        long newId = statusId(s.tenantId, "new");

        mvc.perform(authed(put("/api/v1/leads/" + lid), s.token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"firstName":"Ada","lastName":"Lovelace","email":"","phone":"555-1212","leadStatusId":%d}
                    """.formatted(newId)))
            .andExpect(status().isOk());
    }

    @Test
    void leadEntityExposesTenantId() throws Exception {
        Session s = signupSession();
        long lid = createLead(s.token, "Ada", "Lovelace", null);
        Lead saved = leadRepo.findById(lid).orElseThrow();
        org.junit.jupiter.api.Assertions.assertEquals(s.tenantId, saved.getTenantId());
    }

    @Test
    void createReturns404WhenDefaultNewStatusIsMissing() throws Exception {
        Session s = signupSession();
        long newId = statusId(s.tenantId, "new");
        leadStatuses.deleteById(newId);

        mvc.perform(authed(post("/api/v1/leads"), s.token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"firstName":"Ada","lastName":"Lovelace","email":"a@b.test"}
                    """))
            .andExpect(status().isNotFound());
    }

    @Test
    void convertReturns404WhenConvertedStatusIsMissing() throws Exception {
        Session s = signupSession();
        long lid = createLeadFull(s.token, "Ada", "Lovelace", "Acme", "ada@example.test", null, null);

        long convertedId = statusId(s.tenantId, "converted");
        leadStatuses.deleteById(convertedId);

        mvc.perform(authed(post("/api/v1/leads/" + lid + "/convert"), s.token))
            .andExpect(status().isNotFound());
    }

    @Test
    void deleteRejectsLeadConvertedToContact() throws Exception {
        Session s = signupSession();
        long lid = createLeadFull(s.token, "Ada", "Lovelace", "Acme", "ada@example.test", null, null);
        mvc.perform(authed(post("/api/v1/leads/" + lid + "/convert"), s.token))
            .andExpect(status().isOk());

        mvc.perform(authed(delete("/api/v1/leads/" + lid), s.token))
            .andExpect(status().isConflict());

        mvc.perform(authed(get("/api/v1/leads/" + lid), s.token))
            .andExpect(status().isOk());
    }

    @Test
    void convertedFlagIsExposedInListAndGet() throws Exception {
        Session s = signupSession();
        long lid = createLeadFull(s.token, "Ada", "Lovelace", "Acme", "ada@example.test", null, null);

        mvc.perform(authed(get("/api/v1/leads/" + lid), s.token))
            .andExpect(jsonPath("$.converted").value(false));

        mvc.perform(authed(post("/api/v1/leads/" + lid + "/convert"), s.token))
            .andExpect(status().isOk());

        mvc.perform(authed(get("/api/v1/leads/" + lid), s.token))
            .andExpect(jsonPath("$.converted").value(true));
    }

    @Test
    void convertedContactCarriesLeadIdBackReference() throws Exception {
        Session s = signupSession();
        long lid = createLeadFull(s.token, "Ada", "Lovelace", "Acme", "ada@example.test", null, null);
        MvcResult res = mvc.perform(authed(post("/api/v1/leads/" + lid + "/convert"), s.token))
            .andExpect(status().isOk())
            .andReturn();
        long contactId = json.readTree(res.getResponse().getContentAsString()).get("contactId").asLong();

        com.crm.contact.Contact contact = contactRepo.findById(contactId).orElseThrow();
        org.junit.jupiter.api.Assertions.assertEquals(lid, contact.getLeadId());
    }

    @Test
    void convertCannotReachAcrossTenants() throws Exception {
        Session a = signupSession();
        Session b = signupSession();
        long lid = createLeadFull(a.token, "Ada", "Lovelace", "Acme", "ada@example.test", null, null);

        mvc.perform(authed(post("/api/v1/leads/" + lid + "/convert"), b.token))
            .andExpect(status().isNotFound());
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

    private long statusId(long tenantId, String name) {
        return leadStatuses.findByTenantIdAndName(tenantId, name).orElseThrow().getId();
    }

    private long createLead(String token, String first, String last, Long statusId) throws Exception {
        return createLeadFull(token, first, last, null, "x@y.test", null, statusId);
    }

    private long createLeadFull(String token, String first, String last,
                                String companyName, String email, String phone, Long statusId) throws Exception {
        StringBuilder b = new StringBuilder("{");
        if (first != null) b.append("\"firstName\":\"").append(first).append("\",");
        b.append("\"lastName\":\"").append(last).append("\"");
        if (companyName != null) b.append(",\"companyName\":\"").append(companyName).append("\"");
        if (email != null) b.append(",\"email\":\"").append(email).append("\"");
        if (phone != null) b.append(",\"phone\":\"").append(phone).append("\"");
        if (statusId != null) b.append(",\"leadStatusId\":").append(statusId);
        b.append("}");
        MvcResult res = mvc.perform(authed(post("/api/v1/leads"), token)
                .contentType(MediaType.APPLICATION_JSON).content(b.toString()))
            .andExpect(status().isCreated())
            .andReturn();
        return json.readTree(res.getResponse().getContentAsString()).get("id").asLong();
    }

    private static MockHttpServletRequestBuilder authed(MockHttpServletRequestBuilder req, String token) {
        return req.header("Authorization", "Bearer " + token);
    }
}
