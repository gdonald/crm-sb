package com.crm.config;

import io.github.bucket4j.Bandwidth;
import io.github.bucket4j.Bucket;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ProblemDetail;
import org.springframework.stereotype.Component;
import org.springframework.web.servlet.HandlerInterceptor;
import tools.jackson.databind.ObjectMapper;

import java.time.Duration;
import java.util.concurrent.ConcurrentHashMap;

@Component
class AuthRateLimitInterceptor implements HandlerInterceptor {

    private final int capacity;
    private final Duration refill;
    private final ConcurrentHashMap<String, Bucket> buckets = new ConcurrentHashMap<>();
    private final ObjectMapper json;

    AuthRateLimitInterceptor(
            ObjectMapper json,
            @Value("${crm.rate-limit.auth.capacity:10}") int capacity,
            @Value("${crm.rate-limit.auth.refill-seconds:60}") long refillSeconds) {
        this.json = json;
        this.capacity = capacity;
        this.refill = Duration.ofSeconds(refillSeconds);
    }

    @Override
    public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) throws Exception {
        Bucket bucket = buckets.computeIfAbsent(clientIp(request), ip ->
            Bucket.builder()
                .addLimit(Bandwidth.builder().capacity(capacity).refillIntervally(capacity, refill).build())
                .build());
        if (bucket.tryConsume(1)) {
            return true;
        }
        ProblemDetail problem = ProblemDetail.forStatusAndDetail(
            HttpStatus.TOO_MANY_REQUESTS,
            "Rate limit exceeded; try again later");
        response.setStatus(HttpStatus.TOO_MANY_REQUESTS.value());
        response.setContentType(MediaType.APPLICATION_PROBLEM_JSON_VALUE);
        response.getWriter().write(json.writeValueAsString(problem));
        return false;
    }

    private static String clientIp(HttpServletRequest req) {
        String xff = req.getHeader("X-Forwarded-For");
        if (xff != null && !xff.isBlank()) {
            return xff.split(",", 2)[0].trim();
        }
        return req.getRemoteAddr();
    }
}
