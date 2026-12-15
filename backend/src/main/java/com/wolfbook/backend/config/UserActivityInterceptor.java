package com.wolfbook.backend.config;

import com.wolfbook.backend.support.TokenService;
import com.wolfbook.backend.support.UserActivityTracker;
import jakarta.servlet.DispatcherType;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.stereotype.Component;
import org.springframework.web.servlet.HandlerInterceptor;

/** 小程序接口（/api/**）带着有效的用户 token 进来，就记一次「打开过」。没登录、token 无效都不管。 */
@Component
public class UserActivityInterceptor implements HandlerInterceptor {

    private final TokenService tokenService;
    private final UserActivityTracker tracker;

    public UserActivityInterceptor(TokenService tokenService, UserActivityTracker tracker) {
        this.tokenService = tokenService;
        this.tracker = tracker;
    }

    @Override
    public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) {
        if (request.getDispatcherType() == DispatcherType.REQUEST) {
            String authorization = request.getHeader("Authorization");
            if (authorization != null && !authorization.isBlank()) {
                tracker.touch(tokenService.resolveUser(authorization));
            }
        }
        return true;
    }
}
