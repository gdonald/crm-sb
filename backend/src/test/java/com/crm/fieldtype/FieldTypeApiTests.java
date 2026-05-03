package com.crm.fieldtype;

import com.crm.IntegrationTestBase;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MvcResult;

import java.util.UUID;

import static org.hamcrest.Matchers.greaterThanOrEqualTo;
import static org.hamcrest.Matchers.hasItem;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class FieldTypeApiTests extends IntegrationTestBase {

    @Autowired FieldTypeRepository fieldTypes;

    @BeforeEach
    void ensureTextFieldType() {
        if (!fieldTypes.existsByName("text")) {
            fieldTypes.save(new FieldType("text"));
        }
    }

    @Test
    void listReturnsSeededFieldTypes() throws Exception {
        String token = signupAndGetToken();
        mvc.perform(get("/api/v1/field-types").header("Authorization", "Bearer " + token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.length()").value(greaterThanOrEqualTo(1)))
            .andExpect(jsonPath("$[*].name", hasItem("text")));
    }

    @Test
    void requiresAuthentication() throws Exception {
        mvc.perform(get("/api/v1/field-types")).andExpect(status().isUnauthorized());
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
}
