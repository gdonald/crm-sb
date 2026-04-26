package com.crm.dev;

import com.crm.company.Company;
import com.crm.company.CompanyRepository;
import com.crm.contact.Contact;
import com.crm.contact.ContactRepository;
import com.crm.fieldtype.FieldType;
import com.crm.fieldtype.FieldTypeRepository;
import com.crm.tenant.Tenant;
import com.crm.tenant.TenantRepository;
import com.crm.user.Role;
import com.crm.user.User;
import com.crm.user.UserRepository;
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

    static final String TENANT_SLUG = "demo";
    static final String DEMO_EMAIL = "demo@demo.test";
    static final String DEMO_PASSWORD = "demo1234";

    private final TenantRepository tenants;
    private final UserRepository users;
    private final CompanyRepository companies;
    private final ContactRepository contacts;
    private final FieldTypeRepository fieldTypes;
    private final PasswordEncoder passwordEncoder;

    DevDataSeeder(
        TenantRepository tenants,
        UserRepository users,
        CompanyRepository companies,
        ContactRepository contacts,
        FieldTypeRepository fieldTypes,
        PasswordEncoder passwordEncoder
    ) {
        this.tenants = tenants;
        this.users = users;
        this.companies = companies;
        this.contacts = contacts;
        this.fieldTypes = fieldTypes;
        this.passwordEncoder = passwordEncoder;
    }

    @Override
    @Transactional
    public void run(String... args) {
        if (!fieldTypes.existsByName("text")) {
            fieldTypes.save(new FieldType("text"));
        }

        if (tenants.existsBySlug(TENANT_SLUG)) {
            log.info("dev seed already present (tenant '{}'); skipping", TENANT_SLUG);
            return;
        }

        Tenant t = tenants.save(new Tenant("Demo", TENANT_SLUG));
        users.save(new User(t.getId(), DEMO_EMAIL, passwordEncoder.encode(DEMO_PASSWORD), Role.OWNER));

        Company acme    = companies.save(company(t.getId(), "Acme Corp",   "acme.test",    "Manufacturing", "200-500", "Long-time customer."));
        Company globex  = companies.save(company(t.getId(), "Globex",      "globex.test",  "SaaS",          "50-200",  "Renewal Q3."));
        Company initech = companies.save(company(t.getId(), "Initech",     "initech.test", "IT Services",   "10-50",   null));
        Company hooli   = companies.save(company(t.getId(), "Hooli",       "hooli.test",   "Tech",          "1000+",   "Strategic account."));

        contacts.saveAll(List.of(
            contact(t.getId(), acme.getId(),    "Ada",     "Lovelace",  "ada@acme.test",     "555-0101", "CTO"),
            contact(t.getId(), acme.getId(),    "Charles", "Babbage",   "charles@acme.test", "555-0102", "VP Engineering"),
            contact(t.getId(), globex.getId(),  "Grace",   "Hopper",    "grace@globex.test", "555-0201", "CEO"),
            contact(t.getId(), globex.getId(),  "Alan",    "Turing",    "alan@globex.test",  "555-0202", "Head of Product"),
            contact(t.getId(), initech.getId(), "Linus",   "Torvalds",  "linus@initech.test","555-0301", "Principal Engineer"),
            contact(t.getId(), initech.getId(), "Margaret","Hamilton",  "maggie@initech.test","555-0302","Director of Eng"),
            contact(t.getId(), hooli.getId(),   "Dennis",  "Ritchie",   "dennis@hooli.test", "555-0401", "Distinguished Engineer"),
            contact(t.getId(), hooli.getId(),   "Barbara", "Liskov",    "barbara@hooli.test","555-0402", "VP Architecture"),
            contact(t.getId(), hooli.getId(),   "Ken",     "Thompson",  "ken@hooli.test",    "555-0403", "Senior Fellow")
        ));

        log.info("seeded dev tenant '{}' — sign in with {} / {}", TENANT_SLUG, DEMO_EMAIL, DEMO_PASSWORD);
    }

    private static Company company(Long tenantId, String name, String domain, String industry, String size, String notes) {
        Company c = new Company(tenantId, name);
        c.setDomain(domain);
        c.setIndustry(industry);
        c.setSize(size);
        c.setNotes(notes);
        return c;
    }

    private static Contact contact(Long tenantId, Long companyId, String first, String last, String email, String phone, String title) {
        Contact ct = new Contact(tenantId, companyId, first);
        ct.setLastName(last);
        ct.setEmail(email);
        ct.setPhone(phone);
        ct.setTitle(title);
        return ct;
    }
}
