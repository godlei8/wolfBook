package com.wolfbook.backend.support;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.dao.DataAccessException;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import java.time.Clock;
import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * 记下登录玩家哪天打开过小程序（user_active_days 每人每天一行，带当天第一次和最后一次的时间）。
 * 日期和时间都按北京时间写（线上服务器是 UTC，按服务器时间记的话「今天」会在早上 8 点才翻篇）。
 * 每个带用户 token 的 /api 请求都会经过这里；同一个人同一天 10 分钟内只写一次库，写失败只记日志、不影响请求。
 */
@Component
public class UserActivityTracker {

    static final Duration REFRESH = Duration.ofMinutes(10);
    private static final Logger log = LoggerFactory.getLogger(UserActivityTracker.class);

    private final JdbcTemplate jdbcTemplate;
    private final Clock clock;
    private final Map<String, LocalDateTime> lastWritten = new ConcurrentHashMap<>();

    @Autowired
    public UserActivityTracker(@Qualifier("appJdbcTemplate") JdbcTemplate jdbcTemplate) {
        this(jdbcTemplate, Clock.system(ZoneId.of("Asia/Shanghai")));
    }

    UserActivityTracker(JdbcTemplate jdbcTemplate, Clock clock) {
        this.jdbcTemplate = jdbcTemplate;
        this.clock = clock;
    }

    public void touch(String openid) {
        if (openid == null || openid.isBlank()) {
            return;
        }
        LocalDateTime now = LocalDateTime.now(clock).withNano(0);
        LocalDateTime previous = lastWritten.get(openid);
        if (previous != null && previous.toLocalDate().equals(now.toLocalDate())
                && Duration.between(previous, now).compareTo(REFRESH) < 0) {
            return;
        }
        lastWritten.put(openid, now);
        LocalDate today = now.toLocalDate();
        try {
            if (refresh(openid, today, now) == 0) {
                try {
                    jdbcTemplate.update(
                            "INSERT INTO user_active_days (openid, active_date, first_time, last_time) VALUES (?, ?, ?, ?)",
                            openid, today, now, now);
                } catch (DuplicateKeyException race) {
                    refresh(openid, today, now);
                }
            }
        } catch (DataAccessException exception) {
            lastWritten.remove(openid);
            log.warn("Failed to record activity for user: {}", exception.getMessage());
        }
    }

    private int refresh(String openid, LocalDate day, LocalDateTime now) {
        return jdbcTemplate.update(
                "UPDATE user_active_days SET last_time = ? WHERE openid = ? AND active_date = ?",
                now, openid, day);
    }
}
