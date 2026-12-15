package com.wolfbook.backend.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.wolfbook.backend.entity.JudgeActionEventEntity;
import com.wolfbook.backend.entity.JudgeRoomEntity;
import com.wolfbook.backend.entity.JudgeRoomPlayerEntity;
import com.wolfbook.backend.mapper.JudgeActionEventMapper;
import com.wolfbook.backend.mapper.JudgeRoomMapper;
import com.wolfbook.backend.mapper.JudgeRoomPlayerMapper;
import com.wolfbook.backend.service.judge.StaleRoomPolicy;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Objects;

import static com.wolfbook.backend.service.JudgeRoomSupport.*;

/**
 * 过期房间自动清理（规则见 {@link StaleRoomPolicy}）：大厅里很久没动静的删掉，对局中很久没动静的记流局。
 * 由 {@code config/JudgeRoomCleanupScheduler} 每小时调一次；每间房单独一个事务，锁房后再核对一遍，
 * 免得和正在进行的操作撞上。
 */
@Service
public class JudgeRoomCleanupService {

    private static final Logger log = LoggerFactory.getLogger(JudgeRoomCleanupService.class);
    static final String ABANDONED_ANNOUNCEMENT = "长时间没人操作，对局已自动结束";

    private final JudgeRoomSupport support;
    private final JudgeRoomMapper judgeRoomMapper;
    private final JudgeRoomPlayerMapper judgeRoomPlayerMapper;
    private final JudgeActionEventMapper judgeActionEventMapper;
    private final TransactionTemplate transactionTemplate;

    public JudgeRoomCleanupService(
            JudgeRoomSupport support,
            JudgeRoomMapper judgeRoomMapper,
            JudgeRoomPlayerMapper judgeRoomPlayerMapper,
            JudgeActionEventMapper judgeActionEventMapper,
            PlatformTransactionManager transactionManager
    ) {
        this.support = support;
        this.judgeRoomMapper = judgeRoomMapper;
        this.judgeRoomPlayerMapper = judgeRoomPlayerMapper;
        this.judgeActionEventMapper = judgeActionEventMapper;
        this.transactionTemplate = new TransactionTemplate(transactionManager);
    }

    public record Result(int deleted, int abandoned) {
    }

    public Result cleanUp(LocalDateTime now) {
        List<String> roomIds = judgeRoomMapper.selectList(new LambdaQueryWrapper<JudgeRoomEntity>()
                        .select(JudgeRoomEntity::getRoomId)
                        .ne(JudgeRoomEntity::getRoomStatus, ROOM_STATUS_FINISHED))
                .stream().map(JudgeRoomEntity::getRoomId).toList();
        int deleted = 0;
        int abandoned = 0;
        for (String roomId : roomIds) {
            try {
                StaleRoomPolicy.Verdict verdict = transactionTemplate.execute(status -> cleanUpRoom(roomId, now));
                if (verdict == StaleRoomPolicy.Verdict.DELETE) {
                    deleted++;
                } else if (verdict == StaleRoomPolicy.Verdict.ABANDON) {
                    abandoned++;
                }
            } catch (RuntimeException exception) {
                log.warn("Judge room cleanup failed for {}: {}", roomId, exception.toString());
            }
        }
        if (deleted > 0 || abandoned > 0) {
            log.info("Judge room cleanup: deleted {} idle lobby rooms, ended {} abandoned games", deleted, abandoned);
        }
        return new Result(deleted, abandoned);
    }

    private StaleRoomPolicy.Verdict cleanUpRoom(String roomId, LocalDateTime now) {
        JudgeRoomEntity room = support.lockRoom(roomId);
        if (room == null) {
            return StaleRoomPolicy.Verdict.KEEP;
        }
        StaleRoomPolicy.Verdict verdict = StaleRoomPolicy.decide(room.getRoomStatus(), lastActivity(room), now);
        switch (verdict) {
            case DELETE -> support.deleteRoom(roomId);
            case ABANDON -> endAsDraw(room, now);
            default -> {
            }
        }
        return verdict;
    }

    private LocalDateTime lastActivity(JudgeRoomEntity room) {
        JudgeActionEventEntity lastEvent = judgeActionEventMapper.selectOne(new LambdaQueryWrapper<JudgeActionEventEntity>()
                .select(JudgeActionEventEntity::getCreateTime)
                .eq(JudgeActionEventEntity::getRoomId, room.getRoomId())
                .orderByDesc(JudgeActionEventEntity::getCreateTime)
                .last("limit 1"));
        LocalDateTime lastSeat = judgeRoomPlayerMapper.selectList(new LambdaQueryWrapper<JudgeRoomPlayerEntity>()
                        .eq(JudgeRoomPlayerEntity::getRoomId, room.getRoomId()))
                .stream()
                .map(player -> StaleRoomPolicy.lastActivity(player.getCreateTime(), player.getUpdateTime()))
                .filter(Objects::nonNull)
                .max(LocalDateTime::compareTo)
                .orElse(null);
        return StaleRoomPolicy.lastActivity(
                room.getCreateTime(),
                room.getUpdateTime(),
                lastEvent == null ? null : lastEvent.getCreateTime(),
                lastSeat
        );
    }

    /** 和房主「提前结束」一样记流局，只是公告和原因写成系统结束的。 */
    private void endAsDraw(JudgeRoomEntity room, LocalDateTime now) {
        room.setWinnerCamp(DRAW);
        room.setLatestAnnouncement(ABANDONED_ANNOUNCEMENT);
        room.setRoomStatus(ROOM_STATUS_FINISHED);
        room.setCurrentPhase(PHASE_RESULT);
        room.setNightStep(null);
        room.setStepDeadline(null);
        room.setPhaseData(support.writeJson(support.mapOf("verdictReason", "长时间没人操作，系统结束了对局（流局）")));
        room.setUpdateTime(now);
        support.updateRoomGuarded(room, ROOM_STATUS_PLAYING, null);
        support.addEvent(
                room.getRoomId(),
                room.getCurrentDay(),
                PHASE_RESULT,
                null,
                List.of(),
                EVENT_GAME_FINISHED,
                support.mapOf("winnerCamp", DRAW, "reason", "abandoned"),
                support.mapOf("announcement", ABANDONED_ANNOUNCEMENT),
                VISIBILITY_SYSTEM,
                now
        );
    }
}
