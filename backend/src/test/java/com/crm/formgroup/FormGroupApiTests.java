package com.crm.formgroup;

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
import static org.hamcrest.Matchers.nullValue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class FormGroupApiTests extends IntegrationTestBase {

    @Autowired FieldTypeRepository fieldTypes;

    private Long textTypeId;

    @BeforeEach
    void ensureTextType() {
        textTypeId = fieldTypes.findByName("text")
            .orElseGet(() -> fieldTypes.save(new FieldType("text"))).getId();
    }

    @Test
    void addGroup_returnsCreatedGroupAtNextPosition() throws Exception {
        String token = signupAndGetToken();
        long formId = createForm(token, "F");

        mvc.perform(authed(post("/api/v1/forms/" + formId + "/groups"), token)
                .contentType(MediaType.APPLICATION_JSON).content("{}"))
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.id").isNumber())
            .andExpect(jsonPath("$.title").value(nullValue()))
            .andExpect(jsonPath("$.position").value(0))
            .andExpect(jsonPath("$.rows", hasSize(0)));

        mvc.perform(authed(post("/api/v1/forms/" + formId + "/groups"), token)
                .contentType(MediaType.APPLICATION_JSON).content("{\"title\":\"Two\"}"))
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.title").value("Two"))
            .andExpect(jsonPath("$.position").value(1));
    }

    @Test
    void addGroup_emptyBody_succeeds() throws Exception {
        String token = signupAndGetToken();
        long formId = createForm(token, "F");
        mvc.perform(authed(post("/api/v1/forms/" + formId + "/groups"), token))
            .andExpect(status().isCreated());
    }

    @Test
    void addGroup_unknownForm_returns404() throws Exception {
        String token = signupAndGetToken();
        mvc.perform(authed(post("/api/v1/forms/999999/groups"), token)
                .contentType(MediaType.APPLICATION_JSON).content("{}"))
            .andExpect(status().isNotFound());
    }

    @Test
    void addGroup_otherTenant_returns404() throws Exception {
        String tokenA = signupAndGetToken();
        String tokenB = signupAndGetToken();
        long formId = createForm(tokenA, "A");
        mvc.perform(authed(post("/api/v1/forms/" + formId + "/groups"), tokenB)
                .contentType(MediaType.APPLICATION_JSON).content("{}"))
            .andExpect(status().isNotFound());
    }

    @Test
    void addGroup_activeForm_returns409() throws Exception {
        String token = signupAndGetToken();
        long formId = createForm(token, "Active");
        activate(token, formId);
        mvc.perform(authed(post("/api/v1/forms/" + formId + "/groups"), token)
                .contentType(MediaType.APPLICATION_JSON).content("{}"))
            .andExpect(status().isConflict());
    }

    @Test
    void updateGroup_setsTitle() throws Exception {
        String token = signupAndGetToken();
        long formId = createForm(token, "F");
        long groupId = addGroup(token, formId, null);
        mvc.perform(authed(patch("/api/v1/forms/" + formId + "/groups/" + groupId), token)
                .contentType(MediaType.APPLICATION_JSON).content("{\"title\":\"Hello\"}"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.title").value("Hello"));
    }

    @Test
    void updateGroup_emptyTitleClearsIt() throws Exception {
        String token = signupAndGetToken();
        long formId = createForm(token, "F");
        long groupId = addGroup(token, formId, "Old");
        mvc.perform(authed(patch("/api/v1/forms/" + formId + "/groups/" + groupId), token)
                .contentType(MediaType.APPLICATION_JSON).content("{\"title\":\"\"}"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.title").value(nullValue()));
    }

    @Test
    void updateGroup_emptyBody_isNoop() throws Exception {
        String token = signupAndGetToken();
        long formId = createForm(token, "F");
        long groupId = addGroup(token, formId, "Stays");
        mvc.perform(authed(patch("/api/v1/forms/" + formId + "/groups/" + groupId), token)
                .contentType(MediaType.APPLICATION_JSON).content("{}"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.title").value("Stays"));
    }

    @Test
    void updateGroup_unknownGroup_returns404() throws Exception {
        String token = signupAndGetToken();
        long formId = createForm(token, "F");
        mvc.perform(authed(patch("/api/v1/forms/" + formId + "/groups/999999"), token)
                .contentType(MediaType.APPLICATION_JSON).content("{\"title\":\"x\"}"))
            .andExpect(status().isNotFound());
    }

    @Test
    void updateGroup_activeForm_returns409() throws Exception {
        String token = signupAndGetToken();
        long formId = createForm(token, "F");
        long groupId = addGroup(token, formId, null);
        activate(token, formId);
        mvc.perform(authed(patch("/api/v1/forms/" + formId + "/groups/" + groupId), token)
                .contentType(MediaType.APPLICATION_JSON).content("{\"title\":\"x\"}"))
            .andExpect(status().isConflict());
    }

    @Test
    void deleteGroup_compactsRemainingPositions() throws Exception {
        String token = signupAndGetToken();
        long formId = createForm(token, "F");
        long g1 = addGroup(token, formId, "A");
        long g2 = addGroup(token, formId, "B");
        long g3 = addGroup(token, formId, "C");

        mvc.perform(authed(delete("/api/v1/forms/" + formId + "/groups/" + g2), token))
            .andExpect(status().isNoContent());

        mvc.perform(authed(get("/api/v1/forms/" + formId), token))
            .andExpect(jsonPath("$.groups", hasSize(2)))
            .andExpect(jsonPath("$.groups[0].id").value(g1))
            .andExpect(jsonPath("$.groups[0].position").value(0))
            .andExpect(jsonPath("$.groups[1].id").value(g3))
            .andExpect(jsonPath("$.groups[1].position").value(1));
    }

    @Test
    void deleteGroup_withSubmittedRecords_returns409() throws Exception {
        String token = signupAndGetToken();
        long formId = createForm(token, "F");
        long groupId = addGroup(token, formId, null);
        long rowId = addRow(token, formId, groupId);
        long fieldId = addTextField(token, formId, rowId, "msg", "Message");
        mvc.perform(authed(post("/api/v1/forms/" + formId + "/records"), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"values":[{"formFieldId":%d,"value":"hi"}]}
                    """.formatted(fieldId)))
            .andExpect(status().isCreated());
        mvc.perform(authed(delete("/api/v1/forms/" + formId + "/groups/" + groupId), token))
            .andExpect(status().isConflict());
    }

    @Test
    void deleteGroup_unknown_returns404() throws Exception {
        String token = signupAndGetToken();
        long formId = createForm(token, "F");
        mvc.perform(authed(delete("/api/v1/forms/" + formId + "/groups/999999"), token))
            .andExpect(status().isNotFound());
    }

    @Test
    void deleteGroup_activeForm_returns409() throws Exception {
        String token = signupAndGetToken();
        long formId = createForm(token, "F");
        long groupId = addGroup(token, formId, null);
        activate(token, formId);
        mvc.perform(authed(delete("/api/v1/forms/" + formId + "/groups/" + groupId), token))
            .andExpect(status().isConflict());
    }

    @Test
    void reorderGroups_changesPositions() throws Exception {
        String token = signupAndGetToken();
        long formId = createForm(token, "F");
        long a = addGroup(token, formId, "A");
        long b = addGroup(token, formId, "B");
        long c = addGroup(token, formId, "C");

        mvc.perform(authed(put("/api/v1/forms/" + formId + "/groups/order"), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"groupIds":[%d,%d,%d]}
                    """.formatted(c, a, b)))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.groups[0].id").value(c))
            .andExpect(jsonPath("$.groups[1].id").value(a))
            .andExpect(jsonPath("$.groups[2].id").value(b));
    }

    @Test
    void reorderGroups_keepingOrder_isNoop() throws Exception {
        String token = signupAndGetToken();
        long formId = createForm(token, "F");
        long a = addGroup(token, formId, "A");
        long b = addGroup(token, formId, "B");

        mvc.perform(authed(put("/api/v1/forms/" + formId + "/groups/order"), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"groupIds":[%d,%d]}
                    """.formatted(a, b)))
            .andExpect(status().isOk());
    }

    @Test
    void reorderGroups_mismatchedList_returns400() throws Exception {
        String token = signupAndGetToken();
        long formId = createForm(token, "F");
        long a = addGroup(token, formId, "A");
        addGroup(token, formId, "B");
        mvc.perform(authed(put("/api/v1/forms/" + formId + "/groups/order"), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"groupIds":[%d]}
                    """.formatted(a)))
            .andExpect(status().isBadRequest());
    }

    @Test
    void updateGroup_returnsHydratedRowsWithFields() throws Exception {
        String token = signupAndGetToken();
        long formId = createForm(token, "F");
        long groupId = addGroup(token, formId, null);
        long rowId = addRow(token, formId, groupId);
        addTextField(token, formId, rowId, "first", "First");
        addTextField(token, formId, rowId, "second", "Second");

        mvc.perform(authed(patch("/api/v1/forms/" + formId + "/groups/" + groupId), token)
                .contentType(MediaType.APPLICATION_JSON).content("{\"title\":\"Hydrated\"}"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.title").value("Hydrated"))
            .andExpect(jsonPath("$.rows", hasSize(1)))
            .andExpect(jsonPath("$.rows[0].fields", hasSize(2)))
            .andExpect(jsonPath("$.rows[0].fields[0].name").value("first"))
            .andExpect(jsonPath("$.rows[0].fields[1].name").value("second"));
    }

    @Test
    void reorderGroups_unknownIdInList_returns400() throws Exception {
        String token = signupAndGetToken();
        long formId = createForm(token, "F");
        long a = addGroup(token, formId, "A");
        addGroup(token, formId, "B");
        mvc.perform(authed(put("/api/v1/forms/" + formId + "/groups/order"), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"groupIds":[%d,999999]}
                    """.formatted(a)))
            .andExpect(status().isBadRequest());
    }

    @Test
    void reorderGroups_activeForm_returns409() throws Exception {
        String token = signupAndGetToken();
        long formId = createForm(token, "F");
        long a = addGroup(token, formId, "A");
        activate(token, formId);
        mvc.perform(authed(put("/api/v1/forms/" + formId + "/groups/order"), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"groupIds":[%d]}
                    """.formatted(a)))
            .andExpect(status().isConflict());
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

    private long addRow(String token, long formId, long groupId) throws Exception {
        MvcResult res = mvc.perform(authed(post("/api/v1/forms/" + formId + "/groups/" + groupId + "/rows"), token))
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

    private long addGroup(String token, long formId, String title) throws Exception {
        String body = title == null ? "{}" : "{\"title\":\"%s\"}".formatted(title);
        MvcResult res = mvc.perform(authed(post("/api/v1/forms/" + formId + "/groups"), token)
                .contentType(MediaType.APPLICATION_JSON).content(body))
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
