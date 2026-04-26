package com.crm;

import org.junit.jupiter.api.Test;
import org.mockito.MockedStatic;
import org.springframework.boot.SpringApplication;

import static org.mockito.Mockito.mockStatic;
import static org.mockito.Mockito.times;

class CrmApplicationMainTests {

    @Test
    void mainDelegatesToSpringApplicationRun() {
        try (MockedStatic<SpringApplication> mocked = mockStatic(SpringApplication.class)) {
            String[] args = { "--server.port=0" };
            CrmApplication.main(args);
            mocked.verify(() -> SpringApplication.run(CrmApplication.class, args), times(1));
        }
    }
}
