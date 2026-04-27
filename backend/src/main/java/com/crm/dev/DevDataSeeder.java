package com.crm.dev;

import com.crm.company.Company;
import com.crm.company.CompanyRepository;
import com.crm.contact.Contact;
import com.crm.contact.ContactRepository;
import com.crm.fieldtype.FieldType;
import com.crm.fieldtype.FieldTypeRepository;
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
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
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
        "range",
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
    private final PasswordEncoder passwordEncoder;

    DevDataSeeder(
        TenantRepository tenants,
        UserRepository users,
        CompanyRepository companies,
        ContactRepository contacts,
        FieldTypeRepository fieldTypes,
        RoleRepository roles,
        UserRoleRepository userRoles,
        PasswordEncoder passwordEncoder
    ) {
        this.tenants = tenants;
        this.users = users;
        this.companies = companies;
        this.contacts = contacts;
        this.fieldTypes = fieldTypes;
        this.roles = roles;
        this.userRoles = userRoles;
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

        log.info("seeded dev tenant '{}' — sign in with {} / {}", TENANT_NAME, DEMO_EMAIL, DEMO_PASSWORD);
        log.info("seeded admin user {} / {} for tenant '{}'", OWNER_EMAIL, OWNER_PASSWORD, TENANT_NAME);
        log.info("seeded {} extra tenants, {} extra users, {} companies with {} contacts (faker seed={})",
            EXTRA_TENANT_COUNT, EXTRA_USER_COUNT, COMPANY_COUNT, contactBatch.size(), FAKER_SEED);
    }
}
