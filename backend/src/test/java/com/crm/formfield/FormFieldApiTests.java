package com.crm.formfield;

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

class FormFieldApiTests extends IntegrationTestBase {

    @Autowired FieldTypeRepository fieldTypes;

    private Long textTypeId;
    private Long selectTypeId;
    private Long radioTypeId;

    @BeforeEach
    void ensureFieldTypes() {
        textTypeId = fieldTypes.findByName("text")
            .orElseGet(() -> fieldTypes.save(new FieldType("text"))).getId();
        selectTypeId = fieldTypes.findByName("select")
            .orElseGet(() -> fieldTypes.save(new FieldType("select"))).getId();
        radioTypeId = fieldTypes.findByName("radio")
            .orElseGet(() -> fieldTypes.save(new FieldType("radio"))).getId();
    }

    @Test
    void addField_returnsCreatedFieldWithEmptyOptions() throws Exception {
        String token = signupAndGetToken();
        long formId = createForm(token, "Form");
        long rowId = ensureRow(token, formId);
        addField(token, formId, rowId, textTypeId, "msg", "Message")
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.id").isNumber())
            .andExpect(jsonPath("$.fieldTypeName").value("text"))
            .andExpect(jsonPath("$.name").value("msg"))
            .andExpect(jsonPath("$.label").value("Message"))
            .andExpect(jsonPath("$.position").value(0))
            .andExpect(jsonPath("$.options", hasSize(0)));
    }

    @Test
    void addField_appendsAtNextPositionInRow() throws Exception {
        String token = signupAndGetToken();
        long formId = createForm(token, "Multi");
        long rowId = ensureRow(token, formId);
        addField(token, formId, rowId, textTypeId, "first", "First")
            .andExpect(jsonPath("$.position").value(0));
        addField(token, formId, rowId, textTypeId, "second", "Second")
            .andExpect(jsonPath("$.position").value(1));
    }

    @Test
    void addField_unknownFieldType_returns400() throws Exception {
        String token = signupAndGetToken();
        long formId = createForm(token, "Bad");
        long rowId = ensureRow(token, formId);
        mvc.perform(authed(post("/api/v1/forms/" + formId + "/rows/" + rowId + "/fields"), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"fieldTypeId":999999,"name":"x","label":"X","placeholder":"","help":""}
                    """))
            .andExpect(status().isBadRequest());
    }

    @Test
    void addField_unknownForm_returns404() throws Exception {
        String token = signupAndGetToken();
        mvc.perform(authed(post("/api/v1/forms/999999/rows/1/fields"), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"fieldTypeId":%d,"name":"x","label":"X","placeholder":"","help":""}
                    """.formatted(textTypeId)))
            .andExpect(status().isNotFound());
    }

    @Test
    void addField_unknownRow_returns404() throws Exception {
        String token = signupAndGetToken();
        long formId = createForm(token, "Form");
        mvc.perform(authed(post("/api/v1/forms/" + formId + "/rows/999999/fields"), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"fieldTypeId":%d,"name":"x","label":"X","placeholder":"","help":""}
                    """.formatted(textTypeId)))
            .andExpect(status().isNotFound());
    }

    @Test
    void addField_rowFromOtherForm_returns404() throws Exception {
        String token = signupAndGetToken();
        long formA = createForm(token, "A");
        long formB = createForm(token, "B");
        long rowInA = ensureRow(token, formA);
        mvc.perform(authed(post("/api/v1/forms/" + formB + "/rows/" + rowInA + "/fields"), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"fieldTypeId":%d,"name":"x","label":"X","placeholder":"","help":""}
                    """.formatted(textTypeId)))
            .andExpect(status().isNotFound());
    }

    @Test
    void addField_otherTenant_returns404() throws Exception {
        String tokenA = signupAndGetToken();
        String tokenB = signupAndGetToken();
        long formId = createForm(tokenA, "A");
        long rowId = ensureRow(tokenA, formId);
        mvc.perform(authed(post("/api/v1/forms/" + formId + "/rows/" + rowId + "/fields"), tokenB)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"fieldTypeId":%d,"name":"x","label":"X","placeholder":"","help":""}
                    """.formatted(textTypeId)))
            .andExpect(status().isNotFound());
    }

    @Test
    void addField_activeForm_returns409() throws Exception {
        String token = signupAndGetToken();
        long formId = createForm(token, "Locked");
        long rowId = ensureRow(token, formId);
        activate(token, formId);
        mvc.perform(authed(post("/api/v1/forms/" + formId + "/rows/" + rowId + "/fields"), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"fieldTypeId":%d,"name":"x","label":"X","placeholder":"","help":""}
                    """.formatted(textTypeId)))
            .andExpect(status().isConflict());
    }

    @Test
    void addField_blankLabel_returns400() throws Exception {
        String token = signupAndGetToken();
        long formId = createForm(token, "Form");
        long rowId = ensureRow(token, formId);
        mvc.perform(authed(post("/api/v1/forms/" + formId + "/rows/" + rowId + "/fields"), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"fieldTypeId":%d,"name":"x","label":"","placeholder":"","help":""}
                    """.formatted(textTypeId)))
            .andExpect(status().isBadRequest());
    }

    @Test
    void updateField_modifiesAttrs() throws Exception {
        String token = signupAndGetToken();
        long formId = createForm(token, "Form");
        long rowId = ensureRow(token, formId);
        long fieldId = addFieldId(token, formId, rowId, textTypeId, "x", "X");
        mvc.perform(authed(patch("/api/v1/forms/" + formId + "/fields/" + fieldId), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"name":"y","label":"Y","placeholder":"hello","help":"tip"}
                    """))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.name").value("y"))
            .andExpect(jsonPath("$.label").value("Y"))
            .andExpect(jsonPath("$.placeholder").value("hello"))
            .andExpect(jsonPath("$.help").value("tip"));
    }

    @Test
    void updateField_sameTypeId_doesNotTriggerOptionDrop() throws Exception {
        String token = signupAndGetToken();
        long formId = createForm(token, "Form");
        long rowId = ensureRow(token, formId);
        long fieldId = addFieldId(token, formId, rowId, selectTypeId, "pick", "Pick");
        addOption(token, formId, fieldId, "A");
        mvc.perform(authed(patch("/api/v1/forms/" + formId + "/fields/" + fieldId), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"fieldTypeId":%d}
                    """.formatted(selectTypeId)))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.fieldTypeName").value("select"))
            .andExpect(jsonPath("$.options", hasSize(1)));
    }

    @Test
    void updateField_changesType() throws Exception {
        String token = signupAndGetToken();
        long formId = createForm(token, "Form");
        long rowId = ensureRow(token, formId);
        long fieldId = addFieldId(token, formId, rowId, textTypeId, "x", "X");
        mvc.perform(authed(patch("/api/v1/forms/" + formId + "/fields/" + fieldId), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"fieldTypeId":%d}
                    """.formatted(selectTypeId)))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.fieldTypeName").value("select"));
    }

    @Test
    void updateField_keepsOptionsWhenNotChangingType() throws Exception {
        String token = signupAndGetToken();
        long formId = createForm(token, "Form");
        long rowId = ensureRow(token, formId);
        long fieldId = addFieldId(token, formId, rowId, selectTypeId, "pick", "Pick");
        addOption(token, formId, fieldId, "A");
        addOption(token, formId, fieldId, "B");

        mvc.perform(authed(patch("/api/v1/forms/" + formId + "/fields/" + fieldId), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"label":"Choose"}
                    """))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.label").value("Choose"))
            .andExpect(jsonPath("$.options", hasSize(2)))
            .andExpect(jsonPath("$.options[0].name").value("A"))
            .andExpect(jsonPath("$.options[1].name").value("B"));
    }

    @Test
    void updateField_changingFromOptionTypeDropsOptions() throws Exception {
        String token = signupAndGetToken();
        long formId = createForm(token, "Form");
        long rowId = ensureRow(token, formId);
        long fieldId = addFieldId(token, formId, rowId, selectTypeId, "pick", "Pick");
        addOption(token, formId, fieldId, "A");
        addOption(token, formId, fieldId, "B");

        mvc.perform(authed(patch("/api/v1/forms/" + formId + "/fields/" + fieldId), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"fieldTypeId":%d}
                    """.formatted(textTypeId)))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.options", hasSize(0)));
    }

    @Test
    void updateField_unknownFieldType_returns400() throws Exception {
        String token = signupAndGetToken();
        long formId = createForm(token, "Form");
        long rowId = ensureRow(token, formId);
        long fieldId = addFieldId(token, formId, rowId, textTypeId, "x", "X");
        mvc.perform(authed(patch("/api/v1/forms/" + formId + "/fields/" + fieldId), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"fieldTypeId":999999}
                    """))
            .andExpect(status().isBadRequest());
    }

    @Test
    void updateField_fieldFromOtherForm_returns404() throws Exception {
        String token = signupAndGetToken();
        long formA = createForm(token, "A");
        long rowA = ensureRow(token, formA);
        long fieldInA = addFieldId(token, formA, rowA, textTypeId, "x", "X");
        long formB = createForm(token, "B");
        mvc.perform(authed(patch("/api/v1/forms/" + formB + "/fields/" + fieldInA), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"name":"y"}
                    """))
            .andExpect(status().isNotFound());
    }

    @Test
    void updateField_unknownField_returns404() throws Exception {
        String token = signupAndGetToken();
        long formId = createForm(token, "Form");
        mvc.perform(authed(patch("/api/v1/forms/" + formId + "/fields/999999"), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{}"))
            .andExpect(status().isNotFound());
    }

    @Test
    void updateField_unknownForm_returns404() throws Exception {
        String token = signupAndGetToken();
        mvc.perform(authed(patch("/api/v1/forms/999999/fields/1"), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{}"))
            .andExpect(status().isNotFound());
    }

    @Test
    void updateField_activeForm_returns409() throws Exception {
        String token = signupAndGetToken();
        long formId = createForm(token, "Form");
        long rowId = ensureRow(token, formId);
        long fieldId = addFieldId(token, formId, rowId, textTypeId, "x", "X");
        activate(token, formId);
        mvc.perform(authed(patch("/api/v1/forms/" + formId + "/fields/" + fieldId), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"name":"y"}
                    """))
            .andExpect(status().isConflict());
    }

    @Test
    void deleteField_compactsRemainingPositions() throws Exception {
        String token = signupAndGetToken();
        long formId = createForm(token, "Form");
        long rowId = ensureRow(token, formId);
        long a = addFieldId(token, formId, rowId, textTypeId, "a", "A");
        long b = addFieldId(token, formId, rowId, textTypeId, "b", "B");
        long c = addFieldId(token, formId, rowId, textTypeId, "c", "C");

        mvc.perform(authed(delete("/api/v1/forms/" + formId + "/fields/" + b), token))
            .andExpect(status().isNoContent());

        mvc.perform(authed(get("/api/v1/forms/" + formId), token))
            .andExpect(jsonPath("$.groups[0].rows[0].fields", hasSize(2)))
            .andExpect(jsonPath("$.groups[0].rows[0].fields[0].id").value(a))
            .andExpect(jsonPath("$.groups[0].rows[0].fields[0].position").value(0))
            .andExpect(jsonPath("$.groups[0].rows[0].fields[1].id").value(c))
            .andExpect(jsonPath("$.groups[0].rows[0].fields[1].position").value(1));
    }

    @Test
    void deleteField_alsoDeletesOptions() throws Exception {
        String token = signupAndGetToken();
        long formId = createForm(token, "Form");
        long rowId = ensureRow(token, formId);
        long fieldId = addFieldId(token, formId, rowId, selectTypeId, "pick", "Pick");
        addOption(token, formId, fieldId, "A");

        mvc.perform(authed(delete("/api/v1/forms/" + formId + "/fields/" + fieldId), token))
            .andExpect(status().isNoContent());
    }

    @Test
    void deleteField_withSubmittedRecords_returns409() throws Exception {
        String token = signupAndGetToken();
        long formId = createForm(token, "Form");
        long rowId = ensureRow(token, formId);
        long fieldId = addFieldId(token, formId, rowId, textTypeId, "msg", "Message");
        mvc.perform(authed(post("/api/v1/forms/" + formId + "/records"), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"values":[{"formFieldId":%d,"value":"hi"}]}
                    """.formatted(fieldId)))
            .andExpect(status().isCreated());
        mvc.perform(authed(delete("/api/v1/forms/" + formId + "/fields/" + fieldId), token))
            .andExpect(status().isConflict());
    }

    @Test
    void deleteField_unknownField_returns404() throws Exception {
        String token = signupAndGetToken();
        long formId = createForm(token, "Form");
        mvc.perform(authed(delete("/api/v1/forms/" + formId + "/fields/999999"), token))
            .andExpect(status().isNotFound());
    }

    @Test
    void deleteField_activeForm_returns409() throws Exception {
        String token = signupAndGetToken();
        long formId = createForm(token, "Form");
        long rowId = ensureRow(token, formId);
        long fieldId = addFieldId(token, formId, rowId, textTypeId, "x", "X");
        activate(token, formId);
        mvc.perform(authed(delete("/api/v1/forms/" + formId + "/fields/" + fieldId), token))
            .andExpect(status().isConflict());
    }

    @Test
    void reorderFields_changesPositionsWithinRow() throws Exception {
        String token = signupAndGetToken();
        long formId = createForm(token, "Form");
        long rowId = ensureRow(token, formId);
        long a = addFieldId(token, formId, rowId, textTypeId, "a", "A");
        long b = addFieldId(token, formId, rowId, textTypeId, "b", "B");
        long c = addFieldId(token, formId, rowId, textTypeId, "c", "C");

        mvc.perform(authed(put("/api/v1/forms/" + formId + "/rows/" + rowId + "/fields/order"), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"fieldIds":[%d,%d,%d]}
                    """.formatted(c, a, b)))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.fields[0].id").value(c))
            .andExpect(jsonPath("$.fields[1].id").value(a))
            .andExpect(jsonPath("$.fields[2].id").value(b));
    }

    @Test
    void reorderFields_mismatchedList_returns400() throws Exception {
        String token = signupAndGetToken();
        long formId = createForm(token, "Form");
        long rowId = ensureRow(token, formId);
        long a = addFieldId(token, formId, rowId, textTypeId, "a", "A");
        addFieldId(token, formId, rowId, textTypeId, "b", "B");

        mvc.perform(authed(put("/api/v1/forms/" + formId + "/rows/" + rowId + "/fields/order"), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"fieldIds":[%d]}
                    """.formatted(a)))
            .andExpect(status().isBadRequest());
    }

    @Test
    void reorderFields_unknownIdInList_returns400() throws Exception {
        String token = signupAndGetToken();
        long formId = createForm(token, "Form");
        long rowId = ensureRow(token, formId);
        long a = addFieldId(token, formId, rowId, textTypeId, "a", "A");
        addFieldId(token, formId, rowId, textTypeId, "b", "B");

        mvc.perform(authed(put("/api/v1/forms/" + formId + "/rows/" + rowId + "/fields/order"), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"fieldIds":[%d,999999]}
                    """.formatted(a)))
            .andExpect(status().isBadRequest());
    }

    @Test
    void reorderFields_keepingOrder_isNoop() throws Exception {
        String token = signupAndGetToken();
        long formId = createForm(token, "Form");
        long rowId = ensureRow(token, formId);
        long a = addFieldId(token, formId, rowId, textTypeId, "a", "A");
        long b = addFieldId(token, formId, rowId, textTypeId, "b", "B");

        mvc.perform(authed(put("/api/v1/forms/" + formId + "/rows/" + rowId + "/fields/order"), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"fieldIds":[%d,%d]}
                    """.formatted(a, b)))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.fields[0].id").value(a))
            .andExpect(jsonPath("$.fields[0].position").value(0))
            .andExpect(jsonPath("$.fields[1].id").value(b))
            .andExpect(jsonPath("$.fields[1].position").value(1));
    }

    @Test
    void reorderFields_activeForm_returns409() throws Exception {
        String token = signupAndGetToken();
        long formId = createForm(token, "Form");
        long rowId = ensureRow(token, formId);
        long a = addFieldId(token, formId, rowId, textTypeId, "a", "A");
        activate(token, formId);
        mvc.perform(authed(put("/api/v1/forms/" + formId + "/rows/" + rowId + "/fields/order"), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"fieldIds":[%d]}
                    """.formatted(a)))
            .andExpect(status().isConflict());
    }

    @Test
    void reorderFields_unknownRow_returns404() throws Exception {
        String token = signupAndGetToken();
        long formId = createForm(token, "Form");
        mvc.perform(authed(put("/api/v1/forms/" + formId + "/rows/999999/fields/order"), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"fieldIds":[]}
                    """))
            .andExpect(status().isNotFound());
    }

    @Test
    void addOption_succeedsForSelect() throws Exception {
        String token = signupAndGetToken();
        long formId = createForm(token, "Form");
        long rowId = ensureRow(token, formId);
        long fieldId = addFieldId(token, formId, rowId, selectTypeId, "pick", "Pick");
        mvc.perform(authed(post("/api/v1/forms/" + formId + "/fields/" + fieldId + "/options"), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"name":"Red"}
                    """))
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.name").value("Red"))
            .andExpect(jsonPath("$.position").value(0));

        mvc.perform(authed(post("/api/v1/forms/" + formId + "/fields/" + fieldId + "/options"), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"name":"Blue"}
                    """))
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.position").value(1));
    }

    @Test
    void addOption_succeedsForRadio() throws Exception {
        String token = signupAndGetToken();
        long formId = createForm(token, "Form");
        long rowId = ensureRow(token, formId);
        long fieldId = addFieldId(token, formId, rowId, radioTypeId, "pick", "Pick");
        mvc.perform(authed(post("/api/v1/forms/" + formId + "/fields/" + fieldId + "/options"), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"name":"Yes"}
                    """))
            .andExpect(status().isCreated());
    }

    @Test
    void addOption_failsForTextField() throws Exception {
        String token = signupAndGetToken();
        long formId = createForm(token, "Form");
        long rowId = ensureRow(token, formId);
        long fieldId = addFieldId(token, formId, rowId, textTypeId, "x", "X");
        mvc.perform(authed(post("/api/v1/forms/" + formId + "/fields/" + fieldId + "/options"), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"name":"Nope"}
                    """))
            .andExpect(status().isBadRequest());
    }

    @Test
    void addOption_unknownField_returns404() throws Exception {
        String token = signupAndGetToken();
        long formId = createForm(token, "Form");
        mvc.perform(authed(post("/api/v1/forms/" + formId + "/fields/999999/options"), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"name":"x"}
                    """))
            .andExpect(status().isNotFound());
    }

    @Test
    void addOption_unknownForm_returns404() throws Exception {
        String token = signupAndGetToken();
        mvc.perform(authed(post("/api/v1/forms/999999/fields/1/options"), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"name":"x"}
                    """))
            .andExpect(status().isNotFound());
    }

    @Test
    void addOption_activeForm_returns409() throws Exception {
        String token = signupAndGetToken();
        long formId = createForm(token, "Form");
        long rowId = ensureRow(token, formId);
        long fieldId = addFieldId(token, formId, rowId, selectTypeId, "pick", "Pick");
        activate(token, formId);
        mvc.perform(authed(post("/api/v1/forms/" + formId + "/fields/" + fieldId + "/options"), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"name":"x"}
                    """))
            .andExpect(status().isConflict());
    }

    @Test
    void updateOption_changesName() throws Exception {
        String token = signupAndGetToken();
        long formId = createForm(token, "Form");
        long rowId = ensureRow(token, formId);
        long fieldId = addFieldId(token, formId, rowId, selectTypeId, "pick", "Pick");
        long optionId = addOption(token, formId, fieldId, "Old");

        mvc.perform(authed(patch("/api/v1/forms/" + formId + "/fields/" + fieldId + "/options/" + optionId), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"name":"New"}
                    """))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.name").value("New"));
    }

    @Test
    void updateOption_unknownOption_returns404() throws Exception {
        String token = signupAndGetToken();
        long formId = createForm(token, "Form");
        long rowId = ensureRow(token, formId);
        long fieldId = addFieldId(token, formId, rowId, selectTypeId, "pick", "Pick");
        mvc.perform(authed(patch("/api/v1/forms/" + formId + "/fields/" + fieldId + "/options/999999"), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"name":"x"}
                    """))
            .andExpect(status().isNotFound());
    }

    @Test
    void updateOption_unknownField_returns404() throws Exception {
        String token = signupAndGetToken();
        long formId = createForm(token, "Form");
        mvc.perform(authed(patch("/api/v1/forms/" + formId + "/fields/999999/options/1"), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"name":"x"}
                    """))
            .andExpect(status().isNotFound());
    }

    @Test
    void updateOption_activeForm_returns409() throws Exception {
        String token = signupAndGetToken();
        long formId = createForm(token, "Form");
        long rowId = ensureRow(token, formId);
        long fieldId = addFieldId(token, formId, rowId, selectTypeId, "pick", "Pick");
        long optionId = addOption(token, formId, fieldId, "A");
        activate(token, formId);
        mvc.perform(authed(patch("/api/v1/forms/" + formId + "/fields/" + fieldId + "/options/" + optionId), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"name":"x"}
                    """))
            .andExpect(status().isConflict());
    }

    @Test
    void deleteOption_compactsRemainingPositions() throws Exception {
        String token = signupAndGetToken();
        long formId = createForm(token, "Form");
        long rowId = ensureRow(token, formId);
        long fieldId = addFieldId(token, formId, rowId, selectTypeId, "pick", "Pick");
        long a = addOption(token, formId, fieldId, "A");
        long b = addOption(token, formId, fieldId, "B");
        long c = addOption(token, formId, fieldId, "C");

        mvc.perform(authed(delete("/api/v1/forms/" + formId + "/fields/" + fieldId + "/options/" + b), token))
            .andExpect(status().isNoContent());

        mvc.perform(authed(get("/api/v1/forms/" + formId), token))
            .andExpect(jsonPath("$.groups[0].rows[0].fields[0].options", hasSize(2)))
            .andExpect(jsonPath("$.groups[0].rows[0].fields[0].options[0].id").value(a))
            .andExpect(jsonPath("$.groups[0].rows[0].fields[0].options[0].position").value(0))
            .andExpect(jsonPath("$.groups[0].rows[0].fields[0].options[1].id").value(c))
            .andExpect(jsonPath("$.groups[0].rows[0].fields[0].options[1].position").value(1));
    }

    @Test
    void deleteOption_unknown_returns404() throws Exception {
        String token = signupAndGetToken();
        long formId = createForm(token, "Form");
        long rowId = ensureRow(token, formId);
        long fieldId = addFieldId(token, formId, rowId, selectTypeId, "pick", "Pick");
        mvc.perform(authed(delete("/api/v1/forms/" + formId + "/fields/" + fieldId + "/options/999999"), token))
            .andExpect(status().isNotFound());
    }

    @Test
    void deleteOption_unknownField_returns404() throws Exception {
        String token = signupAndGetToken();
        long formId = createForm(token, "Form");
        mvc.perform(authed(delete("/api/v1/forms/" + formId + "/fields/999999/options/1"), token))
            .andExpect(status().isNotFound());
    }

    @Test
    void reorderOptions_unknownField_returns404() throws Exception {
        String token = signupAndGetToken();
        long formId = createForm(token, "Form");
        mvc.perform(authed(put("/api/v1/forms/" + formId + "/fields/999999/options/order"), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"optionIds":[]}
                    """))
            .andExpect(status().isNotFound());
    }

    @Test
    void deleteOption_activeForm_returns409() throws Exception {
        String token = signupAndGetToken();
        long formId = createForm(token, "Form");
        long rowId = ensureRow(token, formId);
        long fieldId = addFieldId(token, formId, rowId, selectTypeId, "pick", "Pick");
        long optionId = addOption(token, formId, fieldId, "A");
        activate(token, formId);
        mvc.perform(authed(delete("/api/v1/forms/" + formId + "/fields/" + fieldId + "/options/" + optionId), token))
            .andExpect(status().isConflict());
    }

    @Test
    void reorderOptions_changesPositions() throws Exception {
        String token = signupAndGetToken();
        long formId = createForm(token, "Form");
        long rowId = ensureRow(token, formId);
        long fieldId = addFieldId(token, formId, rowId, selectTypeId, "pick", "Pick");
        long a = addOption(token, formId, fieldId, "A");
        long b = addOption(token, formId, fieldId, "B");
        long c = addOption(token, formId, fieldId, "C");

        mvc.perform(authed(put("/api/v1/forms/" + formId + "/fields/" + fieldId + "/options/order"), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"optionIds":[%d,%d,%d]}
                    """.formatted(c, b, a)))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$[0].id").value(c))
            .andExpect(jsonPath("$[1].id").value(b))
            .andExpect(jsonPath("$[2].id").value(a));
    }

    @Test
    void reorderOptions_mismatched_returns400() throws Exception {
        String token = signupAndGetToken();
        long formId = createForm(token, "Form");
        long rowId = ensureRow(token, formId);
        long fieldId = addFieldId(token, formId, rowId, selectTypeId, "pick", "Pick");
        long a = addOption(token, formId, fieldId, "A");
        addOption(token, formId, fieldId, "B");

        mvc.perform(authed(put("/api/v1/forms/" + formId + "/fields/" + fieldId + "/options/order"), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"optionIds":[%d]}
                    """.formatted(a)))
            .andExpect(status().isBadRequest());
    }

    @Test
    void reorderOptions_unknownIdInList_returns400() throws Exception {
        String token = signupAndGetToken();
        long formId = createForm(token, "Form");
        long rowId = ensureRow(token, formId);
        long fieldId = addFieldId(token, formId, rowId, selectTypeId, "pick", "Pick");
        long a = addOption(token, formId, fieldId, "A");
        addOption(token, formId, fieldId, "B");

        mvc.perform(authed(put("/api/v1/forms/" + formId + "/fields/" + fieldId + "/options/order"), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"optionIds":[%d,999999]}
                    """.formatted(a)))
            .andExpect(status().isBadRequest());
    }

    @Test
    void reorderOptions_activeForm_returns409() throws Exception {
        String token = signupAndGetToken();
        long formId = createForm(token, "Form");
        long rowId = ensureRow(token, formId);
        long fieldId = addFieldId(token, formId, rowId, selectTypeId, "pick", "Pick");
        long a = addOption(token, formId, fieldId, "A");
        activate(token, formId);
        mvc.perform(authed(put("/api/v1/forms/" + formId + "/fields/" + fieldId + "/options/order"), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"optionIds":[%d]}
                    """.formatted(a)))
            .andExpect(status().isConflict());
    }

    @Test
    void getForm_includesOptionsOnSelectField() throws Exception {
        String token = signupAndGetToken();
        long formId = createForm(token, "Form");
        long rowId = ensureRow(token, formId);
        long fieldId = addFieldId(token, formId, rowId, selectTypeId, "pick", "Pick");
        addOption(token, formId, fieldId, "Red");
        addOption(token, formId, fieldId, "Blue");

        mvc.perform(authed(get("/api/v1/forms/" + formId), token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.groups[0].rows[0].fields[0].options", hasSize(2)))
            .andExpect(jsonPath("$.groups[0].rows[0].fields[0].options[0].name").value("Red"))
            .andExpect(jsonPath("$.groups[0].rows[0].fields[0].options[1].name").value("Blue"));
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

    private long ensureRow(String token, long formId) throws Exception {
        MvcResult groupRes = mvc.perform(authed(post("/api/v1/forms/" + formId + "/groups"), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{}"))
            .andExpect(status().isCreated())
            .andReturn();
        long groupId = json.readTree(groupRes.getResponse().getContentAsString()).get("id").asLong();
        MvcResult rowRes = mvc.perform(authed(post("/api/v1/forms/" + formId + "/groups/" + groupId + "/rows"), token))
            .andExpect(status().isCreated())
            .andReturn();
        return json.readTree(rowRes.getResponse().getContentAsString()).get("id").asLong();
    }

    private org.springframework.test.web.servlet.ResultActions addField(
        String token, long formId, long rowId, Long typeId, String name, String label
    ) throws Exception {
        return mvc.perform(authed(post("/api/v1/forms/" + formId + "/rows/" + rowId + "/fields"), token)
            .contentType(MediaType.APPLICATION_JSON)
            .content("""
                {"fieldTypeId":%d,"name":"%s","label":"%s","placeholder":"","help":""}
                """.formatted(typeId, name, label)));
    }

    private long addFieldId(String token, long formId, long rowId, Long typeId, String name, String label) throws Exception {
        MvcResult res = addField(token, formId, rowId, typeId, name, label).andExpect(status().isCreated()).andReturn();
        return json.readTree(res.getResponse().getContentAsString()).get("id").asLong();
    }

    private long addOption(String token, long formId, long fieldId, String name) throws Exception {
        MvcResult res = mvc.perform(authed(post("/api/v1/forms/" + formId + "/fields/" + fieldId + "/options"), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"name":"%s"}
                    """.formatted(name)))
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
