package com.crm.dev;

import com.crm.company.CompanyRepository;
import com.crm.contact.ContactRepository;
import com.crm.fieldtype.FieldTypeRepository;
import com.crm.role.RoleRepository;
import com.crm.tenant.TenantRepository;
import com.crm.user.UserRepository;
import com.crm.userrole.UserRoleRepository;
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
    @Autowired RoleRepository roles;
    @Autowired UserRoleRepository userRoles;
    @Autowired PasswordEncoder passwordEncoder;
    @Autowired JdbcTemplate jdbc;
    @Autowired DevDataSeeder seeder;

    @BeforeEach
    void resetDatabase() {
        jdbc.execute("TRUNCATE TABLE tenants RESTART IDENTITY CASCADE");
        jdbc.execute("TRUNCATE TABLE field_types RESTART IDENTITY CASCADE");
        jdbc.execute("TRUNCATE TABLE roles RESTART IDENTITY CASCADE");
    }

    @Test
    void seederPopulatesDemoTenantWithCompaniesAndContacts() {
        seeder.run();

        assertThat(tenants.existsByName(DevDataSeeder.TENANT_NAME)).isTrue();
        assertThat(companies.count()).isEqualTo(4);
        assertThat(contacts.count()).isEqualTo(9);
    }

    @Test
    void seederSeedsTextFieldType() {
        seeder.run();

        assertThat(fieldTypes.findByName("text")).isPresent();
    }

    @Test
    void seederSeedsAdminAndOwnerRoles() {
        seeder.run();

        assertThat(roles.findByName(DevDataSeeder.ROLE_ADMIN)).isPresent();
        assertThat(roles.findByName(DevDataSeeder.ROLE_OWNER)).isPresent();
    }

    @Test
    void seederAssignsAdminRoleToOwnerUser() {
        seeder.run();

        var owner = users.findByEmail(DevDataSeeder.OWNER_EMAIL).orElseThrow();
        var adminRole = roles.findByName(DevDataSeeder.ROLE_ADMIN).orElseThrow();

        assertThat(passwordEncoder.matches(DevDataSeeder.OWNER_PASSWORD, owner.getPasswordHash())).isTrue();
        assertThat(userRoles.existsByTenantIdAndUserIdAndRoleId(
            owner.getTenantId(), owner.getId(), adminRole.getId())).isTrue();
    }

    @Test
    void seederIsIdempotent() {
        seeder.run();
        seeder.run();

        assertThat(tenants.count()).isEqualTo(1);
        assertThat(companies.count()).isEqualTo(4);
        assertThat(contacts.count()).isEqualTo(9);
        assertThat(fieldTypes.count()).isEqualTo(1);
        assertThat(roles.count()).isEqualTo(2);
        assertThat(userRoles.count()).isEqualTo(1);
    }

    @Test
    void seededOwnerCanLogInWithDocumentedCredentials() {
        seeder.run();

        var owner = users.findByEmail(DevDataSeeder.DEMO_EMAIL).orElseThrow();

        assertThat(passwordEncoder.matches(DevDataSeeder.DEMO_PASSWORD, owner.getPasswordHash())).isTrue();
        assertThat(tenants.existsByName(DevDataSeeder.TENANT_NAME)).isTrue();
        assertThat(owner.getTenantId()).isNotNull();
    }
}
