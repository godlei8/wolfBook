package com.wolfbook.backend.service.stats;

import com.wolfbook.backend.common.ApiException;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.List;

/**
 * 从库里读后台「玩家」页要用的几张表（只取需要的列），交给纯函数 PlayerStats 去算。
 * 玩家量级是几百到几千人，一次全读进来在内存里算，MySQL 和 H2 用同一套 SQL。
 * <p>
 * 时间一律换成北京时间再算：线上容器和 MySQL 都是 UTC，各表的时间是按服务器时区存的；
 * 只有 user_active_days 是 UserActivityTracker 直接按北京时间写的，不用换。
 */
@Service
public class PlayerStatsService {

    static final ZoneId BEIJING = ZoneId.of("Asia/Shanghai");

    private final JdbcTemplate jdbcTemplate;
    private final ZoneId storageZone = ZoneId.systemDefault();

    public PlayerStatsService(@Qualifier("appJdbcTemplate") JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    public PlayerStats.Overview overview(int days) {
        return PlayerStats.overview(load(null), LocalDate.now(BEIJING), days);
    }

    public PlayersView players() {
        return new PlayersView(LocalDate.now(BEIJING), PlayerStats.players(load(null)));
    }

    public PlayerStats.Detail detail(String openid) {
        if (openid == null || openid.isBlank()) {
            throw new ApiException(4000, "缺少玩家");
        }
        return PlayerStats.detail(load(openid), openid)
                .orElseThrow(() -> new ApiException(4004, "玩家不存在"));
    }

    public record PlayersView(LocalDate today, List<PlayerStats.PlayerRow> players) {
    }

    /** only 不为空时只读这个人的笔记、提问和收藏（提问带原文）；房间和座位照样全读，单人页要知道每局的结果。 */
    private PlayerStats.Data load(String only) {
        String byUser = only == null ? "" : " WHERE openid = ?";
        Object[] args = only == null ? new Object[0] : new Object[]{only};
        List<PlayerStats.User> users = jdbcTemplate.query(
                "SELECT openid, nickname, avatar, create_time FROM users",
                (rs, i) -> new PlayerStats.User(rs.getString("openid"), rs.getString("nickname"), rs.getString("avatar"), time(rs, "create_time")));
        List<PlayerStats.ActiveDay> activeDays = jdbcTemplate.query(
                "SELECT openid, active_date, last_time FROM user_active_days" + byUser,
                (rs, i) -> new PlayerStats.ActiveDay(rs.getString("openid"), rs.getObject("active_date", LocalDate.class), rs.getObject("last_time", LocalDateTime.class)),
                args);
        List<PlayerStats.Room> rooms = jdbcTemplate.query(
                "SELECT room_id, board_name, player_count, judge_mode, owner_user_id, room_status, winner_camp, create_time FROM judge_rooms",
                (rs, i) -> new PlayerStats.Room(rs.getString("room_id"), rs.getString("board_name"), rs.getInt("player_count"),
                        rs.getString("judge_mode"), rs.getString("owner_user_id"), rs.getString("room_status"),
                        rs.getString("winner_camp"), time(rs, "create_time")));
        List<PlayerStats.Seat> seats = jdbcTemplate.query(
                "SELECT room_id, user_id, seat_no, is_judge_observer, role_name, faction, create_time FROM judge_room_players",
                (rs, i) -> new PlayerStats.Seat(rs.getString("room_id"), rs.getString("user_id"),
                        (Integer) rs.getObject("seat_no", Integer.class), rs.getInt("is_judge_observer") == 1,
                        rs.getString("role_name"), rs.getString("faction"), time(rs, "create_time")));
        List<PlayerStats.Note> notes = jdbcTemplate.query(
                "SELECT s.openid, s.board_name, s.create_time, s.update_time, "
                        + "(SELECT COUNT(1) FROM user_note_records r WHERE r.session_id = s.session_id) AS records "
                        + "FROM user_note_sessions s" + (only == null ? "" : " WHERE s.openid = ?"),
                (rs, i) -> new PlayerStats.Note(rs.getString("openid"), rs.getString("board_name"),
                        time(rs, "create_time"), time(rs, "update_time"), rs.getInt("records")),
                args);
        List<PlayerStats.Ask> asks = jdbcTemplate.query(
                "SELECT openid, " + (only == null ? "NULL AS user_message" : "user_message") + ", create_time FROM assistant_query_logs"
                        + (only == null ? " WHERE openid IS NOT NULL" : " WHERE openid = ?"),
                (rs, i) -> new PlayerStats.Ask(rs.getString("openid"), rs.getString("user_message"), time(rs, "create_time")),
                args);
        List<PlayerStats.Favorite> favorites = jdbcTemplate.query(
                "SELECT f.openid, b.name, f.create_time FROM user_favorite_boards f LEFT JOIN boards b ON b.id = f.board_id"
                        + (only == null ? "" : " WHERE f.openid = ?"),
                (rs, i) -> new PlayerStats.Favorite(rs.getString("openid"), rs.getString("name") == null ? "已删除的板子" : rs.getString("name"), time(rs, "create_time")),
                args);
        return new PlayerStats.Data(users, activeDays, rooms, seats, notes, asks, favorites);
    }

    private LocalDateTime time(ResultSet rs, String column) throws SQLException {
        return toBeijing(rs.getObject(column, LocalDateTime.class), storageZone);
    }

    static LocalDateTime toBeijing(LocalDateTime stored, ZoneId storedIn) {
        return stored == null ? null : stored.atZone(storedIn).withZoneSameInstant(BEIJING).toLocalDateTime();
    }

}
