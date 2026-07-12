package com.crm.dev;

import com.crm.company.Company;
import com.crm.company.CompanyRepository;
import com.crm.contact.Contact;
import com.crm.contact.ContactRepository;
import com.crm.deal.Deal;
import com.crm.deal.DealContact;
import com.crm.deal.DealContactRepository;
import com.crm.deal.DealRepository;
import com.crm.dealstage.DealStage;
import com.crm.dealstage.DealStageRepository;
import com.crm.field.Field;
import com.crm.field.FieldRepository;
import com.crm.fieldtype.FieldType;
import com.crm.fieldtype.FieldTypeRepository;
import com.crm.followup.Followup;
import com.crm.followup.FollowupRepository;
import com.crm.followuptype.FollowupType;
import com.crm.followuptype.FollowupTypeRepository;
import com.crm.form.Form;
import com.crm.form.FormRepository;
import com.crm.formfield.FormField;
import com.crm.formfield.FormFieldRepository;
import com.crm.formfieldrecordlarge.FormFieldRecordLarge;
import com.crm.formfieldrecordlarge.FormFieldRecordLargeRepository;
import com.crm.formfieldoption.FormFieldOption;
import com.crm.formfieldoption.FormFieldOptionRepository;
import com.crm.formfieldrecord.FormFieldRecord;
import com.crm.formfieldrecord.FormFieldRecordRepository;
import com.crm.formgroup.FormGroup;
import com.crm.formgroup.FormGroupRepository;
import com.crm.formgrouprow.FormGroupRow;
import com.crm.formgrouprow.FormGroupRowRepository;
import com.crm.formrecord.FormRecord;
import com.crm.formrecord.FormRecordRepository;
import com.crm.lead.Lead;
import com.crm.lead.LeadRepository;
import com.crm.leadstatus.LeadStatus;
import com.crm.leadstatus.LeadStatusRepository;
import com.crm.leadstatus.LeadStatusSeeder;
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

import java.time.Duration;
import java.time.Instant;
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
    static final String OWNER_EMAIL = "admin@example.com";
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

    static final String COMPLETE_FORM_NAME = "Patient Encounter";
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
            "url");

    static final List<String> FOLLOWUP_TYPE_NAMES = List.of(
            "call",
            "text",
            "email");

    static final int FOLLOWUP_COUNT = 100;
    static final int LEAD_COUNT = 30;
    static final int DEAL_COUNT = 25;

    private final TenantRepository tenants;
    private final UserRepository users;
    private final CompanyRepository companies;
    private final ContactRepository contacts;
    private final FieldTypeRepository fieldTypes;
    private final FollowupTypeRepository followupTypes;
    private final FollowupRepository followups;
    private final LeadStatusRepository leadStatuses;
    private final LeadStatusSeeder leadStatusSeeder;
    private final com.crm.dealstage.DealStageSeeder dealStageSeeder;
    private final DealStageRepository dealStages;
    private final DealRepository deals;
    private final DealContactRepository dealContacts;
    private final LeadRepository leads;
    private final RoleRepository roles;
    private final UserRoleRepository userRoles;
    private final FieldRepository fields;
    private final FormRepository forms;
    private final FormGroupRepository formGroups;
    private final FormGroupRowRepository formGroupRows;
    private final FormFieldRepository formFields;
    private final FormFieldOptionRepository formFieldOptions;
    private final FormRecordRepository formRecords;
    private final FormFieldRecordRepository formFieldRecords;
    private final FormFieldRecordLargeRepository formFieldRecordsLarge;
    private final PasswordEncoder passwordEncoder;

    DevDataSeeder(
            TenantRepository tenants,
            UserRepository users,
            CompanyRepository companies,
            ContactRepository contacts,
            FieldTypeRepository fieldTypes,
            FollowupTypeRepository followupTypes,
            FollowupRepository followups,
            LeadStatusRepository leadStatuses,
            LeadStatusSeeder leadStatusSeeder,
            com.crm.dealstage.DealStageSeeder dealStageSeeder,
            DealStageRepository dealStages,
            DealRepository deals,
            DealContactRepository dealContacts,
            LeadRepository leads,
            RoleRepository roles,
            UserRoleRepository userRoles,
            FieldRepository fields,
            FormRepository forms,
            FormGroupRepository formGroups,
            FormGroupRowRepository formGroupRows,
            FormFieldRepository formFields,
            FormFieldOptionRepository formFieldOptions,
            FormRecordRepository formRecords,
            FormFieldRecordRepository formFieldRecords,
            FormFieldRecordLargeRepository formFieldRecordsLarge,
            PasswordEncoder passwordEncoder) {
        this.tenants = tenants;
        this.users = users;
        this.companies = companies;
        this.contacts = contacts;
        this.fieldTypes = fieldTypes;
        this.followupTypes = followupTypes;
        this.followups = followups;
        this.leadStatuses = leadStatuses;
        this.leadStatusSeeder = leadStatusSeeder;
        this.dealStageSeeder = dealStageSeeder;
        this.dealStages = dealStages;
        this.deals = deals;
        this.dealContacts = dealContacts;
        this.leads = leads;
        this.roles = roles;
        this.userRoles = userRoles;
        this.fields = fields;
        this.forms = forms;
        this.formGroups = formGroups;
        this.formGroupRows = formGroupRows;
        this.formFields = formFields;
        this.formFieldOptions = formFieldOptions;
        this.formRecords = formRecords;
        this.formFieldRecords = formFieldRecords;
        this.formFieldRecordsLarge = formFieldRecordsLarge;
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

        for (String name : FOLLOWUP_TYPE_NAMES) {
            if (!followupTypes.existsByName(name)) {
                followupTypes.save(new FollowupType(name));
            }
        }

        Role adminRole = roles.findByName(ROLE_ADMIN).orElseGet(() -> roles.save(new Role(ROLE_ADMIN)));
        roles.findByName(ROLE_OWNER).orElseGet(() -> roles.save(new Role(ROLE_OWNER)));

        if (tenants.existsByName(TENANT_NAME)) {
            log.info("dev seed already present (tenant '{}'); skipping", TENANT_NAME);
            return;
        }

        Tenant t = tenants.save(new Tenant(TENANT_NAME));
        leadStatusSeeder.seedDefaults(t.getId());
        dealStageSeeder.seedDefaults(t.getId());
        User demo = users.save(new User(t.getId(), DEMO_EMAIL, passwordEncoder.encode(DEMO_PASSWORD), "Demo", "User"));

        User owner = users
                .save(new User(t.getId(), OWNER_EMAIL, passwordEncoder.encode(OWNER_PASSWORD), "Owner", "Account"));
        userRoles.save(new UserRole(t.getId(), owner.getId(), adminRole.getId()));

        Faker faker = new Faker(Locale.ENGLISH, new Random(FAKER_SEED));

        Set<String> seen = new HashSet<>();
        seen.add(TENANT_NAME);
        List<Tenant> extraTenantList = new ArrayList<>();
        while (extraTenantList.size() < EXTRA_TENANT_COUNT) {
            String name = faker.company().name();
            if (seen.add(name)) {
                Tenant extra = tenants.save(new Tenant(name));
                leadStatusSeeder.seedDefaults(extra.getId());
                dealStageSeeder.seedDefaults(extra.getId());
                extraTenantList.add(extra);
            }
        }

        Set<String> seenEmails = new HashSet<>(List.of(DEMO_EMAIL, OWNER_EMAIL));
        int extraUsers = 0;
        String passwordHash = passwordEncoder.encode(EXTRA_USER_PASSWORD);
        while (extraUsers < EXTRA_USER_COUNT) {
            Tenant tenant = extraTenantList.get(faker.number().numberBetween(0, extraTenantList.size()));
            String firstName = faker.name().firstName();
            String lastName = faker.name().lastName();
            String email = firstName.toLowerCase(Locale.ROOT) + "@example.test";
            if (seenEmails.add(email)) {
                users.save(new User(tenant.getId(), email, passwordHash, firstName, lastName));
                extraUsers++;
            }
        }

        List<Company> companyBatch = new ArrayList<>();
        List<Contact> contactBatch = new ArrayList<>();
        for (int i = 0; i < COMPANY_COUNT; i++) {
            Company c = companies.save(new Company(t.getId(), faker.company().name()));
            companyBatch.add(c);
            int n = faker.number().numberBetween(MIN_CONTACTS_PER_COMPANY, MAX_CONTACTS_PER_COMPANY + 1);
            for (int j = 0; j < n; j++) {
                String first = faker.name().firstName();
                String last = faker.name().lastName();
                Contact ct = new Contact(t.getId(), c.getId(), first);
                ct.setLastName(last);
                ct.setEmail(faker.internet().emailAddress(
                        (first + "." + last).toLowerCase(Locale.ROOT).replaceAll("[^a-z.]", "")));
                contactBatch.add(ct);
            }
        }
        contacts.saveAll(contactBatch);

        seedCompleteForm(t.getId(), owner.getId());

        seedFollowups(t.getId(), List.of(demo.getId(), owner.getId()), contactBatch, faker);

        seedLeads(t.getId(), faker);

        seedDeals(t.getId(), List.of(demo.getId(), owner.getId()), companyBatch, contactBatch, faker);

        log.info("seeded dev tenant '{}' — sign in with {} / {}", TENANT_NAME, DEMO_EMAIL, DEMO_PASSWORD);
        log.info("seeded admin user {} / {} for tenant '{}'", OWNER_EMAIL, OWNER_PASSWORD, TENANT_NAME);
        log.info("seeded {} extra tenants, {} extra users, {} companies with {} contacts (faker seed={})",
                EXTRA_TENANT_COUNT, EXTRA_USER_COUNT, COMPANY_COUNT, contactBatch.size(), FAKER_SEED);
    }

    private void seedDeals(
            Long tenantId,
            List<Long> ownerIds,
            List<Company> companyBatch,
            List<Contact> contactBatch,
            Faker faker) {
        List<DealStage> stageRefs = dealStages.findAllByTenantId(tenantId,
                org.springframework.data.domain.Sort.by("position"));
        Map<Long, List<Contact>> contactsByCompany = new HashMap<>();
        for (Contact c : contactBatch) {
            contactsByCompany.computeIfAbsent(c.getCompanyId(), k -> new ArrayList<>()).add(c);
        }

        Map<Long, Integer> stageCursor = new HashMap<>();
        for (int i = 0; i < DEAL_COUNT; i++) {
            Company company = companyBatch.get(faker.number().numberBetween(0, companyBatch.size()));
            DealStage stage = stageRefs.get(faker.number().numberBetween(0, stageRefs.size()));
            Long ownerId = ownerIds.get(faker.number().numberBetween(0, ownerIds.size()));
            int position = stageCursor.getOrDefault(stage.getId(), 0);
            stageCursor.put(stage.getId(), position + 1);

            Deal d = new Deal(tenantId, company.getId(), stage.getId(), ownerId,
                    faker.commerce().productName() + " — " + company.getName());
            d.setAmount(java.math.BigDecimal.valueOf(faker.number().numberBetween(500, 250_000)));
            d.setExpectedCloseDate(java.time.LocalDate.now().plusDays(faker.number().numberBetween(7, 180)));
            d.setPosition(position);
            if (stage.isClosed() && faker.bool().bool()) {
                d.setArchivedAt(Instant.now().minus(Duration.ofDays(faker.number().numberBetween(1, 30))));
            }
            Deal saved = deals.save(d);

            List<Contact> companyContacts = contactsByCompany.getOrDefault(company.getId(), List.of());
            int linkCount = Math.min(companyContacts.size(), faker.number().numberBetween(1, 3));
            for (int j = 0; j < linkCount; j++) {
                Contact ct = companyContacts.get(j);
                dealContacts.save(new DealContact(tenantId, saved.getId(), ct.getId()));
            }
        }
        log.info("seeded {} deals across stages for tenant {}", DEAL_COUNT, tenantId);
    }

    private void seedLeads(Long tenantId, Faker faker) {
        List<LeadStatus> statusRefs = leadStatuses.findAllByTenantId(tenantId,
                org.springframework.data.domain.Sort.by("id"));
        List<Lead> batch = new ArrayList<>();
        for (int i = 0; i < LEAD_COUNT; i++) {
            String first = faker.name().firstName();
            String last = faker.name().lastName();
            LeadStatus status = statusRefs.get(faker.number().numberBetween(0, statusRefs.size()));
            Lead l = new Lead(tenantId, status.getId(), last);
            l.setFirstName(first);
            l.setCompanyName(faker.company().name());
            l.setEmail(faker.internet().emailAddress(
                    (first + "." + last).toLowerCase(Locale.ROOT).replaceAll("[^a-z.]", "")));
            l.setPhone(faker.phoneNumber().cellPhone());
            batch.add(l);
        }
        leads.saveAll(batch);
        log.info("seeded {} leads for tenant {}", LEAD_COUNT, tenantId);
    }

    private void seedFollowups(Long tenantId, List<Long> userIds, List<Contact> contactBatch, Faker faker) {
        List<FollowupType> typeRefs = new ArrayList<>();
        for (String name : FOLLOWUP_TYPE_NAMES) {
            typeRefs.add(followupTypes.findByName(name).orElseThrow());
        }
        Instant now = Instant.now();
        List<Followup> batch = new ArrayList<>();
        for (int i = 0; i < FOLLOWUP_COUNT; i++) {
            Long userId = userIds.get(faker.number().numberBetween(0, userIds.size()));
            Contact contact = contactBatch.get(faker.number().numberBetween(0, contactBatch.size()));
            FollowupType type = typeRefs.get(faker.number().numberBetween(0, typeRefs.size()));
            int offsetMinutes = faker.number().numberBetween(-60 * 24 * 60, 60 * 24 * 60);
            Instant whenAt = now.plus(Duration.ofMinutes(offsetMinutes));
            Followup f = new Followup(tenantId, userId, contact.getId(), type.getId(), whenAt);
            f.setCompleted(whenAt.isBefore(now) && faker.bool().bool());
            f.setNotes(faker.lorem().sentence());
            batch.add(f);
        }
        followups.saveAll(batch);
        log.info("seeded {} followups across users {}", FOLLOWUP_COUNT, userIds);
    }

    private void seedCompleteForm(Long tenantId, Long userId) {
        Form form = forms.save(new Form(tenantId, COMPLETE_FORM_NAME));

        Map<String, FieldType> typesByName = new HashMap<>();
        for (String name : FIELD_TYPE_NAMES) {
            typesByName.put(name, fieldTypes.findByName(name).orElseThrow());
        }

        List<GroupSpec> spec = patientEncounterSpec();

        Map<String, FormField> formFieldByName = new LinkedHashMap<>();
        Map<String, String> typeByFieldName = new HashMap<>();
        Map<String, List<FormFieldOption>> optionsByFieldName = new HashMap<>();

        for (int g = 0; g < spec.size(); g++) {
            GroupSpec gs = spec.get(g);
            FormGroup group = formGroups.save(new FormGroup(tenantId, form.getId(), g));
            group.setTitle(gs.title());
            formGroups.save(group);

            for (int r = 0; r < gs.rows().size(); r++) {
                RowSpec rs = gs.rows().get(r);
                FormGroupRow row = formGroupRows.save(new FormGroupRow(tenantId, group.getId(), r));
                for (int f = 0; f < rs.fields().size(); f++) {
                    FieldSpec fs = rs.fields().get(f);
                    FieldType type = typesByName.get(fs.typeName());
                    Field field = fields.save(buildSpecField(tenantId, type, fs));
                    FormField ff = formFields.save(new FormField(tenantId, row.getId(), field.getId(), f));
                    formFieldByName.put(fs.name(), ff);
                    typeByFieldName.put(fs.name(), fs.typeName());

                    if (!fs.options().isEmpty()) {
                        List<FormFieldOption> opts = new ArrayList<>();
                        for (int i = 0; i < fs.options().size(); i++) {
                            opts.add(formFieldOptions.save(
                                    new FormFieldOption(tenantId, ff.getId(), fs.options().get(i), i)));
                        }
                        optionsByFieldName.put(fs.name(), opts);
                    }
                }
            }
        }

        for (int r = 0; r < COMPLETE_FORM_RECORD_COUNT; r++) {
            FormRecord record = formRecords.save(new FormRecord(tenantId, form.getId(), userId));
            Map<String, String> values = buildSampleValues(optionsByFieldName, r);
            for (Map.Entry<String, FormField> entry : formFieldByName.entrySet()) {
                String name = entry.getKey();
                FormField ff = entry.getValue();
                String typeName = typeByFieldName.get(name);
                String value = values.get(name);
                if ("textarea".equals(typeName) || "checkboxes".equals(typeName)) {
                    FormFieldRecordLarge lr = new FormFieldRecordLarge(
                            tenantId, record.getId(), ff.getId(), userId);
                    lr.setValue(value);
                    formFieldRecordsLarge.save(lr);
                } else {
                    FormFieldRecord fr = new FormFieldRecord(
                            tenantId, record.getId(), ff.getId(), userId);
                    fr.setValue(value);
                    formFieldRecords.save(fr);
                }
            }
        }

        form.setActive(true);
        forms.save(form);

        log.info("seeded patient encounter form '{}' with {} fields and {} records",
                COMPLETE_FORM_NAME, formFieldByName.size(), COMPLETE_FORM_RECORD_COUNT);
    }

    private static Field buildSpecField(Long tenantId, FieldType type, FieldSpec fs) {
        Field f = new Field(tenantId, type.getId(), fs.name(), fs.label());
        f.setPlaceholder(fs.placeholder());
        f.setHelp(fs.help());
        return f;
    }

    private static List<GroupSpec> patientEncounterSpec() {
        return List.of(
                new GroupSpec("Patient Demographics", List.of(
                        new RowSpec(List.of(
                                FieldSpec.of("text", "first_name", "First Name", "First Name", null),
                                FieldSpec.of("text", "last_name", "Last Name", "Last Name", null))),
                        new RowSpec(List.of(
                                FieldSpec.of("date", "date_of_birth", "Date of Birth", "YYYY-MM-DD", null),
                                FieldSpec.options("radio", "sex", "Sex", null, "Sex assigned at birth",
                                        List.of("Male", "Female", "Other")))),
                        new RowSpec(List.of(
                                FieldSpec.of("email", "email", "Email", "patient@example.com", null),
                                FieldSpec.of("url", "patient_portal_url", "Patient Portal URL",
                                        "https://portal.example.com/...", null))))),
                new GroupSpec("Visit", List.of(
                        new RowSpec(List.of(
                                FieldSpec.of("datetime", "visit_datetime", "Visit Date & Time", null, null),
                                FieldSpec.of("time", "appointment_time", "Appointment Time", null,
                                        "Scheduled start time"))),
                        new RowSpec(List.of(
                                FieldSpec.options("select", "visit_type", "Visit Type", null, null,
                                        List.of("New Patient", "Follow-up", "Annual Physical", "Urgent Care")))),
                        new RowSpec(List.of(
                                FieldSpec.of("checkbox", "consent_signed", "Consent Signed", null,
                                        "Patient has signed treatment consent"))))),
                new GroupSpec("Vitals", List.of(
                        new RowSpec(List.of(
                                FieldSpec.of("number", "temperature_f", "Temperature (°F)", "98.6", null),
                                FieldSpec.of("number", "heart_rate_bpm", "Heart Rate (bpm)", "72", null))),
                        new RowSpec(List.of(
                                FieldSpec.of("number", "systolic_bp", "Systolic BP", "120", "mmHg"),
                                FieldSpec.of("number", "diastolic_bp", "Diastolic BP", "80", "mmHg"))),
                        new RowSpec(List.of(
                                FieldSpec.of("number", "weight_lbs", "Weight (lbs)", "150", null))))),
                new GroupSpec("Clinical", List.of(
                        new RowSpec(List.of(
                                FieldSpec.options("checkboxes", "known_allergies", "Known Allergies", null,
                                        "Select all that apply",
                                        List.of("Penicillin", "Sulfa", "Latex", "Peanuts")))),
                        new RowSpec(List.of(
                                FieldSpec.of("textarea", "chief_complaint", "Chief Complaint",
                                        "Reason for visit in patient's words", null))),
                        new RowSpec(List.of(
                                FieldSpec.of("textarea", "assessment_plan", "Assessment & Plan", null, null))),
                        new RowSpec(List.of(
                                FieldSpec.of("color", "chart_tag_color", "Chart Tag Color", null,
                                        "Visual marker for chart"))))));
    }

    private static Map<String, String> buildSampleValues(
            Map<String, List<FormFieldOption>> optionsByFieldName, int idx) {
        Map<String, String> v = new HashMap<>();

        v.put("first_name", idx == 0 ? "Sarah" : "Michael");
        v.put("last_name", idx == 0 ? "Johnson" : "Chen");
        v.put("date_of_birth", idx == 0 ? "1985-03-12" : "1972-11-04");
        v.put("sex", String.valueOf(optionsByFieldName.get("sex").get(idx == 0 ? 1 : 0).getId()));
        v.put("email", idx == 0 ? "sarah.johnson@example.test" : "michael.chen@example.test");
        v.put("patient_portal_url", idx == 0
                ? "https://portal.example.test/patients/1001"
                : "https://portal.example.test/patients/1002");

        v.put("visit_datetime", idx == 0 ? "2026-04-28T09:30:00" : "2026-04-28T14:15:00");
        v.put("appointment_time", idx == 0 ? "09:30" : "14:15");
        v.put("visit_type", String.valueOf(
                optionsByFieldName.get("visit_type").get(idx == 0 ? 1 : 0).getId()));
        v.put("consent_signed", "1");

        v.put("temperature_f", idx == 0 ? "98.4" : "99.1");
        v.put("heart_rate_bpm", idx == 0 ? "72" : "88");
        v.put("systolic_bp", idx == 0 ? "118" : "134");
        v.put("diastolic_bp", idx == 0 ? "76" : "85");
        v.put("weight_lbs", idx == 0 ? "142" : "186");

        List<FormFieldOption> allergies = optionsByFieldName.get("known_allergies");
        StringBuilder allergyJson = new StringBuilder("{");
        for (int i = 0; i < allergies.size(); i++) {
            if (i > 0)
                allergyJson.append(",");
            boolean checked = idx == 0 ? i == 0 : (i == 1 || i == 3);
            allergyJson.append("\"").append(allergies.get(i).getId()).append("\":")
                    .append(checked ? "1" : "0");
        }
        allergyJson.append("}");
        v.put("known_allergies", allergyJson.toString());

        v.put("chief_complaint", idx == 0
                ? "Persistent cough and sore throat for the past 5 days; mild fevers in the evenings."
                : "Annual wellness visit; reports occasional knee pain after long runs.");
        v.put("assessment_plan", idx == 0
                ? "Likely viral URI. Symptomatic care, hydration, OTC analgesics. "
                        + "Return if fever > 102°F or symptoms persist > 10 days."
                : "Overall well. Recommend continued exercise, ice and rest for knee discomfort. "
                        + "Routine labs ordered.");
        v.put("chart_tag_color", idx == 0 ? "#4caf50" : "#ff9800");

        return v;
    }

    private record FieldSpec(
            String typeName, String name, String label,
            String placeholder, String help, List<String> options) {
        static FieldSpec of(String typeName, String name, String label,
                String placeholder, String help) {
            return new FieldSpec(typeName, name, label, placeholder, help, List.of());
        }

        static FieldSpec options(String typeName, String name, String label,
                String placeholder, String help, List<String> options) {
            return new FieldSpec(typeName, name, label, placeholder, help, options);
        }
    }

    private record RowSpec(List<FieldSpec> fields) {
    }

    private record GroupSpec(String title, List<RowSpec> rows) {
    }
}
