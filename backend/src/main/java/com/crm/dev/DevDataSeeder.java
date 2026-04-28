package com.crm.dev;

import com.crm.company.Company;
import com.crm.company.CompanyRepository;
import com.crm.contact.Contact;
import com.crm.contact.ContactRepository;
import com.crm.field.Field;
import com.crm.field.FieldRepository;
import com.crm.fieldtype.FieldType;
import com.crm.fieldtype.FieldTypeRepository;
import com.crm.form.Form;
import com.crm.form.FormRepository;
import com.crm.formfield.FormField;
import com.crm.formfield.FormFieldRepository;
import com.crm.formfieldlargerecord.FormFieldLargeRecord;
import com.crm.formfieldlargerecord.FormFieldLargeRecordRepository;
import com.crm.formfieldoption.FormFieldOption;
import com.crm.formfieldoption.FormFieldOptionRepository;
import com.crm.formfieldrecord.FormFieldRecord;
import com.crm.formfieldrecord.FormFieldRecordRepository;
import com.crm.formrecord.FormRecord;
import com.crm.formrecord.FormRecordRepository;
import com.crm.role.Role;
import com.crm.role.RoleRepository;
import com.crm.tenant.Tenant;
import com.crm.tenant.TenantRepository;
import com.crm.user.User;
import com.crm.user.UserRepository;
import com.crm.userrole.UserRole;
import com.crm.userrole.UserRoleRepository;
import net.datafaker.Faker;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.CommandLineRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Random;
import java.util.Set;

@Component
@Profile("dev")
class DevDataSeeder implements CommandLineRunner {

    private static final Logger log = LoggerFactory.getLogger(DevDataSeeder.class);

    static final String TENANT_NAME = "Acme";
    static final String DEMO_EMAIL = "fred@aol.com";
    static final String DEMO_PASSWORD = "changeme";
    static final String OWNER_EMAIL = "gd@darkclear.net";
    static final String OWNER_PASSWORD = "changeme";
    static final String ROLE_ADMIN = "Admin";
    static final String ROLE_OWNER = "Owner";

    static final int COMPANY_COUNT = 50;
    static final int MIN_CONTACTS_PER_COMPANY = 3;
    static final int MAX_CONTACTS_PER_COMPANY = 7;
    static final int EXTRA_TENANT_COUNT = 50;
    static final int EXTRA_USER_COUNT = 50;
    static final String EXTRA_USER_PASSWORD = "changeme";
    static final long FAKER_SEED = 42L;

    static final String COMPLETE_FORM_NAME = "Complete Field Showcase";
    static final int COMPLETE_FORM_RECORD_COUNT = 2;

    static final List<String> FIELD_TYPE_NAMES = List.of(
        "text",
        "textarea",
        "checkbox",
        "checkboxes",
        "select",
        "radio",
        "date",
        "time",
        "datetime",
        "number",
        "color",
        "email",
        "url"
    );

    private final TenantRepository tenants;
    private final UserRepository users;
    private final CompanyRepository companies;
    private final ContactRepository contacts;
    private final FieldTypeRepository fieldTypes;
    private final RoleRepository roles;
    private final UserRoleRepository userRoles;
    private final FieldRepository fields;
    private final FormRepository forms;
    private final FormFieldRepository formFields;
    private final FormFieldOptionRepository formFieldOptions;
    private final FormRecordRepository formRecords;
    private final FormFieldRecordRepository formFieldRecords;
    private final FormFieldLargeRecordRepository formFieldLargeRecords;
    private final PasswordEncoder passwordEncoder;

    DevDataSeeder(
        TenantRepository tenants,
        UserRepository users,
        CompanyRepository companies,
        ContactRepository contacts,
        FieldTypeRepository fieldTypes,
        RoleRepository roles,
        UserRoleRepository userRoles,
        FieldRepository fields,
        FormRepository forms,
        FormFieldRepository formFields,
        FormFieldOptionRepository formFieldOptions,
        FormRecordRepository formRecords,
        FormFieldRecordRepository formFieldRecords,
        FormFieldLargeRecordRepository formFieldLargeRecords,
        PasswordEncoder passwordEncoder
    ) {
        this.tenants = tenants;
        this.users = users;
        this.companies = companies;
        this.contacts = contacts;
        this.fieldTypes = fieldTypes;
        this.roles = roles;
        this.userRoles = userRoles;
        this.fields = fields;
        this.forms = forms;
        this.formFields = formFields;
        this.formFieldOptions = formFieldOptions;
        this.formRecords = formRecords;
        this.formFieldRecords = formFieldRecords;
        this.formFieldLargeRecords = formFieldLargeRecords;
        this.passwordEncoder = passwordEncoder;
    }

    @Override
    @Transactional
    public void run(String... args) {
        for (String name : FIELD_TYPE_NAMES) {
            if (!fieldTypes.existsByName(name)) {
                fieldTypes.save(new FieldType(name));
            }
        }

        Role adminRole = roles.findByName(ROLE_ADMIN).orElseGet(() -> roles.save(new Role(ROLE_ADMIN)));
        roles.findByName(ROLE_OWNER).orElseGet(() -> roles.save(new Role(ROLE_OWNER)));

        if (tenants.existsByName(TENANT_NAME)) {
            log.info("dev seed already present (tenant '{}'); skipping", TENANT_NAME);
            return;
        }

        Tenant t = tenants.save(new Tenant(TENANT_NAME));
        users.save(new User(t.getId(), DEMO_EMAIL, passwordEncoder.encode(DEMO_PASSWORD)));

        User owner = users.save(new User(t.getId(), OWNER_EMAIL, passwordEncoder.encode(OWNER_PASSWORD)));
        userRoles.save(new UserRole(t.getId(), owner.getId(), adminRole.getId()));

        Faker faker = new Faker(Locale.ENGLISH, new Random(FAKER_SEED));

        Set<String> seen = new HashSet<>();
        seen.add(TENANT_NAME);
        List<Tenant> extraTenantList = new ArrayList<>();
        while (extraTenantList.size() < EXTRA_TENANT_COUNT) {
            String name = faker.company().name();
            if (seen.add(name)) {
                extraTenantList.add(tenants.save(new Tenant(name)));
            }
        }

        Set<String> seenEmails = new HashSet<>(List.of(DEMO_EMAIL, OWNER_EMAIL));
        int extraUsers = 0;
        String passwordHash = passwordEncoder.encode(EXTRA_USER_PASSWORD);
        while (extraUsers < EXTRA_USER_COUNT) {
            Tenant tenant = extraTenantList.get(faker.number().numberBetween(0, extraTenantList.size()));
            String email = faker.name().firstName().toLowerCase(Locale.ROOT) + "@example.test";
            if (seenEmails.add(email)) {
                users.save(new User(tenant.getId(), email, passwordHash));
                extraUsers++;
            }
        }

        List<Contact> contactBatch = new ArrayList<>();
        for (int i = 0; i < COMPANY_COUNT; i++) {
            Company c = companies.save(new Company(t.getId(), faker.company().name()));
            int n = faker.number().numberBetween(MIN_CONTACTS_PER_COMPANY, MAX_CONTACTS_PER_COMPANY + 1);
            for (int j = 0; j < n; j++) {
                String first = faker.name().firstName();
                String last = faker.name().lastName();
                Contact ct = new Contact(t.getId(), c.getId(), first);
                ct.setLastName(last);
                ct.setEmail(faker.internet().emailAddress(
                    (first + "." + last).toLowerCase(Locale.ROOT).replaceAll("[^a-z.]", "")
                ));
                contactBatch.add(ct);
            }
        }
        contacts.saveAll(contactBatch);

        seedCompleteForm(t.getId(), owner.getId());

        log.info("seeded dev tenant '{}' — sign in with {} / {}", TENANT_NAME, DEMO_EMAIL, DEMO_PASSWORD);
        log.info("seeded admin user {} / {} for tenant '{}'", OWNER_EMAIL, OWNER_PASSWORD, TENANT_NAME);
        log.info("seeded {} extra tenants, {} extra users, {} companies with {} contacts (faker seed={})",
            EXTRA_TENANT_COUNT, EXTRA_USER_COUNT, COMPANY_COUNT, contactBatch.size(), FAKER_SEED);
    }

    private void seedCompleteForm(Long tenantId, Long userId) {
        Form form = forms.save(new Form(tenantId, COMPLETE_FORM_NAME));

        Map<String, FieldType> typesByName = new HashMap<>();
        for (String name : FIELD_TYPE_NAMES) {
            typesByName.put(name, fieldTypes.findByName(name).orElseThrow());
        }

        Map<String, FormField> formFieldByType = new LinkedHashMap<>();
        Map<String, List<FormFieldOption>> optionsByType = new HashMap<>();
        int position = 0;
        for (String typeName : FIELD_TYPE_NAMES) {
            FieldType type = typesByName.get(typeName);
            Field field = fields.save(buildField(tenantId, type, typeName));
            FormField ff = formFields.save(new FormField(tenantId, form.getId(), field.getId(), position++));
            formFieldByType.put(typeName, ff);

            if (Set.of("select", "radio", "checkboxes").contains(typeName)) {
                List<FormFieldOption> opts = new ArrayList<>();
                String[] names = {"Option A", "Option B", "Option C"};
                for (int i = 0; i < names.length; i++) {
                    opts.add(formFieldOptions.save(new FormFieldOption(tenantId, ff.getId(), names[i], i)));
                }
                optionsByType.put(typeName, opts);
            }
        }

        for (int r = 0; r < COMPLETE_FORM_RECORD_COUNT; r++) {
            FormRecord record = formRecords.save(new FormRecord(tenantId, form.getId(), userId));
            Map<String, String> values = buildSampleValues(optionsByType, r);
            for (Map.Entry<String, FormField> entry : formFieldByType.entrySet()) {
                String typeName = entry.getKey();
                FormField ff = entry.getValue();
                String value = values.get(typeName);
                if ("textarea".equals(typeName) || "checkboxes".equals(typeName)) {
                    FormFieldLargeRecord lr = new FormFieldLargeRecord(tenantId, record.getId(), ff.getId(), userId);
                    lr.setValue(value);
                    formFieldLargeRecords.save(lr);
                } else {
                    FormFieldRecord fr = new FormFieldRecord(tenantId, record.getId(), ff.getId(), userId);
                    fr.setValue(value);
                    formFieldRecords.save(fr);
                }
            }
        }

        form.setActive(true);
        forms.save(form);

        log.info("seeded complete form '{}' with {} fields and {} records",
            COMPLETE_FORM_NAME, FIELD_TYPE_NAMES.size(), COMPLETE_FORM_RECORD_COUNT);
    }

    private static Field buildField(Long tenantId, FieldType type, String typeName) {
        String label = Character.toUpperCase(typeName.charAt(0)) + typeName.substring(1) + " Field";
        Field f = new Field(tenantId, type.getId(), typeName + "_field", label);
        f.setPlaceholder("Enter " + typeName);
        f.setHelp("Sample " + typeName + " field");
        return f;
    }

    private static Map<String, String> buildSampleValues(Map<String, List<FormFieldOption>> optionsByType, int idx) {
        Map<String, String> v = new HashMap<>();
        v.put("text", idx == 0 ? "Hello world" : "Another sample");
        v.put("textarea", idx == 0
            ? "This is a longer textarea sample.\nIt may span multiple lines."
            : "Second record's textarea content with more detail across lines.");
        v.put("checkbox", idx == 0 ? "1" : "0");
        v.put("select", String.valueOf(optionsByType.get("select").get(idx % 3).getId()));
        v.put("radio", String.valueOf(optionsByType.get("radio").get((idx + 1) % 3).getId()));
        List<FormFieldOption> cbs = optionsByType.get("checkboxes");
        StringBuilder json = new StringBuilder("{");
        for (int i = 0; i < cbs.size(); i++) {
            if (i > 0) json.append(",");
            json.append("\"").append(cbs.get(i).getId()).append("\":").append((idx + i) % 2 == 0 ? "1" : "0");
        }
        json.append("}");
        v.put("checkboxes", json.toString());
        v.put("date", idx == 0 ? "2026-01-15" : "2026-04-28");
        v.put("time", idx == 0 ? "09:30" : "14:45");
        v.put("datetime", idx == 0 ? "2026-01-15T09:30:00" : "2026-04-28T14:45:00");
        v.put("number", idx == 0 ? "42" : "3.14");
        v.put("color", idx == 0 ? "#ff5733" : "#3498db");
        v.put("email", idx == 0 ? "alice@example.test" : "bob@example.test");
        v.put("url", idx == 0 ? "https://example.com" : "https://acme.test/path");
        return v;
    }
}
