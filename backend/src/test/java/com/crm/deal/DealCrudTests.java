package com.crm.deal;

import com.crm.IntegrationTestBase;
import com.crm.dealstage.DealStageRepository;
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
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class DealCrudTests extends IntegrationTestBase {

    @Autowired DealStageRepository dealStages;

    @Test
    void createListGetUpdateDelete_roundTrip() throws Exception {
        Session s = signupSession();
        long companyId = createCompany(s.token, "Acme");
        long stageId = stageId(s.tenantId, "Discovery");

        MvcResult created = mvc.perform(authed(post("/api/v1/deals"), s.token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"name":"Big Deal","companyId":%d,"dealStageId":%d,"ownerId":%d,
                     "amount":12345.67,"expectedCloseDate":"2026-12-31"}
                    """.formatted(companyId, stageId, s.userId)))
            .andExpect(status().isCreated())
            .andExpect(header().string("Location", startsWith("/api/v1/deals/")))
            .andExpect(jsonPath("$.id").isNumber())
            .andExpect(jsonPath("$.name").value("Big Deal"))
            .andExpect(jsonPath("$.companyId").value(companyId))
            .andExpect(jsonPath("$.dealStageId").value(stageId))
            .andExpect(jsonPath("$.dealStageName").value("Discovery"))
            .andExpect(jsonPath("$.ownerId").value(s.userId))
            .andExpect(jsonPath("$.amount").value(12345.67))
            .andExpect(jsonPath("$.expectedCloseDate").value("2026-12-31"))
            .andExpect(jsonPath("$.contactIds", hasSize(0)))
            .andReturn();
        long dealId = json.readTree(created.getResponse().getContentAsString()).get("id").asLong();

        mvc.perform(authed(get("/api/v1/deals"), s.token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.content[*].id", hasSize(1)));

        mvc.perform(authed(get("/api/v1/deals/" + dealId), s.token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.name").value("Big Deal"));

        long proposalId = stageId(s.tenantId, "Proposal");
        mvc.perform(authed(put("/api/v1/deals/" + dealId), s.token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"name":"Bigger Deal","companyId":%d,"dealStageId":%d,"ownerId":%d}
                    """.formatted(companyId, proposalId, s.userId)))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.name").value("Bigger Deal"))
            .andExpect(jsonPath("$.dealStageName").value("Proposal"));

        mvc.perform(authed(delete("/api/v1/deals/" + dealId), s.token))
            .andExpect(status().isNoContent());

        mvc.perform(authed(get("/api/v1/deals/" + dealId), s.token))
            .andExpect(status().isNotFound());
    }

    @Test
    void boardReturnsAllNonArchivedDeals() throws Exception {
        Session s = signupSession();
        long companyId = createCompany(s.token, "Acme");
        long discovery = stageId(s.tenantId, "Discovery");
        createDeal(s.token, "A", companyId, discovery, s.userId);
        createDeal(s.token, "B", companyId, discovery, s.userId);

        mvc.perform(authed(get("/api/v1/deals/board"), s.token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$[*]", hasSize(2)));
    }

    @Test
    void moveChangesStageAndPosition() throws Exception {
        Session s = signupSession();
        long companyId = createCompany(s.token, "Acme");
        long discovery = stageId(s.tenantId, "Discovery");
        long proposal = stageId(s.tenantId, "Proposal");
        long dealId = createDeal(s.token, "Mover", companyId, discovery, s.userId);

        mvc.perform(authed(patch("/api/v1/deals/" + dealId + "/move"), s.token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"dealStageId":%d,"position":3}
                    """.formatted(proposal)))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.dealStageId").value(proposal))
            .andExpect(jsonPath("$.position").value(3));
    }

    @Test
    void archiveRequiresClosedStage() throws Exception {
        Session s = signupSession();
        long companyId = createCompany(s.token, "Acme");
        long discovery = stageId(s.tenantId, "Discovery");
        long dealId = createDeal(s.token, "X", companyId, discovery, s.userId);

        mvc.perform(authed(post("/api/v1/deals/" + dealId + "/archive"), s.token))
            .andExpect(status().isConflict());
    }

    @Test
    void archiveAndUnarchiveAClosedDeal() throws Exception {
        Session s = signupSession();
        long companyId = createCompany(s.token, "Acme");
        long won = stageId(s.tenantId, "Closed Won");
        long dealId = createDeal(s.token, "Won Deal", companyId, won, s.userId);

        mvc.perform(authed(post("/api/v1/deals/" + dealId + "/archive"), s.token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.archivedAt").isNotEmpty());

        // archive is idempotent
        mvc.perform(authed(post("/api/v1/deals/" + dealId + "/archive"), s.token))
            .andExpect(status().isOk());

        mvc.perform(authed(get("/api/v1/deals/board"), s.token))
            .andExpect(jsonPath("$[*]", hasSize(0)));

        mvc.perform(authed(get("/api/v1/deals").param("archived", "true"), s.token))
            .andExpect(jsonPath("$.content[*].id", hasSize(1)));

        mvc.perform(authed(post("/api/v1/deals/" + dealId + "/unarchive"), s.token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.archivedAt").isEmpty());
    }

    @Test
    void contactIdsAreSyncedOnCreateAndUpdate() throws Exception {
        Session s = signupSession();
        long companyId = createCompany(s.token, "Acme");
        long contactA = createContact(s.token, companyId, "Ada");
        long contactB = createContact(s.token, companyId, "Bea");
        long stageId = stageId(s.tenantId, "Discovery");

        MvcResult res = mvc.perform(authed(post("/api/v1/deals"), s.token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"name":"D","companyId":%d,"dealStageId":%d,"ownerId":%d,"contactIds":[%d,%d]}
                    """.formatted(companyId, stageId, s.userId, contactA, contactB)))
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.contactIds", hasSize(2)))
            .andReturn();
        long dealId = json.readTree(res.getResponse().getContentAsString()).get("id").asLong();

        mvc.perform(authed(put("/api/v1/deals/" + dealId), s.token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"name":"D","companyId":%d,"dealStageId":%d,"ownerId":%d,"contactIds":[%d]}
                    """.formatted(companyId, stageId, s.userId, contactA)))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.contactIds", hasSize(1)))
            .andExpect(jsonPath("$.contactIds[0]").value(contactA));
    }

    @Test
    void createRejectsContactFromAnotherTenant() throws Exception {
        Session a = signupSession();
        Session b = signupSession();
        long aCompany = createCompany(a.token, "Acme A");
        long aContact = createContact(a.token, aCompany, "Ada");

        long bCompany = createCompany(b.token, "Acme B");
        long bStage = stageId(b.tenantId, "Discovery");

        mvc.perform(authed(post("/api/v1/deals"), b.token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"name":"X","companyId":%d,"dealStageId":%d,"ownerId":%d,"contactIds":[%d]}
                    """.formatted(bCompany, bStage, b.userId, aContact)))
            .andExpect(status().isBadRequest());
    }

    @Test
    void createRejectsCompanyFromAnotherTenant() throws Exception {
        Session a = signupSession();
        Session b = signupSession();
        long aCompany = createCompany(a.token, "Acme A");
        long bStage = stageId(b.tenantId, "Discovery");

        mvc.perform(authed(post("/api/v1/deals"), b.token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"name":"X","companyId":%d,"dealStageId":%d,"ownerId":%d}
                    """.formatted(aCompany, bStage, b.userId)))
            .andExpect(status().isNotFound());
    }

    @Test
    void createRejectsStageFromAnotherTenant() throws Exception {
        Session a = signupSession();
        Session b = signupSession();
        long aStage = stageId(a.tenantId, "Discovery");
        long bCompany = createCompany(b.token, "Acme B");

        mvc.perform(authed(post("/api/v1/deals"), b.token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"name":"X","companyId":%d,"dealStageId":%d,"ownerId":%d}
                    """.formatted(bCompany, aStage, b.userId)))
            .andExpect(status().isNotFound());
    }

    @Test
    void createRejectsOwnerFromAnotherTenant() throws Exception {
        Session a = signupSession();
        Session b = signupSession();
        long bCompany = createCompany(b.token, "Acme B");
        long bStage = stageId(b.tenantId, "Discovery");

        mvc.perform(authed(post("/api/v1/deals"), b.token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"name":"X","companyId":%d,"dealStageId":%d,"ownerId":%d}
                    """.formatted(bCompany, bStage, a.userId)))
            .andExpect(status().isNotFound());
    }

    @Test
    void cannotAccessDealOfAnotherTenant() throws Exception {
        Session a = signupSession();
        Session b = signupSession();
        long aCompany = createCompany(a.token, "Acme");
        long aStage = stageId(a.tenantId, "Discovery");
        long dealId = createDeal(a.token, "X", aCompany, aStage, a.userId);

        mvc.perform(authed(get("/api/v1/deals/" + dealId), b.token))
            .andExpect(status().isNotFound());
        mvc.perform(authed(delete("/api/v1/deals/" + dealId), b.token))
            .andExpect(status().isNotFound());
    }

    @Test
    void listIsScopedToCallersTenant() throws Exception {
        Session a = signupSession();
        Session b = signupSession();
        long aCompany = createCompany(a.token, "Acme");
        long aStage = stageId(a.tenantId, "Discovery");
        createDeal(a.token, "X", aCompany, aStage, a.userId);

        mvc.perform(authed(get("/api/v1/deals"), b.token))
            .andExpect(jsonPath("$.content[*].id", hasSize(0)));
    }

    @Test
    void requiresAuthentication() throws Exception {
        mvc.perform(get("/api/v1/deals")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/v1/deals/board")).andExpect(status().isUnauthorized());
    }

    @Test
    void validationRejectsBlankName() throws Exception {
        Session s = signupSession();
        long companyId = createCompany(s.token, "Acme");
        long stageId = stageId(s.tenantId, "Discovery");
        mvc.perform(authed(post("/api/v1/deals"), s.token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"name":"","companyId":%d,"dealStageId":%d,"ownerId":%d}
                    """.formatted(companyId, stageId, s.userId)))
            .andExpect(status().isBadRequest());
    }

    @Test
    void validationRejectsNegativeAmount() throws Exception {
        Session s = signupSession();
        long companyId = createCompany(s.token, "Acme");
        long stageId = stageId(s.tenantId, "Discovery");
        mvc.perform(authed(post("/api/v1/deals"), s.token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"name":"X","companyId":%d,"dealStageId":%d,"ownerId":%d,"amount":-1}
                    """.formatted(companyId, stageId, s.userId)))
            .andExpect(status().isBadRequest());
    }

    @Test
    void listForCompanyReturnsCompanyScopedDeals() throws Exception {
        Session s = signupSession();
        long acme = createCompany(s.token, "Acme");
        long widgets = createCompany(s.token, "Widgets");
        long stageId = stageId(s.tenantId, "Discovery");
        createDeal(s.token, "Acme deal", acme, stageId, s.userId);
        createDeal(s.token, "Widgets deal", widgets, stageId, s.userId);

        mvc.perform(authed(get("/api/v1/companies/" + acme + "/deals"), s.token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$[*]", hasSize(1)))
            .andExpect(jsonPath("$[0].name").value("Acme deal"));
    }

    @Test
    void listForCompanyRejectsAcrossTenants() throws Exception {
        Session a = signupSession();
        Session b = signupSession();
        long aCompany = createCompany(a.token, "Acme");

        mvc.perform(authed(get("/api/v1/companies/" + aCompany + "/deals"), b.token))
            .andExpect(status().isNotFound());
    }

    @Test
    void listForContactReturnsDealContacts() throws Exception {
        Session s = signupSession();
        long companyId = createCompany(s.token, "Acme");
        long contactId = createContact(s.token, companyId, "Ada");
        long stageId = stageId(s.tenantId, "Discovery");

        mvc.perform(authed(post("/api/v1/deals"), s.token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"name":"D","companyId":%d,"dealStageId":%d,"ownerId":%d,"contactIds":[%d]}
                    """.formatted(companyId, stageId, s.userId, contactId)))
            .andExpect(status().isCreated());

        mvc.perform(authed(get("/api/v1/contacts/" + contactId + "/deals"), s.token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$[*]", hasSize(1)));
    }

    @Test
    void listForContactReturnsEmptyWhenNoLinks() throws Exception {
        Session s = signupSession();
        long companyId = createCompany(s.token, "Acme");
        long contactId = createContact(s.token, companyId, "Ada");

        mvc.perform(authed(get("/api/v1/contacts/" + contactId + "/deals"), s.token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$[*]", hasSize(0)));
    }

    @Test
    void listForContactExcludesArchivedDeals() throws Exception {
        Session s = signupSession();
        long companyId = createCompany(s.token, "Acme");
        long contactId = createContact(s.token, companyId, "Ada");
        long won = stageId(s.tenantId, "Closed Won");

        MvcResult res = mvc.perform(authed(post("/api/v1/deals"), s.token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"name":"Won D","companyId":%d,"dealStageId":%d,"ownerId":%d,"contactIds":[%d]}
                    """.formatted(companyId, won, s.userId, contactId)))
            .andExpect(status().isCreated())
            .andReturn();
        long dealId = json.readTree(res.getResponse().getContentAsString()).get("id").asLong();

        mvc.perform(authed(get("/api/v1/contacts/" + contactId + "/deals"), s.token))
            .andExpect(jsonPath("$[*]", hasSize(1)));

        mvc.perform(authed(post("/api/v1/deals/" + dealId + "/archive"), s.token))
            .andExpect(status().isOk());

        mvc.perform(authed(get("/api/v1/contacts/" + contactId + "/deals"), s.token))
            .andExpect(jsonPath("$[*]", hasSize(0)));
    }

    @Test
    void createWithoutContactIdsFieldOmitsContacts() throws Exception {
        Session s = signupSession();
        long companyId = createCompany(s.token, "Acme");
        long stageId = stageId(s.tenantId, "Discovery");

        // contactIds field omitted entirely (null in DTO)
        mvc.perform(authed(post("/api/v1/deals"), s.token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"name":"NoContacts","companyId":%d,"dealStageId":%d,"ownerId":%d}
                    """.formatted(companyId, stageId, s.userId)))
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.contactIds", hasSize(0)));
    }

    @Test
    void createRejectsUnknownContactId() throws Exception {
        Session s = signupSession();
        long companyId = createCompany(s.token, "Acme");
        long stageId = stageId(s.tenantId, "Discovery");

        mvc.perform(authed(post("/api/v1/deals"), s.token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"name":"X","companyId":%d,"dealStageId":%d,"ownerId":%d,"contactIds":[999999]}
                    """.formatted(companyId, stageId, s.userId)))
            .andExpect(status().isBadRequest());
    }

    @Test
    void listForContactRejectsAcrossTenants() throws Exception {
        Session a = signupSession();
        Session b = signupSession();
        long aCompany = createCompany(a.token, "Acme");
        long aContact = createContact(a.token, aCompany, "Ada");

        mvc.perform(authed(get("/api/v1/contacts/" + aContact + "/deals"), b.token))
            .andExpect(status().isNotFound());
    }

    private record Session(String token, long tenantId, long userId) {}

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
        return new Session(tree.get("token").asString(), tree.get("tenantId").asLong(), tree.get("userId").asLong());
    }

    private long stageId(long tenantId, String name) {
        return dealStages.findByTenantIdAndName(tenantId, name).orElseThrow().getId();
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

    private long createDeal(String token, String name, long companyId, long stageId, long ownerId) throws Exception {
        MvcResult res = mvc.perform(authed(post("/api/v1/deals"), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"name":"%s","companyId":%d,"dealStageId":%d,"ownerId":%d}
                    """.formatted(name, companyId, stageId, ownerId)))
            .andExpect(status().isCreated())
            .andReturn();
        return json.readTree(res.getResponse().getContentAsString()).get("id").asLong();
    }

    private static MockHttpServletRequestBuilder authed(MockHttpServletRequestBuilder req, String token) {
        return req.header("Authorization", "Bearer " + token);
    }
}
