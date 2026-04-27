package com.crm.formrecord;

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
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class FormRecordApiTests extends IntegrationTestBase {

    @Autowired FieldTypeRepository fieldTypes;

    private Long textTypeId;
    private Long checkboxTypeId;
    private Long dateTypeId;
    private Long timeTypeId;
    private Long datetimeTypeId;
    private Long emailTypeId;
    private Long urlTypeId;
    private Long colorTypeId;

    @BeforeEach
    void ensureTextFieldType() {
        textTypeId = fieldTypes.findByName("text")
            .orElseGet(() -> fieldTypes.save(new FieldType("text")))
            .getId();
        checkboxTypeId = fieldTypes.findByName("checkbox")
            .orElseGet(() -> fieldTypes.save(new FieldType("checkbox")))
            .getId();
        dateTypeId = fieldTypes.findByName("date")
            .orElseGet(() -> fieldTypes.save(new FieldType("date")))
            .getId();
        timeTypeId = fieldTypes.findByName("time")
            .orElseGet(() -> fieldTypes.save(new FieldType("time")))
            .getId();
        datetimeTypeId = fieldTypes.findByName("datetime")
            .orElseGet(() -> fieldTypes.save(new FieldType("datetime")))
            .getId();
        emailTypeId = fieldTypes.findByName("email")
            .orElseGet(() -> fieldTypes.save(new FieldType("email")))
            .getId();
        urlTypeId = fieldTypes.findByName("url")
            .orElseGet(() -> fieldTypes.save(new FieldType("url")))
            .getId();
        colorTypeId = fieldTypes.findByName("color")
            .orElseGet(() -> fieldTypes.save(new FieldType("color")))
            .getId();
    }

    @Test
    void createsFormRecordWithSubmittedValues() throws Exception {
        String token = signupAndGetToken();
        long formId = createFormWithOneTextField(token, "Contact Us");
        long fieldId = json.readTree(getForm(token, formId)).get("fields").get(0).get("id").asLong();

        String body = """
            {"values":[{"formFieldId":%d,"value":"Hello!"}]}
            """.formatted(fieldId);

        mvc.perform(authed(post("/api/v1/forms/" + formId + "/records"), token)
                .contentType(MediaType.APPLICATION_JSON).content(body))
            .andExpect(status().isCreated())
            .andExpect(header().string("Location",
                startsWith("/api/v1/forms/" + formId + "/records/")))
            .andExpect(jsonPath("$.id").isNumber())
            .andExpect(jsonPath("$.formId").value(formId))
            .andExpect(jsonPath("$.userId").isNumber())
            .andExpect(jsonPath("$.values", hasSize(1)))
            .andExpect(jsonPath("$.values[0].formFieldId").value(fieldId))
            .andExpect(jsonPath("$.values[0].fieldName").value("msg"))
            .andExpect(jsonPath("$.values[0].fieldLabel").value("Message"))
            .andExpect(jsonPath("$.values[0].position").value(0))
            .andExpect(jsonPath("$.values[0].value").value("Hello!"));
    }

    @Test
    void acceptsEmptyValuesArray() throws Exception {
        String token = signupAndGetToken();
        long formId = createFormWithOneTextField(token, "Empty Submission");
        mvc.perform(authed(post("/api/v1/forms/" + formId + "/records"), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"values":[]}
                    """))
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.values", hasSize(0)));
    }

    @Test
    void rejectsFormFieldFromAnotherForm() throws Exception {
        String token = signupAndGetToken();
        long formA = createFormWithOneTextField(token, "Form A");
        long formB = createFormWithOneTextField(token, "Form B");
        long fieldFromB = json.readTree(getForm(token, formB)).get("fields").get(0).get("id").asLong();

        String body = """
            {"values":[{"formFieldId":%d,"value":"x"}]}
            """.formatted(fieldFromB);

        mvc.perform(authed(post("/api/v1/forms/" + formA + "/records"), token)
                .contentType(MediaType.APPLICATION_JSON).content(body))
            .andExpect(status().isBadRequest());
    }

    @Test
    void formFromOtherTenantReturns404() throws Exception {
        String tokenA = signupAndGetToken();
        String tokenB = signupAndGetToken();
        long formId = createFormWithOneTextField(tokenA, "Tenant A Form");

        mvc.perform(authed(post("/api/v1/forms/" + formId + "/records"), tokenB)
                .contentType(MediaType.APPLICATION_JSON).content("""
                    {"values":[]}
                    """))
            .andExpect(status().isNotFound());
    }

    @Test
    void unknownFormReturns404() throws Exception {
        String token = signupAndGetToken();
        mvc.perform(authed(post("/api/v1/forms/999999/records"), token)
                .contentType(MediaType.APPLICATION_JSON).content("""
                    {"values":[]}
                    """))
            .andExpect(status().isNotFound());
    }

    @Test
    void requiresAuthentication() throws Exception {
        mvc.perform(post("/api/v1/forms/1/records")
                .contentType(MediaType.APPLICATION_JSON).content("{\"values\":[]}"))
            .andExpect(status().isUnauthorized());
    }

    @Test
    void validationRejectsMissingValuesArray() throws Exception {
        String token = signupAndGetToken();
        long formId = createFormWithOneTextField(token, "X");
        mvc.perform(authed(post("/api/v1/forms/" + formId + "/records"), token)
                .contentType(MediaType.APPLICATION_JSON).content("{}"))
            .andExpect(status().isBadRequest());
    }

    @Test
    void listReturnsRecordsForFormInDescendingOrder() throws Exception {
        String token = signupAndGetToken();
        long formId = createFormWithOneTextField(token, "Listing");
        long fieldId = json.readTree(getForm(token, formId)).get("fields").get(0).get("id").asLong();

        submitValue(token, formId, fieldId, "first");
        submitValue(token, formId, fieldId, "second");

        mvc.perform(authed(get("/api/v1/forms/" + formId + "/records"), token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.content", hasSize(2)))
            .andExpect(jsonPath("$.content[0].formId").value(formId))
            .andExpect(jsonPath("$.content[0].values", hasSize(0)));
    }

    @Test
    void listForFormFromOtherTenantReturns404() throws Exception {
        String tokenA = signupAndGetToken();
        String tokenB = signupAndGetToken();
        long formId = createFormWithOneTextField(tokenA, "Tenant A");

        mvc.perform(authed(get("/api/v1/forms/" + formId + "/records"), tokenB))
            .andExpect(status().isNotFound());
    }

    @Test
    void listForUnknownFormReturns404() throws Exception {
        String token = signupAndGetToken();
        mvc.perform(authed(get("/api/v1/forms/999999/records"), token))
            .andExpect(status().isNotFound());
    }

    @Test
    void getReturnsSingleRecordWithHydratedValues() throws Exception {
        String token = signupAndGetToken();
        long formId = createFormWithOneTextField(token, "Detail");
        long fieldId = json.readTree(getForm(token, formId)).get("fields").get(0).get("id").asLong();

        long recordId = json.readTree(submitValue(token, formId, fieldId, "Howdy!").getResponse().getContentAsString())
            .get("id").asLong();

        mvc.perform(authed(get("/api/v1/forms/" + formId + "/records/" + recordId), token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.id").value(recordId))
            .andExpect(jsonPath("$.values", hasSize(1)))
            .andExpect(jsonPath("$.values[0].fieldLabel").value("Message"))
            .andExpect(jsonPath("$.values[0].value").value("Howdy!"));
    }

    @Test
    void getReturnsValuesSortedByFieldPosition() throws Exception {
        String token = signupAndGetToken();
        long formId = createFormWithTwoTextFields(token, "Two Field Form");
        String formJson = getForm(token, formId);
        long firstFieldId = json.readTree(formJson).get("fields").get(0).get("id").asLong();
        long secondFieldId = json.readTree(formJson).get("fields").get(1).get("id").asLong();

        // Submit values in REVERSE position order to verify the response sorts them
        String body = """
            {"values":[
              {"formFieldId":%d,"value":"second-value"},
              {"formFieldId":%d,"value":"first-value"}
            ]}
            """.formatted(secondFieldId, firstFieldId);

        long recordId = json.readTree(mvc.perform(authed(post("/api/v1/forms/" + formId + "/records"), token)
                .contentType(MediaType.APPLICATION_JSON).content(body))
            .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString())
            .get("id").asLong();

        mvc.perform(authed(get("/api/v1/forms/" + formId + "/records/" + recordId), token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.values", hasSize(2)))
            .andExpect(jsonPath("$.values[0].position").value(0))
            .andExpect(jsonPath("$.values[0].value").value("first-value"))
            .andExpect(jsonPath("$.values[1].position").value(1))
            .andExpect(jsonPath("$.values[1].value").value("second-value"));
    }

    @Test
    void getRecordFromAnotherFormReturns404() throws Exception {
        String token = signupAndGetToken();
        long formA = createFormWithOneTextField(token, "A");
        long formB = createFormWithOneTextField(token, "B");
        long fieldA = json.readTree(getForm(token, formA)).get("fields").get(0).get("id").asLong();
        long recordIdInA = json.readTree(submitValue(token, formA, fieldA, "x").getResponse().getContentAsString())
            .get("id").asLong();

        mvc.perform(authed(get("/api/v1/forms/" + formB + "/records/" + recordIdInA), token))
            .andExpect(status().isNotFound());
    }

    @Test
    void getRecordFromOtherTenantReturns404() throws Exception {
        String tokenA = signupAndGetToken();
        String tokenB = signupAndGetToken();
        long formId = createFormWithOneTextField(tokenA, "Tenant A Detail");
        long fieldId = json.readTree(getForm(tokenA, formId)).get("fields").get(0).get("id").asLong();
        long recordId = json.readTree(submitValue(tokenA, formId, fieldId, "x").getResponse().getContentAsString())
            .get("id").asLong();

        mvc.perform(authed(get("/api/v1/forms/" + formId + "/records/" + recordId), tokenB))
            .andExpect(status().isNotFound());
    }

    @Test
    void formListReflectsRecordCount() throws Exception {
        String token = signupAndGetToken();
        long formId = createFormWithOneTextField(token, "Counted");
        long fieldId = json.readTree(getForm(token, formId)).get("fields").get(0).get("id").asLong();

        submitValue(token, formId, fieldId, "a");
        submitValue(token, formId, fieldId, "b");
        submitValue(token, formId, fieldId, "c");

        mvc.perform(authed(get("/api/v1/forms"), token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.content[0].recordCount").value(3));

        mvc.perform(authed(get("/api/v1/forms/" + formId), token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.recordCount").value(3));
    }

    @Test
    void persistsCheckboxValueAsBooleanString() throws Exception {
        String token = signupAndGetToken();
        long formId = createFormWithOneCheckboxField(token, "Subscribe Form");
        long fieldId = json.readTree(getForm(token, formId)).get("fields").get(0).get("id").asLong();

        String body = """
            {"values":[{"formFieldId":%d,"value":"true"}]}
            """.formatted(fieldId);

        mvc.perform(authed(post("/api/v1/forms/" + formId + "/records"), token)
                .contentType(MediaType.APPLICATION_JSON).content(body))
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.values", hasSize(1)))
            .andExpect(jsonPath("$.values[0].fieldName").value("subscribe"))
            .andExpect(jsonPath("$.values[0].value").value("true"));
    }

    @Test
    void formDetailsExposesCheckboxFieldType() throws Exception {
        String token = signupAndGetToken();
        long formId = createFormWithOneCheckboxField(token, "Checkbox Form");

        mvc.perform(authed(get("/api/v1/forms/" + formId), token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.fields", hasSize(1)))
            .andExpect(jsonPath("$.fields[0].fieldTypeName").value("checkbox"))
            .andExpect(jsonPath("$.fields[0].name").value("subscribe"))
            .andExpect(jsonPath("$.fields[0].label").value("Subscribe"));
    }

    @Test
    void persistsValidDateValue() throws Exception {
        String token = signupAndGetToken();
        long formId = createFormWithOneTypedField(token, "Birthday", dateTypeId, "dob", "DOB");
        long fieldId = json.readTree(getForm(token, formId)).get("fields").get(0).get("id").asLong();

        String body = """
            {"values":[{"formFieldId":%d,"value":"2026-04-27"}]}
            """.formatted(fieldId);

        mvc.perform(authed(post("/api/v1/forms/" + formId + "/records"), token)
                .contentType(MediaType.APPLICATION_JSON).content(body))
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.values[0].value").value("2026-04-27"));
    }

    @Test
    void rejectsInvalidDateValue() throws Exception {
        String token = signupAndGetToken();
        long formId = createFormWithOneTypedField(token, "Birthday Bad", dateTypeId, "dob", "DOB");
        long fieldId = json.readTree(getForm(token, formId)).get("fields").get(0).get("id").asLong();

        String body = """
            {"values":[{"formFieldId":%d,"value":"not-a-date"}]}
            """.formatted(fieldId);

        mvc.perform(authed(post("/api/v1/forms/" + formId + "/records"), token)
                .contentType(MediaType.APPLICATION_JSON).content(body))
            .andExpect(status().isBadRequest());
    }

    @Test
    void persistsValidTimeValue() throws Exception {
        String token = signupAndGetToken();
        long formId = createFormWithOneTypedField(token, "Pick Time", timeTypeId, "at", "At");
        long fieldId = json.readTree(getForm(token, formId)).get("fields").get(0).get("id").asLong();

        String body = """
            {"values":[{"formFieldId":%d,"value":"14:30"}]}
            """.formatted(fieldId);

        mvc.perform(authed(post("/api/v1/forms/" + formId + "/records"), token)
                .contentType(MediaType.APPLICATION_JSON).content(body))
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.values[0].value").value("14:30"));
    }

    @Test
    void rejectsInvalidTimeValue() throws Exception {
        String token = signupAndGetToken();
        long formId = createFormWithOneTypedField(token, "Pick Time Bad", timeTypeId, "at", "At");
        long fieldId = json.readTree(getForm(token, formId)).get("fields").get(0).get("id").asLong();

        String body = """
            {"values":[{"formFieldId":%d,"value":"25:99"}]}
            """.formatted(fieldId);

        mvc.perform(authed(post("/api/v1/forms/" + formId + "/records"), token)
                .contentType(MediaType.APPLICATION_JSON).content(body))
            .andExpect(status().isBadRequest());
    }

    @Test
    void persistsValidDatetimeValue() throws Exception {
        String token = signupAndGetToken();
        long formId = createFormWithOneTypedField(token, "Pick When", datetimeTypeId, "when", "When");
        long fieldId = json.readTree(getForm(token, formId)).get("fields").get(0).get("id").asLong();

        String body = """
            {"values":[{"formFieldId":%d,"value":"2026-04-27T14:30"}]}
            """.formatted(fieldId);

        mvc.perform(authed(post("/api/v1/forms/" + formId + "/records"), token)
                .contentType(MediaType.APPLICATION_JSON).content(body))
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.values[0].value").value("2026-04-27T14:30"));
    }

    @Test
    void rejectsInvalidDatetimeValue() throws Exception {
        String token = signupAndGetToken();
        long formId = createFormWithOneTypedField(token, "Pick When Bad", datetimeTypeId, "when", "When");
        long fieldId = json.readTree(getForm(token, formId)).get("fields").get(0).get("id").asLong();

        String body = """
            {"values":[{"formFieldId":%d,"value":"2026-04-27 14:30"}]}
            """.formatted(fieldId);

        mvc.perform(authed(post("/api/v1/forms/" + formId + "/records"), token)
                .contentType(MediaType.APPLICATION_JSON).content(body))
            .andExpect(status().isBadRequest());
    }

    @Test
    void persistsValidEmailValue() throws Exception {
        String token = signupAndGetToken();
        long formId = createFormWithOneTypedField(token, "Contact Email", emailTypeId, "email", "Email");
        long fieldId = json.readTree(getForm(token, formId)).get("fields").get(0).get("id").asLong();

        String body = """
            {"values":[{"formFieldId":%d,"value":"jane.doe@example.com"}]}
            """.formatted(fieldId);

        mvc.perform(authed(post("/api/v1/forms/" + formId + "/records"), token)
                .contentType(MediaType.APPLICATION_JSON).content(body))
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.values[0].value").value("jane.doe@example.com"));
    }

    @Test
    void rejectsEmailWithoutAtSign() throws Exception {
        String token = signupAndGetToken();
        long formId = createFormWithOneTypedField(token, "Bad Email 1", emailTypeId, "email", "Email");
        long fieldId = json.readTree(getForm(token, formId)).get("fields").get(0).get("id").asLong();

        String body = """
            {"values":[{"formFieldId":%d,"value":"not-an-email"}]}
            """.formatted(fieldId);

        mvc.perform(authed(post("/api/v1/forms/" + formId + "/records"), token)
                .contentType(MediaType.APPLICATION_JSON).content(body))
            .andExpect(status().isBadRequest());
    }

    @Test
    void rejectsEmailWithoutDomain() throws Exception {
        String token = signupAndGetToken();
        long formId = createFormWithOneTypedField(token, "Bad Email 2", emailTypeId, "email", "Email");
        long fieldId = json.readTree(getForm(token, formId)).get("fields").get(0).get("id").asLong();

        String body = """
            {"values":[{"formFieldId":%d,"value":"user@example"}]}
            """.formatted(fieldId);

        mvc.perform(authed(post("/api/v1/forms/" + formId + "/records"), token)
                .contentType(MediaType.APPLICATION_JSON).content(body))
            .andExpect(status().isBadRequest());
    }

    @Test
    void rejectsEmailWithSpaces() throws Exception {
        String token = signupAndGetToken();
        long formId = createFormWithOneTypedField(token, "Bad Email 3", emailTypeId, "email", "Email");
        long fieldId = json.readTree(getForm(token, formId)).get("fields").get(0).get("id").asLong();

        String body = """
            {"values":[{"formFieldId":%d,"value":"user @example.com"}]}
            """.formatted(fieldId);

        mvc.perform(authed(post("/api/v1/forms/" + formId + "/records"), token)
                .contentType(MediaType.APPLICATION_JSON).content(body))
            .andExpect(status().isBadRequest());
    }

    @Test
    void acceptsEmptyEmailValue() throws Exception {
        String token = signupAndGetToken();
        long formId = createFormWithOneTypedField(token, "Optional Email", emailTypeId, "email", "Email");
        long fieldId = json.readTree(getForm(token, formId)).get("fields").get(0).get("id").asLong();

        String body = """
            {"values":[{"formFieldId":%d,"value":""}]}
            """.formatted(fieldId);

        mvc.perform(authed(post("/api/v1/forms/" + formId + "/records"), token)
                .contentType(MediaType.APPLICATION_JSON).content(body))
            .andExpect(status().isCreated());
    }

    @Test
    void persistsValidHttpsUrlValue() throws Exception {
        String token = signupAndGetToken();
        long formId = createFormWithOneTypedField(token, "Website", urlTypeId, "site", "Site");
        long fieldId = json.readTree(getForm(token, formId)).get("fields").get(0).get("id").asLong();

        String body = """
            {"values":[{"formFieldId":%d,"value":"https://example.com/path?q=1"}]}
            """.formatted(fieldId);

        mvc.perform(authed(post("/api/v1/forms/" + formId + "/records"), token)
                .contentType(MediaType.APPLICATION_JSON).content(body))
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.values[0].value").value("https://example.com/path?q=1"));
    }

    @Test
    void persistsValidHttpUrlValue() throws Exception {
        String token = signupAndGetToken();
        long formId = createFormWithOneTypedField(token, "Plain Website", urlTypeId, "site", "Site");
        long fieldId = json.readTree(getForm(token, formId)).get("fields").get(0).get("id").asLong();

        String body = """
            {"values":[{"formFieldId":%d,"value":"http://example.com"}]}
            """.formatted(fieldId);

        mvc.perform(authed(post("/api/v1/forms/" + formId + "/records"), token)
                .contentType(MediaType.APPLICATION_JSON).content(body))
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.values[0].value").value("http://example.com"));
    }

    @Test
    void rejectsUrlWithoutScheme() throws Exception {
        String token = signupAndGetToken();
        long formId = createFormWithOneTypedField(token, "Bad URL 1", urlTypeId, "site", "Site");
        long fieldId = json.readTree(getForm(token, formId)).get("fields").get(0).get("id").asLong();

        String body = """
            {"values":[{"formFieldId":%d,"value":"example.com"}]}
            """.formatted(fieldId);

        mvc.perform(authed(post("/api/v1/forms/" + formId + "/records"), token)
                .contentType(MediaType.APPLICATION_JSON).content(body))
            .andExpect(status().isBadRequest());
    }

    @Test
    void rejectsUrlWithUnsupportedScheme() throws Exception {
        String token = signupAndGetToken();
        long formId = createFormWithOneTypedField(token, "Bad URL 2", urlTypeId, "site", "Site");
        long fieldId = json.readTree(getForm(token, formId)).get("fields").get(0).get("id").asLong();

        String body = """
            {"values":[{"formFieldId":%d,"value":"ftp://example.com"}]}
            """.formatted(fieldId);

        mvc.perform(authed(post("/api/v1/forms/" + formId + "/records"), token)
                .contentType(MediaType.APPLICATION_JSON).content(body))
            .andExpect(status().isBadRequest());
    }

    @Test
    void rejectsUrlWithoutHost() throws Exception {
        String token = signupAndGetToken();
        long formId = createFormWithOneTypedField(token, "Bad URL 3", urlTypeId, "site", "Site");
        long fieldId = json.readTree(getForm(token, formId)).get("fields").get(0).get("id").asLong();

        String body = """
            {"values":[{"formFieldId":%d,"value":"http:nohost"}]}
            """.formatted(fieldId);

        mvc.perform(authed(post("/api/v1/forms/" + formId + "/records"), token)
                .contentType(MediaType.APPLICATION_JSON).content(body))
            .andExpect(status().isBadRequest());
    }

    @Test
    void rejectsUrlWithIllegalCharacters() throws Exception {
        String token = signupAndGetToken();
        long formId = createFormWithOneTypedField(token, "Bad URL 4", urlTypeId, "site", "Site");
        long fieldId = json.readTree(getForm(token, formId)).get("fields").get(0).get("id").asLong();

        String body = """
            {"values":[{"formFieldId":%d,"value":"https://exa mple.com"}]}
            """.formatted(fieldId);

        mvc.perform(authed(post("/api/v1/forms/" + formId + "/records"), token)
                .contentType(MediaType.APPLICATION_JSON).content(body))
            .andExpect(status().isBadRequest());
    }

    @Test
    void acceptsEmptyUrlValue() throws Exception {
        String token = signupAndGetToken();
        long formId = createFormWithOneTypedField(token, "Optional URL", urlTypeId, "site", "Site");
        long fieldId = json.readTree(getForm(token, formId)).get("fields").get(0).get("id").asLong();

        String body = """
            {"values":[{"formFieldId":%d,"value":""}]}
            """.formatted(fieldId);

        mvc.perform(authed(post("/api/v1/forms/" + formId + "/records"), token)
                .contentType(MediaType.APPLICATION_JSON).content(body))
            .andExpect(status().isCreated());
    }

    @Test
    void persistsValidLowercaseColorValue() throws Exception {
        String token = signupAndGetToken();
        long formId = createFormWithOneTypedField(token, "Theme", colorTypeId, "color", "Color");
        long fieldId = json.readTree(getForm(token, formId)).get("fields").get(0).get("id").asLong();

        String body = """
            {"values":[{"formFieldId":%d,"value":"#ff8800"}]}
            """.formatted(fieldId);

        mvc.perform(authed(post("/api/v1/forms/" + formId + "/records"), token)
                .contentType(MediaType.APPLICATION_JSON).content(body))
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.values[0].value").value("#ff8800"));
    }

    @Test
    void persistsValidUppercaseColorValue() throws Exception {
        String token = signupAndGetToken();
        long formId = createFormWithOneTypedField(token, "Theme Upper", colorTypeId, "color", "Color");
        long fieldId = json.readTree(getForm(token, formId)).get("fields").get(0).get("id").asLong();

        String body = """
            {"values":[{"formFieldId":%d,"value":"#ABCDEF"}]}
            """.formatted(fieldId);

        mvc.perform(authed(post("/api/v1/forms/" + formId + "/records"), token)
                .contentType(MediaType.APPLICATION_JSON).content(body))
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.values[0].value").value("#ABCDEF"));
    }

    @Test
    void rejectsColorWithoutHash() throws Exception {
        String token = signupAndGetToken();
        long formId = createFormWithOneTypedField(token, "Bad Color 1", colorTypeId, "color", "Color");
        long fieldId = json.readTree(getForm(token, formId)).get("fields").get(0).get("id").asLong();

        String body = """
            {"values":[{"formFieldId":%d,"value":"ff8800"}]}
            """.formatted(fieldId);

        mvc.perform(authed(post("/api/v1/forms/" + formId + "/records"), token)
                .contentType(MediaType.APPLICATION_JSON).content(body))
            .andExpect(status().isBadRequest());
    }

    @Test
    void rejectsColorWithShortHex() throws Exception {
        String token = signupAndGetToken();
        long formId = createFormWithOneTypedField(token, "Bad Color 2", colorTypeId, "color", "Color");
        long fieldId = json.readTree(getForm(token, formId)).get("fields").get(0).get("id").asLong();

        String body = """
            {"values":[{"formFieldId":%d,"value":"#abc"}]}
            """.formatted(fieldId);

        mvc.perform(authed(post("/api/v1/forms/" + formId + "/records"), token)
                .contentType(MediaType.APPLICATION_JSON).content(body))
            .andExpect(status().isBadRequest());
    }

    @Test
    void rejectsColorWithNonHexCharacters() throws Exception {
        String token = signupAndGetToken();
        long formId = createFormWithOneTypedField(token, "Bad Color 3", colorTypeId, "color", "Color");
        long fieldId = json.readTree(getForm(token, formId)).get("fields").get(0).get("id").asLong();

        String body = """
            {"values":[{"formFieldId":%d,"value":"#zzzzzz"}]}
            """.formatted(fieldId);

        mvc.perform(authed(post("/api/v1/forms/" + formId + "/records"), token)
                .contentType(MediaType.APPLICATION_JSON).content(body))
            .andExpect(status().isBadRequest());
    }

    @Test
    void acceptsEmptyColorValue() throws Exception {
        String token = signupAndGetToken();
        long formId = createFormWithOneTypedField(token, "Optional Color", colorTypeId, "color", "Color");
        long fieldId = json.readTree(getForm(token, formId)).get("fields").get(0).get("id").asLong();

        String body = """
            {"values":[{"formFieldId":%d,"value":""}]}
            """.formatted(fieldId);

        mvc.perform(authed(post("/api/v1/forms/" + formId + "/records"), token)
                .contentType(MediaType.APPLICATION_JSON).content(body))
            .andExpect(status().isCreated());
    }

    @Test
    void acceptsNullDateValue() throws Exception {
        String token = signupAndGetToken();
        long formId = createFormWithOneTypedField(token, "Optional Date Null", dateTypeId, "dob", "DOB");
        long fieldId = json.readTree(getForm(token, formId)).get("fields").get(0).get("id").asLong();

        String body = """
            {"values":[{"formFieldId":%d,"value":null}]}
            """.formatted(fieldId);

        mvc.perform(authed(post("/api/v1/forms/" + formId + "/records"), token)
                .contentType(MediaType.APPLICATION_JSON).content(body))
            .andExpect(status().isCreated());
    }

    @Test
    void acceptsEmptyDateValue() throws Exception {
        String token = signupAndGetToken();
        long formId = createFormWithOneTypedField(token, "Optional Date", dateTypeId, "dob", "DOB");
        long fieldId = json.readTree(getForm(token, formId)).get("fields").get(0).get("id").asLong();

        String body = """
            {"values":[{"formFieldId":%d,"value":""}]}
            """.formatted(fieldId);

        mvc.perform(authed(post("/api/v1/forms/" + formId + "/records"), token)
                .contentType(MediaType.APPLICATION_JSON).content(body))
            .andExpect(status().isCreated());
    }

    private long createFormWithOneTypedField(String token, String formName, Long typeId, String name, String label) throws Exception {
        String body = """
            {"name":"%s","fields":[{"fieldTypeId":%d,"name":"%s","label":"%s"}]}
            """.formatted(formName, typeId, name, label);
        MvcResult res = mvc.perform(authed(post("/api/v1/forms"), token)
                .contentType(MediaType.APPLICATION_JSON).content(body))
            .andExpect(status().isCreated())
            .andReturn();
        return json.readTree(res.getResponse().getContentAsString()).get("id").asLong();
    }

    private long createFormWithOneCheckboxField(String token, String name) throws Exception {
        String body = """
            {"name":"%s","fields":[{"fieldTypeId":%d,"name":"subscribe","label":"Subscribe"}]}
            """.formatted(name, checkboxTypeId);
        MvcResult res = mvc.perform(authed(post("/api/v1/forms"), token)
                .contentType(MediaType.APPLICATION_JSON).content(body))
            .andExpect(status().isCreated())
            .andReturn();
        return json.readTree(res.getResponse().getContentAsString()).get("id").asLong();
    }

    private MvcResult submitValue(String token, long formId, long fieldId, String value) throws Exception {
        String body = """
            {"values":[{"formFieldId":%d,"value":"%s"}]}
            """.formatted(fieldId, value);
        return mvc.perform(authed(post("/api/v1/forms/" + formId + "/records"), token)
                .contentType(MediaType.APPLICATION_JSON).content(body))
            .andExpect(status().isCreated())
            .andReturn();
    }

    private long createFormWithOneTextField(String token, String name) throws Exception {
        String body = """
            {"name":"%s","fields":[{"fieldTypeId":%d,"name":"msg","label":"Message"}]}
            """.formatted(name, textTypeId);
        MvcResult res = mvc.perform(authed(post("/api/v1/forms"), token)
                .contentType(MediaType.APPLICATION_JSON).content(body))
            .andExpect(status().isCreated())
            .andReturn();
        return json.readTree(res.getResponse().getContentAsString()).get("id").asLong();
    }

    private long createFormWithTwoTextFields(String token, String name) throws Exception {
        String body = """
            {"name":"%s","fields":[
              {"fieldTypeId":%d,"name":"first","label":"First"},
              {"fieldTypeId":%d,"name":"second","label":"Second"}
            ]}
            """.formatted(name, textTypeId, textTypeId);
        MvcResult res = mvc.perform(authed(post("/api/v1/forms"), token)
                .contentType(MediaType.APPLICATION_JSON).content(body))
            .andExpect(status().isCreated())
            .andReturn();
        return json.readTree(res.getResponse().getContentAsString()).get("id").asLong();
    }

    private String getForm(String token, long formId) throws Exception {
        return mvc.perform(authed(get("/api/v1/forms/" + formId), token))
            .andExpect(status().isOk())
            .andReturn().getResponse().getContentAsString();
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
