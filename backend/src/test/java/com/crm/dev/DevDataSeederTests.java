package com.crm.dev;

import com.crm.company.CompanyRepository;
import com.crm.contact.ContactRepository;
import com.crm.fieldtype.FieldTypeRepository;
import com.crm.tenant.TenantRepository;
import com.crm.user.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest(properties = "spring.datasource.url=${TEST_DATABASE_URL:jdbc:postgresql://localhost:5432/crm_test}")
@ActiveProfiles("dev")
class DevDataSeederTests {

    @Autowired TenantRepository tenants;
    @Autowired UserRepository users;
    @Autowired CompanyRepository companies;
    @Autowired ContactRepository contacts;
    @Autowired FieldTypeRepository fieldTypes;
    @Autowired PasswordEncoder passwordEncoder;
    @Autowired JdbcTemplate jdbc;
    @Autowired DevDataSeeder seeder;

    @BeforeEach
    void resetDatabase() {
        jdbc.execute("TRUNCATE TABLE tenants RESTART IDENTITY CASCADE");
        jdbc.execute("TRUNCATE TABLE field_types RESTART IDENTITY CASCADE");
    }

    @Test
    void seederPopulatesDemoTenantWithCompaniesAndContacts() {
        seeder.run();

        assertThat(tenants.findBySlug(DevDataSeeder.TENANT_SLUG)).isPresent();
        assertThat(companies.count()).isEqualTo(4);
        assertThat(contacts.count()).isEqualTo(9);
    }

    @Test
    void seederSeedsTextFieldType() {
        seeder.run();

        assertThat(fieldTypes.findByName("text")).isPresent();
    }

    @Test
    void seederIsIdempotent() {
        seeder.run();
        seeder.run();

        assertThat(tenants.count()).isEqualTo(1);
        assertThat(companies.count()).isEqualTo(4);
        assertThat(contacts.count()).isEqualTo(9);
        assertThat(fieldTypes.count()).isEqualTo(1);
    }

    @Test
    void seededOwnerCanLogInWithDocumentedCredentials() {
        seeder.run();

        var owner = users.findByTenantIdAndEmail(
            tenants.findBySlug(DevDataSeeder.TENANT_SLUG).orElseThrow().getId(),
            DevDataSeeder.DEMO_EMAIL
        ).orElseThrow();

        assertThat(passwordEncoder.matches(DevDataSeeder.DEMO_PASSWORD, owner.getPasswordHash())).isTrue();
        assertThat(owner.getRole().name()).isEqualTo("OWNER");
    }
}
