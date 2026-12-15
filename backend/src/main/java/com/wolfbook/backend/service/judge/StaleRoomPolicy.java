package com.wolfbook.backend.service.judge;

import java.time.Duration;
import java.time.LocalDateTime;

/**
 * 过期房间怎么处理（自动清理，用户给定）：大厅里 24 小时没动静的房间删掉（和解散一样，短房号空出来）；
 * 对局中 6 小时没动静的记流局；打完的房间留着（结果页和对局记录要用）。
 * 「动静」取房间、座位、事件里最晚的时间。
 */
public final class StaleRoomPolicy {

    public static final Duration LOBBY_IDLE = Duration.ofHours(24);
    public static final Duration PLAYING_IDLE = Duration.ofHours(6);

    public enum Verdict { KEEP, DELETE, ABANDON }

    private StaleRoomPolicy() {
    }

    public static Verdict decide(String roomStatus, LocalDateTime lastActivity, LocalDateTime now) {
        if (lastActivity == null || roomStatus == null) {
            return Verdict.KEEP;
        }
        return switch (roomStatus) {
            case "lobby" -> lastActivity.plus(LOBBY_IDLE).isBefore(now) ? Verdict.DELETE : Verdict.KEEP;
            case "playing" -> lastActivity.plus(PLAYING_IDLE).isBefore(now) ? Verdict.ABANDON : Verdict.KEEP;
            default -> Verdict.KEEP;
        };
    }

    /** 几个时间里最晚的那个；全是空返回 null。 */
    public static LocalDateTime lastActivity(LocalDateTime... times) {
        LocalDateTime latest = null;
        for (LocalDateTime time : times) {
            if (time != null && (latest == null || time.isAfter(latest))) {
                latest = time;
            }
        }
        return latest;
    }
}
