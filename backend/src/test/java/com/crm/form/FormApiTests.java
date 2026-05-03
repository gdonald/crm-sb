package com.crm.form;

import com.crm.IntegrationTestBase;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MvcResult;

import java.util.UUID;

import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.startsWith;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class FormApiTests extends IntegrationTestBase {

    @Test
    void createForm_returnsInactiveFormWithEmptyFields() throws Exception {
        String token = signupAndGetToken();
        MvcResult res = mvc.perform(authed(post("/api/v1/forms"), token)
                .contentType(MediaType.APPLICATION_JSON).content("""
                    {"name":"Contact Us"}
                    """))
            .andExpect(status().isCreated())
            .andExpect(header().string("Location", startsWith("/api/v1/forms/")))
            .andExpect(jsonPath("$.id").isNumber())
            .andExpect(jsonPath("$.name").value("Contact Us"))
            .andExpect(jsonPath("$.active").value(false))
            .andExpect(jsonPath("$.groups", hasSize(0)))
            .andExpect(jsonPath("$.recordCount").value(0))
            .andReturn();

        long formId = json.readTree(res.getResponse().getContentAsString()).get("id").asLong();
        mvc.perform(authed(get("/api/v1/forms/" + formId), token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.name").value("Contact Us"))
            .andExpect(jsonPath("$.active").value(false));
    }

    @Test
    void listFormsReturnsEmptyPageForFreshTenant() throws Exception {
        String token = signupAndGetToken();
        mvc.perform(authed(get("/api/v1/forms"), token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.content", hasSize(0)));
    }

    @Test
    void listFormsReturnsFormsForCurrentTenantOnly() throws Exception {
        String tokenA = signupAndGetToken();
        String tokenB = signupAndGetToken();
        createForm(tokenA, "Alpha");
        createForm(tokenA, "Beta");
        createForm(tokenB, "Gamma");

        mvc.perform(authed(get("/api/v1/forms"), tokenA))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.content", hasSize(2)));

        mvc.perform(authed(get("/api/v1/forms"), tokenB))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.content", hasSize(1)))
            .andExpect(jsonPath("$.content[0].name").value("Gamma"));
    }

    @Test
    void getFormFromOtherTenantReturns404() throws Exception {
        String tokenA = signupAndGetToken();
        String tokenB = signupAndGetToken();
        long id = createForm(tokenA, "Alpha");
        mvc.perform(authed(get("/api/v1/forms/" + id), tokenB))
            .andExpect(status().isNotFound());
    }

    @Test
    void deleteFormRemovesIt() throws Exception {
        String token = signupAndGetToken();
        long id = createForm(token, "Doomed");
        mvc.perform(authed(delete("/api/v1/forms/" + id), token))
            .andExpect(status().isNoContent());
        mvc.perform(authed(get("/api/v1/forms/" + id), token))
            .andExpect(status().isNotFound());
    }

    @Test
    void deleteFormFromOtherTenantReturns404() throws Exception {
        String tokenA = signupAndGetToken();
        String tokenB = signupAndGetToken();
        long id = createForm(tokenA, "Alpha");
        mvc.perform(authed(delete("/api/v1/forms/" + id), tokenB))
            .andExpect(status().isNotFound());
    }

    @Test
    void duplicateFormNameForSameTenantReturns409() throws Exception {
        String token = signupAndGetToken();
        createForm(token, "Same");
        mvc.perform(authed(post("/api/v1/forms"), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"name":"Same"}
                    """))
            .andExpect(status().isConflict());
    }

    @Test
    void validationRejectsBlankName() throws Exception {
        String token = signupAndGetToken();
        mvc.perform(authed(post("/api/v1/forms"), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"name":""}
                    """))
            .andExpect(status().isBadRequest());
    }

    @Test
    void requiresAuthentication() throws Exception {
        mvc.perform(get("/api/v1/forms")).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/v1/forms")
                .contentType(MediaType.APPLICATION_JSON).content("{\"name\":\"x\"}"))
            .andExpect(status().isUnauthorized());
        mvc.perform(patch("/api/v1/forms/1")
                .contentType(MediaType.APPLICATION_JSON).content("{}"))
            .andExpect(status().isUnauthorized());
    }

    @Test
    void patchRenamesFormWhenInactive() throws Exception {
        String token = signupAndGetToken();
        long id = createForm(token, "Original");
        mvc.perform(authed(patch("/api/v1/forms/" + id), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"name":"Renamed"}
                    """))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.name").value("Renamed"));
    }

    @Test
    void patchActivatesAndDeactivates() throws Exception {
        String token = signupAndGetToken();
        long id = createForm(token, "Toggle");

        mvc.perform(authed(patch("/api/v1/forms/" + id), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"active":true}
                    """))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.active").value(true));

        mvc.perform(authed(patch("/api/v1/forms/" + id), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"active":false}
                    """))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.active").value(false));
    }

    @Test
    void patchRenameWhileActiveReturns409() throws Exception {
        String token = signupAndGetToken();
        long id = createForm(token, "Locked");
        activate(token, id);
        mvc.perform(authed(patch("/api/v1/forms/" + id), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"name":"NewName"}
                    """))
            .andExpect(status().isConflict());
    }

    @Test
    void patchSameNameWhenActiveIsNoop() throws Exception {
        String token = signupAndGetToken();
        long id = createForm(token, "Stable");
        activate(token, id);
        mvc.perform(authed(patch("/api/v1/forms/" + id), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"name":"Stable"}
                    """))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.active").value(true));
    }

    @Test
    void patchRenameToDuplicateReturns409() throws Exception {
        String token = signupAndGetToken();
        createForm(token, "Taken");
        long id = createForm(token, "Mine");
        mvc.perform(authed(patch("/api/v1/forms/" + id), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"name":"Taken"}
                    """))
            .andExpect(status().isConflict());
    }

    @Test
    void patchUnknownFormReturns404() throws Exception {
        String token = signupAndGetToken();
        mvc.perform(authed(patch("/api/v1/forms/999999"), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"name":"x"}
                    """))
            .andExpect(status().isNotFound());
    }

    @Test
    void patchOtherTenantFormReturns404() throws Exception {
        String tokenA = signupAndGetToken();
        String tokenB = signupAndGetToken();
        long id = createForm(tokenA, "A");
        mvc.perform(authed(patch("/api/v1/forms/" + id), tokenB)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"name":"x"}
                    """))
            .andExpect(status().isNotFound());
    }

    @Test
    void patchActiveSameValue_isNoop() throws Exception {
        String token = signupAndGetToken();
        long id = createForm(token, "Idle");
        mvc.perform(authed(patch("/api/v1/forms/" + id), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"active":false}
                    """))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.active").value(false));
    }

    @Test
    void patchEmptyBodyReturnsCurrentState() throws Exception {
        String token = signupAndGetToken();
        long id = createForm(token, "Untouched");
        mvc.perform(authed(patch("/api/v1/forms/" + id), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{}"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.name").value("Untouched"))
            .andExpect(jsonPath("$.active").value(false));
    }

    @Test
    void patchBlankNameReturns400() throws Exception {
        String token = signupAndGetToken();
        long id = createForm(token, "Original");
        mvc.perform(authed(patch("/api/v1/forms/" + id), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"name":""}
                    """))
            .andExpect(status().isBadRequest());
    }

    private long createForm(String token, String name) throws Exception {
        MvcResult res = mvc.perform(authed(post("/api/v1/forms"), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"name":"%s"}
                    """.formatted(name)))
            .andExpect(status().isCreated())
            .andReturn();
        return json.readTree(res.getResponse().getContentAsString()).get("id").asLong();
    }

    private void activate(String token, long id) throws Exception {
        mvc.perform(authed(patch("/api/v1/forms/" + id), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"active":true}
                    """))
            .andExpect(status().isOk());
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
        return json.readTree(res.getResponse().getContentAsString()).get("token").asString();
    }

    private static org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder authed(
        org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder req, String token
    ) {
        return req.header("Authorization", "Bearer " + token);
    }
}
