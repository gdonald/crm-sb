package com.crm.formgrouprow;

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
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class FormGroupRowApiTests extends IntegrationTestBase {

    @Autowired FieldTypeRepository fieldTypes;

    private Long textTypeId;

    @BeforeEach
    void ensureTextType() {
        textTypeId = fieldTypes.findByName("text")
            .orElseGet(() -> fieldTypes.save(new FieldType("text"))).getId();
    }

    @Test
    void addRow_returnsCreatedRowAtNextPosition() throws Exception {
        String token = signupAndGetToken();
        long formId = createForm(token, "F");
        long groupId = addGroup(token, formId);

        mvc.perform(authed(post("/api/v1/forms/" + formId + "/groups/" + groupId + "/rows"), token))
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.id").isNumber())
            .andExpect(jsonPath("$.position").value(0))
            .andExpect(jsonPath("$.fields", hasSize(0)));

        mvc.perform(authed(post("/api/v1/forms/" + formId + "/groups/" + groupId + "/rows"), token))
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.position").value(1));
    }

    @Test
    void addRow_unknownGroup_returns404() throws Exception {
        String token = signupAndGetToken();
        long formId = createForm(token, "F");
        mvc.perform(authed(post("/api/v1/forms/" + formId + "/groups/999999/rows"), token))
            .andExpect(status().isNotFound());
    }

    @Test
    void addRow_unknownForm_returns404() throws Exception {
        String token = signupAndGetToken();
        mvc.perform(authed(post("/api/v1/forms/999999/groups/1/rows"), token))
            .andExpect(status().isNotFound());
    }

    @Test
    void addRow_otherTenant_returns404() throws Exception {
        String tokenA = signupAndGetToken();
        String tokenB = signupAndGetToken();
        long formId = createForm(tokenA, "A");
        long groupId = addGroup(tokenA, formId);
        mvc.perform(authed(post("/api/v1/forms/" + formId + "/groups/" + groupId + "/rows"), tokenB))
            .andExpect(status().isNotFound());
    }

    @Test
    void addRow_activeForm_returns409() throws Exception {
        String token = signupAndGetToken();
        long formId = createForm(token, "F");
        long groupId = addGroup(token, formId);
        activate(token, formId);
        mvc.perform(authed(post("/api/v1/forms/" + formId + "/groups/" + groupId + "/rows"), token))
            .andExpect(status().isConflict());
    }

    @Test
    void deleteRow_compactsRemainingPositions() throws Exception {
        String token = signupAndGetToken();
        long formId = createForm(token, "F");
        long groupId = addGroup(token, formId);
        long r1 = addRow(token, formId, groupId);
        long r2 = addRow(token, formId, groupId);
        long r3 = addRow(token, formId, groupId);

        mvc.perform(authed(delete("/api/v1/forms/" + formId + "/groups/" + groupId + "/rows/" + r2), token))
            .andExpect(status().isNoContent());

        mvc.perform(authed(get("/api/v1/forms/" + formId), token))
            .andExpect(jsonPath("$.groups[0].rows", hasSize(2)))
            .andExpect(jsonPath("$.groups[0].rows[0].id").value(r1))
            .andExpect(jsonPath("$.groups[0].rows[0].position").value(0))
            .andExpect(jsonPath("$.groups[0].rows[1].id").value(r3))
            .andExpect(jsonPath("$.groups[0].rows[1].position").value(1));
    }

    @Test
    void deleteRow_withSubmittedRecords_returns409() throws Exception {
        String token = signupAndGetToken();
        long formId = createForm(token, "F");
        long groupId = addGroup(token, formId);
        long rowId = addRow(token, formId, groupId);
        long fieldId = addTextField(token, formId, rowId, "msg", "Message");
        mvc.perform(authed(post("/api/v1/forms/" + formId + "/records"), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"values":[{"formFieldId":%d,"value":"hi"}]}
                    """.formatted(fieldId)))
            .andExpect(status().isCreated());
        mvc.perform(authed(delete("/api/v1/forms/" + formId + "/groups/" + groupId + "/rows/" + rowId), token))
            .andExpect(status().isConflict());
    }

    @Test
    void deleteRow_unknownRow_returns404() throws Exception {
        String token = signupAndGetToken();
        long formId = createForm(token, "F");
        long groupId = addGroup(token, formId);
        mvc.perform(authed(delete("/api/v1/forms/" + formId + "/groups/" + groupId + "/rows/999999"), token))
            .andExpect(status().isNotFound());
    }

    @Test
    void deleteRow_unknownGroup_returns404() throws Exception {
        String token = signupAndGetToken();
        long formId = createForm(token, "F");
        mvc.perform(authed(delete("/api/v1/forms/" + formId + "/groups/999999/rows/1"), token))
            .andExpect(status().isNotFound());
    }

    @Test
    void deleteRow_activeForm_returns409() throws Exception {
        String token = signupAndGetToken();
        long formId = createForm(token, "F");
        long groupId = addGroup(token, formId);
        long rowId = addRow(token, formId, groupId);
        activate(token, formId);
        mvc.perform(authed(delete("/api/v1/forms/" + formId + "/groups/" + groupId + "/rows/" + rowId), token))
            .andExpect(status().isConflict());
    }

    @Test
    void reorderRows_changesPositions() throws Exception {
        String token = signupAndGetToken();
        long formId = createForm(token, "F");
        long groupId = addGroup(token, formId);
        long a = addRow(token, formId, groupId);
        long b = addRow(token, formId, groupId);
        long c = addRow(token, formId, groupId);

        mvc.perform(authed(put("/api/v1/forms/" + formId + "/groups/" + groupId + "/rows/order"), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"rowIds":[%d,%d,%d]}
                    """.formatted(c, a, b)))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.rows[0].id").value(c))
            .andExpect(jsonPath("$.rows[1].id").value(a))
            .andExpect(jsonPath("$.rows[2].id").value(b));
    }

    @Test
    void reorderRows_keepingOrder_isNoop() throws Exception {
        String token = signupAndGetToken();
        long formId = createForm(token, "F");
        long groupId = addGroup(token, formId);
        long a = addRow(token, formId, groupId);
        long b = addRow(token, formId, groupId);
        mvc.perform(authed(put("/api/v1/forms/" + formId + "/groups/" + groupId + "/rows/order"), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"rowIds":[%d,%d]}
                    """.formatted(a, b)))
            .andExpect(status().isOk());
    }

    @Test
    void reorderRows_mismatchedList_returns400() throws Exception {
        String token = signupAndGetToken();
        long formId = createForm(token, "F");
        long groupId = addGroup(token, formId);
        long a = addRow(token, formId, groupId);
        addRow(token, formId, groupId);
        mvc.perform(authed(put("/api/v1/forms/" + formId + "/groups/" + groupId + "/rows/order"), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"rowIds":[%d]}
                    """.formatted(a)))
            .andExpect(status().isBadRequest());
    }

    @Test
    void reorderRows_unknownIdInList_returns400() throws Exception {
        String token = signupAndGetToken();
        long formId = createForm(token, "F");
        long groupId = addGroup(token, formId);
        long a = addRow(token, formId, groupId);
        addRow(token, formId, groupId);
        mvc.perform(authed(put("/api/v1/forms/" + formId + "/groups/" + groupId + "/rows/order"), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"rowIds":[%d,999999]}
                    """.formatted(a)))
            .andExpect(status().isBadRequest());
    }

    @Test
    void reorderRows_activeForm_returns409() throws Exception {
        String token = signupAndGetToken();
        long formId = createForm(token, "F");
        long groupId = addGroup(token, formId);
        long a = addRow(token, formId, groupId);
        activate(token, formId);
        mvc.perform(authed(put("/api/v1/forms/" + formId + "/groups/" + groupId + "/rows/order"), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"rowIds":[%d]}
                    """.formatted(a)))
            .andExpect(status().isConflict());
    }

    @Test
    void requiresAuthentication() throws Exception {
        mvc.perform(post("/api/v1/forms/1/groups/1/rows"))
            .andExpect(status().isUnauthorized());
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

    private long addGroup(String token, long formId) throws Exception {
        MvcResult res = mvc.perform(authed(post("/api/v1/forms/" + formId + "/groups"), token)
                .contentType(MediaType.APPLICATION_JSON).content("{}"))
            .andExpect(status().isCreated())
            .andReturn();
        return json.readTree(res.getResponse().getContentAsString()).get("id").asLong();
    }

    private long addTextField(String token, long formId, long rowId, String name, String label) throws Exception {
        MvcResult res = mvc.perform(authed(post("/api/v1/forms/" + formId + "/rows/" + rowId + "/fields"), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"fieldTypeId":%d,"name":"%s","label":"%s","placeholder":"","help":""}
                    """.formatted(textTypeId, name, label)))
            .andExpect(status().isCreated())
            .andReturn();
        return json.readTree(res.getResponse().getContentAsString()).get("id").asLong();
    }

    private long addRow(String token, long formId, long groupId) throws Exception {
        MvcResult res = mvc.perform(authed(post("/api/v1/forms/" + formId + "/groups/" + groupId + "/rows"), token))
            .andExpect(status().isCreated())
            .andReturn();
        return json.readTree(res.getResponse().getContentAsString()).get("id").asLong();
    }

    private void activate(String token, long formId) throws Exception {
        mvc.perform(authed(patch("/api/v1/forms/" + formId), token)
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
