package com.crm.form;

import com.crm.IntegrationTestBase;
import com.crm.fieldtype.FieldType;
import com.crm.fieldtype.FieldTypeRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MvcResult;

import java.util.UUID;

import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.startsWith;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class FormApiTests extends IntegrationTestBase {

    @Autowired FieldTypeRepository fieldTypes;

    private Long textTypeId;

    @BeforeEach
    void ensureTextFieldType() {
        textTypeId = fieldTypes.findByName("text")
            .orElseGet(() -> fieldTypes.save(new FieldType("text")))
            .getId();
    }

    @Test
    void createFormWithTextField_returnsHydratedResponse() throws Exception {
        String token = signupAndGetToken();

        String body = """
            {
              "name": "Contact Us",
              "fields": [
                {
                  "fieldTypeId": %d,
                  "name": "message",
                  "label": "Message",
                  "placeholder": "How can we help?",
                  "help": "Tell us what you need"
                }
              ]
            }
            """.formatted(textTypeId);

        MvcResult res = mvc.perform(authed(post("/api/v1/forms"), token)
                .contentType(MediaType.APPLICATION_JSON).content(body))
            .andExpect(status().isCreated())
            .andExpect(header().string("Location", startsWith("/api/v1/forms/")))
            .andExpect(jsonPath("$.id").isNumber())
            .andExpect(jsonPath("$.uuid").isString())
            .andExpect(jsonPath("$.name").value("Contact Us"))
            .andExpect(jsonPath("$.active").value(true))
            .andExpect(jsonPath("$.fields", hasSize(1)))
            .andExpect(jsonPath("$.fields[0].name").value("message"))
            .andExpect(jsonPath("$.fields[0].label").value("Message"))
            .andExpect(jsonPath("$.fields[0].placeholder").value("How can we help?"))
            .andExpect(jsonPath("$.fields[0].help").value("Tell us what you need"))
            .andExpect(jsonPath("$.fields[0].fieldTypeName").value("text"))
            .andExpect(jsonPath("$.fields[0].position").value(0))
            .andExpect(jsonPath("$.recordCount").value(0))
            .andReturn();

        long formId = json.readTree(res.getResponse().getContentAsString()).get("id").asLong();

        mvc.perform(authed(get("/api/v1/forms/" + formId), token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.name").value("Contact Us"))
            .andExpect(jsonPath("$.fields[0].label").value("Message"));
    }

    @Test
    void createFormWithoutFields_succeedsWithEmptyFieldList() throws Exception {
        String token = signupAndGetToken();
        mvc.perform(authed(post("/api/v1/forms"), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"name":"Empty","fields":[]}
                    """))
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.fields", hasSize(0)));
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
        long id = json.readTree(createForm(tokenA, "Alpha").getResponse().getContentAsString())
            .get("id").asLong();

        mvc.perform(authed(get("/api/v1/forms/" + id), tokenB))
            .andExpect(status().isNotFound());
    }

    @Test
    void deleteFormRemovesIt() throws Exception {
        String token = signupAndGetToken();
        long id = json.readTree(createForm(token, "Doomed").getResponse().getContentAsString())
            .get("id").asLong();

        mvc.perform(authed(delete("/api/v1/forms/" + id), token))
            .andExpect(status().isNoContent());

        mvc.perform(authed(get("/api/v1/forms/" + id), token))
            .andExpect(status().isNotFound());
    }

    @Test
    void deleteFormFromOtherTenantReturns404() throws Exception {
        String tokenA = signupAndGetToken();
        String tokenB = signupAndGetToken();
        long id = json.readTree(createForm(tokenA, "Alpha").getResponse().getContentAsString())
            .get("id").asLong();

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
                    {"name":"Same","fields":[]}
                    """))
            .andExpect(status().isConflict());
    }

    @Test
    void unknownFieldTypeReturns400() throws Exception {
        String token = signupAndGetToken();
        mvc.perform(authed(post("/api/v1/forms"), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"name":"Bad","fields":[{"fieldTypeId":999999,"name":"x","label":"X"}]}
                    """))
            .andExpect(status().isBadRequest());
    }

    @Test
    void validationRejectsBlankName() throws Exception {
        String token = signupAndGetToken();
        mvc.perform(authed(post("/api/v1/forms"), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"name":"","fields":[]}
                    """))
            .andExpect(status().isBadRequest());
    }

    @Test
    void validationRejectsBlankFieldLabel() throws Exception {
        String token = signupAndGetToken();
        String body = """
            {"name":"x","fields":[{"fieldTypeId":%d,"name":"y","label":""}]}
            """.formatted(textTypeId);
        mvc.perform(authed(post("/api/v1/forms"), token)
                .contentType(MediaType.APPLICATION_JSON).content(body))
            .andExpect(status().isBadRequest());
    }

    @Test
    void requiresAuthentication() throws Exception {
        mvc.perform(get("/api/v1/forms")).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/v1/forms")
                .contentType(MediaType.APPLICATION_JSON).content("{\"name\":\"x\",\"fields\":[]}"))
            .andExpect(status().isUnauthorized());
    }

    private MvcResult createForm(String token, String name) throws Exception {
        return mvc.perform(authed(post("/api/v1/forms"), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"name":"%s","fields":[]}
                    """.formatted(name)))
            .andExpect(status().isCreated())
            .andReturn();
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
        return json.readTree(res.getResponse().getContentAsString()).get("token").asString();
    }

    private static org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder authed(
        org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder req, String token
    ) {
        return req.header("Authorization", "Bearer " + token);
    }
}
