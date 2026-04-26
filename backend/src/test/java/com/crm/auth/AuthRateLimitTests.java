package com.crm.auth;

import com.crm.IntegrationTestBase;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.context.TestPropertySource;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@TestPropertySource(properties = {
    "crm.rate-limit.auth.capacity=2",
    "crm.rate-limit.auth.refill-seconds=60"
})
class AuthRateLimitTests extends IntegrationTestBase {

    private static final String INVALID_BODY = "{}";

    @Test
    void blocksAfterCapacityExceeded() throws Exception {
        for (int i = 0; i < 2; i++) {
            mvc.perform(post("/api/v1/auth/login")
                    .header("X-Forwarded-For", "1.2.3.4")
                    .contentType(MediaType.APPLICATION_JSON).content(INVALID_BODY))
                .andExpect(status().isBadRequest());
        }
        mvc.perform(post("/api/v1/auth/login")
                .header("X-Forwarded-For", "1.2.3.4")
                .contentType(MediaType.APPLICATION_JSON).content(INVALID_BODY))
            .andExpect(status().isTooManyRequests())
            .andExpect(jsonPath("$.title").value("Too Many Requests"))
            .andExpect(jsonPath("$.status").value(429))
            .andExpect(jsonPath("$.detail").value("Rate limit exceeded; try again later"));
    }

    @Test
    void differentIpsHaveSeparateBuckets() throws Exception {
        for (int i = 0; i < 2; i++) {
            mvc.perform(post("/api/v1/auth/signup")
                    .header("X-Forwarded-For", "5.6.7.8")
                    .contentType(MediaType.APPLICATION_JSON).content(INVALID_BODY))
                .andExpect(status().isBadRequest());
        }
        mvc.perform(post("/api/v1/auth/signup")
                .header("X-Forwarded-For", "5.6.7.8, 9.9.9.9")
                .contentType(MediaType.APPLICATION_JSON).content(INVALID_BODY))
            .andExpect(status().isTooManyRequests());
        mvc.perform(post("/api/v1/auth/signup")
                .header("X-Forwarded-For", "9.9.9.9")
                .contentType(MediaType.APPLICATION_JSON).content(INVALID_BODY))
            .andExpect(status().isBadRequest());
    }

    @Test
    void blankXForwardedForFallsBackToRemoteAddr() throws Exception {
        mvc.perform(post("/api/v1/auth/login")
                .header("X-Forwarded-For", "   ")
                .contentType(MediaType.APPLICATION_JSON).content(INVALID_BODY))
            .andExpect(status().isBadRequest());
        mvc.perform(post("/api/v1/auth/login")
                .contentType(MediaType.APPLICATION_JSON).content(INVALID_BODY))
            .andExpect(status().isBadRequest());
    }
}
