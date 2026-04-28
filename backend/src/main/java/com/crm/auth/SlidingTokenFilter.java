package com.crm.auth;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;

public class SlidingTokenFilter extends OncePerRequestFilter {

    static final String TOKEN_HEADER = "X-Refreshed-Token";
    static final String EXPIRES_HEADER = "X-Refreshed-Expires-At";

    private final JwtService jwt;

    public SlidingTokenFilter(JwtService jwt) {
        this.jwt = jwt;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth != null && auth.getPrincipal() instanceof Jwt source && jwt.shouldRefresh(source)) {
            JwtService.IssuedToken refreshed = jwt.reissue(source);
            response.setHeader(TOKEN_HEADER, refreshed.token());
            response.setHeader(EXPIRES_HEADER, refreshed.expiresAt().toString());
        }
        chain.doFilter(request, response);
    }
}
