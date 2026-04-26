package com.crm.auth;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class AuthServiceUnitTests {

    @Test
    void slugifyLowercasesAndDashesNonAlphanumerics() {
        assertThat(AuthService.slugify("Acme Co")).isEqualTo("acme-co");
        assertThat(AuthService.slugify("Acme, Inc.")).isEqualTo("acme-inc");
    }

    @Test
    void slugifyStripsLeadingAndTrailingDashes() {
        assertThat(AuthService.slugify("  Acme!! ")).isEqualTo("acme");
    }

    @Test
    void slugifyStripsCombiningMarks() {
        assertThat(AuthService.slugify("Café Münster")).isEqualTo("cafe-munster");
    }

    @Test
    void slugifyFallsBackToTenantWhenInputProducesEmptySlug() {
        assertThat(AuthService.slugify("!!!")).isEqualTo("tenant");
        assertThat(AuthService.slugify("---")).isEqualTo("tenant");
        assertThat(AuthService.slugify("")).isEqualTo("tenant");
    }
}
