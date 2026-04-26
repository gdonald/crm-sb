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
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.CommandLineRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Component
@Profile("dev")
class DevDataSeeder implements CommandLineRunner {

    private static final Logger log = LoggerFactory.getLogger(DevDataSeeder.class);

    static final String TENANT_NAME = "Acme";
    static final String DEMO_EMAIL = "fred@aol.com";
    static final String DEMO_PASSWORD = "changeme";
    static final String OWNER_EMAIL = "gd@arkclear.net";
    static final String OWNER_PASSWORD = "changeme";
    static final String ROLE_ADMIN = "Admin";
    static final String ROLE_OWNER = "Owner";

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
        if (!fieldTypes.existsByName("text")) {
            fieldTypes.save(new FieldType("text"));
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

        Company acme    = companies.save(new Company(t.getId(), "Acme Corp"));
        Company globex  = companies.save(new Company(t.getId(), "Globex"));
        Company initech = companies.save(new Company(t.getId(), "Initech"));
        Company hooli   = companies.save(new Company(t.getId(), "Hooli"));

        contacts.saveAll(List.of(
            contact(t.getId(), acme.getId(),    "Ada",     "Lovelace",  "ada@acme.test"),
            contact(t.getId(), acme.getId(),    "Charles", "Babbage",   "charles@acme.test"),
            contact(t.getId(), globex.getId(),  "Grace",   "Hopper",    "grace@globex.test"),
            contact(t.getId(), globex.getId(),  "Alan",    "Turing",    "alan@globex.test"),
            contact(t.getId(), initech.getId(), "Linus",   "Torvalds",  "linus@initech.test"),
            contact(t.getId(), initech.getId(), "Margaret","Hamilton",  "maggie@initech.test"),
            contact(t.getId(), hooli.getId(),   "Dennis",  "Ritchie",   "dennis@hooli.test"),
            contact(t.getId(), hooli.getId(),   "Barbara", "Liskov",    "barbara@hooli.test"),
            contact(t.getId(), hooli.getId(),   "Ken",     "Thompson",  "ken@hooli.test")
        ));

        log.info("seeded dev tenant '{}' — sign in with {} / {}", TENANT_NAME, DEMO_EMAIL, DEMO_PASSWORD);
        log.info("seeded admin user {} / {} for tenant '{}'", OWNER_EMAIL, OWNER_PASSWORD, TENANT_NAME);
    }

    private static Contact contact(Long tenantId, Long companyId, String first, String last, String email) {
        Contact ct = new Contact(tenantId, companyId, first);
        ct.setLastName(last);
        ct.setEmail(email);
        return ct;
    }
}
