package com.wolfbook.backend.service.stats;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.TreeSet;
import java.util.function.Predicate;
import java.util.stream.Collectors;

/**
 * 后台「玩家」页的统计，纯函数：数据由 PlayerStatsService 从库里读好传进来。
 * <p>
 * 活跃按两种来源合起来算：打开过小程序（user_active_days，登录那天也算）或者做过事（入座、建房、记笔记、问问、收藏）。
 * 「开了的局」指房间状态是 playing / finished；只建没开的房只算活跃，不算局。
 */
public final class PlayerStats {

    static final String STATUS_PLAYING = "playing";
    static final String STATUS_FINISHED = "finished";
    static final String MODE_OBSERVER = "observer";
    static final String CAMP_GOOD = "好人";
    static final String CAMP_WOLF = "狼人";
    private static final int TIMELINE_LIMIT = 40;
    private static final int TOP_BOARDS = 5;

    private PlayerStats() {
    }

    public record User(String openid, String nickname, String avatar, LocalDateTime createTime) {
    }

    public record ActiveDay(String openid, LocalDate date, LocalDateTime lastTime) {
    }

    public record Room(String roomId, String boardName, int playerCount, String judgeMode, String ownerId,
                       String status, String winnerCamp, LocalDateTime createTime) {
        boolean started() {
            return STATUS_PLAYING.equals(status) || STATUS_FINISHED.equals(status);
        }
    }

    public record Seat(String roomId, String openid, Integer seatNo, boolean judge, String roleName, String faction,
                       LocalDateTime createTime) {
    }

    public record Note(String openid, String boardName, LocalDateTime createTime, LocalDateTime updateTime, int records) {
    }

    public record Ask(String openid, String question, LocalDateTime createTime) {
    }

    public record Favorite(String openid, String boardName, LocalDateTime createTime) {
    }

    public record Data(List<User> users, List<ActiveDay> activeDays, List<Room> rooms, List<Seat> seats,
                       List<Note> notes, List<Ask> asks, List<Favorite> favorites) {
    }

    public record Totals(int players, int newInRange, int newToday, int newYesterday, int newSameDayLastWeek,
                         int active, int acted, int activePrev, int seatedEver,
                         int retentionCohort, int retentionReturned) {
    }

    public record Daily(LocalDate date, int newPlayers, int active, int acted, int games) {
    }

    public record Feature(String key, String label, int users, int count) {
    }

    public record FunnelStep(String key, String label, int users) {
    }

    public record BoardCount(String name, int games) {
    }

    public record Games(int started, int finished, double avgPlayers, int withJudge, int withoutJudge,
                        List<BoardCount> topBoards) {
    }

    /** heat：周一到周日 × 0~23 点，按开局时间数局。 */
    public record Overview(int days, LocalDate today, Totals totals, List<Daily> daily, List<Feature> features,
                           List<FunnelStep> funnel, Games games, List<List<Integer>> heat) {
    }

    public record PlayerRow(String openid, String nickname, String avatar, LocalDateTime createTime,
                            LocalDateTime lastActiveTime, LocalDateTime lastOpenTime,
                            int played, int hosted, int notes, int asks, int favorites, String topBoard) {
    }

    public record RoleCount(String role, int count) {
    }

    public record CampRecord(int wins, int losses) {
    }

    /** kind：seat 入座 / host 当法官 / note / ask / favorite / join；result：win / lose / draw / playing / lobby。 */
    public record TimelineItem(LocalDateTime time, String kind, String title, String detail, String result) {
    }

    public record Detail(PlayerRow player, int activeDays, List<RoleCount> roles, CampRecord good, CampRecord wolf,
                         List<TimelineItem> timeline) {
    }

    // ---------- 总览 ----------

    public static Overview overview(Data data, LocalDate today, int days) {
        int range = Math.max(1, Math.min(days, 365));
        LocalDate from = today.minusDays(range - 1L);
        Index index = new Index(data);

        Set<String> newInRange = usersCreatedBetween(data, from, today);
        Totals totals = new Totals(
                data.users().size(),
                newInRange.size(),
                usersCreatedBetween(data, today, today).size(),
                usersCreatedBetween(data, today.minusDays(1), today.minusDays(1)).size(),
                usersCreatedBetween(data, today.minusDays(7), today.minusDays(7)).size(),
                index.activeBetween(from, today).size(),
                index.actedBetween(from, today).size(),
                index.activeBetween(from.minusDays(range), from.minusDays(1)).size(),
                index.seatedEver().size(),
                retentionCohort(data, today).size(),
                (int) retentionCohort(data, today).stream().filter(index::returnedInSecondWeek).count());

        int chartDays = Math.max(30, range);
        List<Daily> daily = new ArrayList<>();
        for (int offset = chartDays - 1; offset >= 0; offset--) {
            LocalDate date = today.minusDays(offset);
            daily.add(new Daily(date,
                    usersCreatedBetween(data, date, date).size(),
                    index.activeBetween(date, date).size(),
                    index.actedBetween(date, date).size(),
                    (int) data.rooms().stream().filter(Room::started).filter(room -> room.createTime().toLocalDate().equals(date)).count()));
        }

        List<Room> startedInRange = data.rooms().stream()
                .filter(Room::started)
                .filter(room -> within(room.createTime(), from, today))
                .toList();
        return new Overview(range, today, totals, daily,
                features(data, index, startedInRange, from, today),
                funnel(newInRange, index),
                games(startedInRange),
                heat(data, today.minusDays(chartDays - 1L), today));
    }

    private static List<Feature> features(Data data, Index index, List<Room> startedInRange, LocalDate from, LocalDate to) {
        Set<String> roomIds = startedInRange.stream().map(Room::roomId).collect(Collectors.toSet());
        List<Seat> seats = data.seats().stream()
                .filter(seat -> !seat.judge() && roomIds.contains(seat.roomId()) && index.known(seat.openid()))
                .toList();
        List<Room> hosted = startedInRange.stream().filter(room -> index.known(room.ownerId())).toList();
        List<Note> notes = data.notes().stream().filter(note -> index.known(note.openid()) && within(note.createTime(), from, to)).toList();
        List<Ask> asks = data.asks().stream().filter(ask -> index.known(ask.openid()) && within(ask.createTime(), from, to)).toList();
        List<Favorite> favorites = data.favorites().stream().filter(fav -> index.known(fav.openid()) && within(fav.createTime(), from, to)).toList();
        return List.of(
                new Feature("seat", "入座玩局", distinct(seats, Seat::openid), distinct(seats, Seat::roomId)),
                new Feature("host", "建房开局", distinct(hosted, Room::ownerId), hosted.size()),
                new Feature("note", "记笔记", distinct(notes, Note::openid), notes.size()),
                new Feature("ask", "问问", distinct(asks, Ask::openid), asks.size()),
                new Feature("favorite", "收藏板子", distinct(favorites, Favorite::openid), favorites.size()));
    }

    private static List<FunnelStep> funnel(Set<String> cohort, Index index) {
        List<FunnelStep> steps = new ArrayList<>();
        Set<String> remaining = new HashSet<>(cohort);
        steps.add(new FunnelStep("joined", "登录", remaining.size()));
        remaining.removeIf(openid -> !index.seatedEver().contains(openid));
        steps.add(new FunnelStep("seated", "上过桌", remaining.size()));
        remaining.removeIf(openid -> !index.finishedEver().contains(openid));
        steps.add(new FunnelStep("finished", "打完一局", remaining.size()));
        remaining.removeIf(openid -> !index.cameBackAfterFirstDay(openid));
        steps.add(new FunnelStep("returned", "隔天又来", remaining.size()));
        remaining.removeIf(openid -> !index.hostedEver().contains(openid));
        steps.add(new FunnelStep("hosted", "自己开过局", remaining.size()));
        return steps;
    }

    private static Games games(List<Room> started) {
        Map<String, List<Room>> byBoard = started.stream().collect(Collectors.groupingBy(Room::boardName));
        List<BoardCount> top = byBoard.entrySet().stream()
                .sorted(Comparator.<Map.Entry<String, List<Room>>>comparingInt(entry -> -entry.getValue().size())
                        .thenComparing(Map.Entry::getKey))
                .limit(TOP_BOARDS)
                .map(entry -> new BoardCount(entry.getKey(), entry.getValue().size()))
                .toList();
        double avg = started.stream().mapToInt(Room::playerCount).average().orElse(0);
        int withJudge = (int) started.stream().filter(room -> MODE_OBSERVER.equals(room.judgeMode())).count();
        return new Games(started.size(),
                (int) started.stream().filter(room -> STATUS_FINISHED.equals(room.status())).count(),
                Math.round(avg * 10) / 10.0,
                withJudge,
                started.size() - withJudge,
                top);
    }

    private static List<List<Integer>> heat(Data data, LocalDate from, LocalDate to) {
        int[][] cells = new int[7][24];
        data.rooms().stream()
                .filter(Room::started)
                .filter(room -> within(room.createTime(), from, to))
                .forEach(room -> cells[room.createTime().getDayOfWeek().getValue() - DayOfWeek.MONDAY.getValue()][room.createTime().getHour()]++);
        List<List<Integer>> rows = new ArrayList<>();
        for (int[] row : cells) {
            rows.add(java.util.Arrays.stream(row).boxed().toList());
        }
        return rows;
    }

    /** 上上周新来的人：创建于 [今天-20, 今天-14]，已经满两周。 */
    private static Set<String> retentionCohort(Data data, LocalDate today) {
        return usersCreatedBetween(data, today.minusDays(20), today.minusDays(14));
    }

    private static Set<String> usersCreatedBetween(Data data, LocalDate from, LocalDate to) {
        return data.users().stream()
                .filter(user -> within(user.createTime(), from, to))
                .map(User::openid)
                .collect(Collectors.toSet());
    }

    // ---------- 名单 ----------

    public static List<PlayerRow> players(Data data) {
        Index index = new Index(data);
        return data.users().stream()
                .map(user -> row(user, index))
                .sorted(Comparator.comparing(PlayerRow::lastActiveTime, Comparator.nullsLast(Comparator.reverseOrder()))
                        .thenComparing(PlayerRow::openid))
                .toList();
    }

    private static PlayerRow row(User user, Index index) {
        String openid = user.openid();
        List<Room> started = index.startedRoomsOf(openid);
        return new PlayerRow(openid, user.nickname(), user.avatar(), user.createTime(),
                index.lastActive(user), index.lastOpen(openid),
                (int) index.seatsOf(openid).stream().filter(seat -> !seat.judge()).map(Seat::roomId).filter(index::isStarted).distinct().count(),
                (int) started.stream().filter(room -> openid.equals(room.ownerId())).count(),
                index.notesOf(openid).size(),
                index.asksOf(openid).size(),
                index.favoritesOf(openid).size(),
                topBoard(started));
    }

    private static String topBoard(List<Room> rooms) {
        Map<String, List<Room>> byBoard = rooms.stream().collect(Collectors.groupingBy(Room::boardName));
        return byBoard.entrySet().stream()
                .max(Comparator.<Map.Entry<String, List<Room>>>comparingInt(entry -> entry.getValue().size())
                        .thenComparing(entry -> entry.getValue().stream().map(Room::createTime).max(Comparator.naturalOrder()).orElse(LocalDateTime.MIN)))
                .map(Map.Entry::getKey)
                .orElse(null);
    }

    // ---------- 单人 ----------

    public static Optional<Detail> detail(Data data, String openid) {
        Index index = new Index(data);
        Optional<User> found = data.users().stream().filter(user -> user.openid().equals(openid)).findFirst();
        if (found.isEmpty()) {
            return Optional.empty();
        }
        User user = found.get();
        List<Seat> played = index.seatsOf(openid).stream()
                .filter(seat -> !seat.judge() && index.isStarted(seat.roomId()))
                .toList();

        Map<String, Integer> roles = new LinkedHashMap<>();
        played.stream().map(Seat::roleName).filter(Objects::nonNull)
                .forEach(role -> roles.merge(role, 1, Integer::sum));
        List<RoleCount> roleCounts = roles.entrySet().stream()
                .sorted(Map.Entry.<String, Integer>comparingByValue().reversed().thenComparing(Map.Entry::getKey))
                .map(entry -> new RoleCount(entry.getKey(), entry.getValue()))
                .toList();

        int[] good = new int[2];
        int[] wolf = new int[2];
        for (Seat seat : played) {
            Room room = index.room(seat.roomId());
            if (!STATUS_FINISHED.equals(room.status()) || !isCamp(room.winnerCamp()) || !isCamp(seat.faction())) {
                continue;
            }
            int[] record = CAMP_WOLF.equals(seat.faction()) ? wolf : good;
            record[seat.faction().equals(room.winnerCamp()) ? 0 : 1]++;
        }

        return Optional.of(new Detail(row(user, index), index.activeDates(openid).size(), roleCounts,
                new CampRecord(good[0], good[1]), new CampRecord(wolf[0], wolf[1]), timeline(user, index)));
    }

    private static List<TimelineItem> timeline(User user, Index index) {
        String openid = user.openid();
        List<TimelineItem> items = new ArrayList<>();
        for (Seat seat : index.seatsOf(openid)) {
            Room room = index.room(seat.roomId());
            if (room == null) {
                continue;
            }
            String mode = MODE_OBSERVER.equals(room.judgeMode()) ? "有法官" : "无法官";
            String detail = room.playerCount() + " 人 · " + mode;
            if (seat.judge()) {
                items.add(new TimelineItem(seat.createTime(), "host", "当法官 " + room.boardName(), detail, roomResult(room, null)));
                continue;
            }
            StringBuilder title = new StringBuilder("入座 ").append(room.boardName());
            if (seat.seatNo() != null) {
                title.append(" · ").append(seat.seatNo()).append(" 号");
                if (seat.roleName() != null) {
                    title.append(seat.roleName());
                }
            }
            if (openid.equals(room.ownerId())) {
                detail += " · 房主";
            }
            items.add(new TimelineItem(seat.createTime(), "seat", title.toString(), detail, roomResult(room, seat.faction())));
        }
        for (Note note : index.notesOf(openid)) {
            items.add(new TimelineItem(note.createTime(), "note", "记笔记 · " + note.boardName(), "记了 " + note.records() + " 条", null));
        }
        for (Ask ask : index.asksOf(openid)) {
            String question = ask.question() == null ? "" : ask.question();
            if (question.length() > 40) {
                question = question.substring(0, 40) + "…";
            }
            items.add(new TimelineItem(ask.createTime(), "ask", "问问「" + question + "」", null, null));
        }
        for (Favorite favorite : index.favoritesOf(openid)) {
            items.add(new TimelineItem(favorite.createTime(), "favorite", "收藏 " + favorite.boardName(), null, null));
        }
        items.add(new TimelineItem(user.createTime(), "join", "第一次登录", null, null));
        return items.stream()
                .filter(item -> item.time() != null)
                .sorted(Comparator.comparing(TimelineItem::time).reversed())
                .limit(TIMELINE_LIMIT)
                .toList();
    }

    private static String roomResult(Room room, String faction) {
        if (STATUS_PLAYING.equals(room.status())) {
            return "playing";
        }
        if (!STATUS_FINISHED.equals(room.status())) {
            return "lobby";
        }
        if (!isCamp(room.winnerCamp())) {
            return "draw";
        }
        if (faction == null) {
            return CAMP_WOLF.equals(room.winnerCamp()) ? "wolf" : "good";
        }
        return room.winnerCamp().equals(faction) ? "win" : "lose";
    }

    private static boolean isCamp(String camp) {
        return CAMP_GOOD.equals(camp) || CAMP_WOLF.equals(camp);
    }

    // ---------- 工具 ----------

    private static boolean within(LocalDateTime time, LocalDate from, LocalDate to) {
        if (time == null) {
            return false;
        }
        LocalDate date = time.toLocalDate();
        return !date.isBefore(from) && !date.isAfter(to);
    }

    private static <T> int distinct(List<T> items, java.util.function.Function<T, String> key) {
        return (int) items.stream().map(key).distinct().count();
    }

    /** 把几张表按人、按房间索引一次，各处统计共用。 */
    private static final class Index {
        private final Set<String> known = new HashSet<>();
        private final Map<String, Room> rooms = new HashMap<>();
        private final Map<String, List<Seat>> seats = new HashMap<>();
        private final Map<String, List<Note>> notes = new HashMap<>();
        private final Map<String, List<Ask>> asks = new HashMap<>();
        private final Map<String, List<Favorite>> favorites = new HashMap<>();
        private final Map<String, List<Room>> owned = new HashMap<>();
        private final Map<String, LocalDate> created = new HashMap<>();
        private final Map<String, TreeSet<LocalDate>> opened = new HashMap<>();
        private final Map<String, TreeSet<LocalDate>> acted = new HashMap<>();
        private final Map<String, LocalDateTime> lastOpen = new HashMap<>();
        private final Map<String, LocalDateTime> lastAction = new HashMap<>();

        Index(Data data) {
            for (User user : data.users()) {
                known.add(user.openid());
                if (user.createTime() != null) {
                    created.put(user.openid(), user.createTime().toLocalDate());
                    opened.computeIfAbsent(user.openid(), key -> new TreeSet<>()).add(user.createTime().toLocalDate());
                }
            }
            for (ActiveDay day : data.activeDays()) {
                opened.computeIfAbsent(day.openid(), key -> new TreeSet<>()).add(day.date());
                if (day.lastTime() != null) {
                    lastOpen.merge(day.openid(), day.lastTime(), PlayerStats::later);
                }
            }
            for (Room room : data.rooms()) {
                rooms.put(room.roomId(), room);
                owned.computeIfAbsent(room.ownerId(), key -> new ArrayList<>()).add(room);
                act(room.ownerId(), room.createTime());
            }
            for (Seat seat : data.seats()) {
                seats.computeIfAbsent(seat.openid(), key -> new ArrayList<>()).add(seat);
                act(seat.openid(), seat.createTime());
            }
            for (Note note : data.notes()) {
                notes.computeIfAbsent(note.openid(), key -> new ArrayList<>()).add(note);
                act(note.openid(), note.createTime());
                act(note.openid(), note.updateTime());
            }
            for (Ask ask : data.asks()) {
                asks.computeIfAbsent(ask.openid(), key -> new ArrayList<>()).add(ask);
                act(ask.openid(), ask.createTime());
            }
            for (Favorite favorite : data.favorites()) {
                favorites.computeIfAbsent(favorite.openid(), key -> new ArrayList<>()).add(favorite);
                act(favorite.openid(), favorite.createTime());
            }
        }

        private void act(String openid, LocalDateTime time) {
            if (openid == null || time == null) {
                return;
            }
            acted.computeIfAbsent(openid, key -> new TreeSet<>()).add(time.toLocalDate());
            lastAction.merge(openid, time, PlayerStats::later);
        }

        boolean known(String openid) {
            return known.contains(openid);
        }

        Room room(String roomId) {
            return rooms.get(roomId);
        }

        boolean isStarted(String roomId) {
            Room room = rooms.get(roomId);
            return room != null && room.started();
        }

        List<Seat> seatsOf(String openid) {
            return seats.getOrDefault(openid, List.of());
        }

        List<Note> notesOf(String openid) {
            return notes.getOrDefault(openid, List.of());
        }

        List<Ask> asksOf(String openid) {
            return asks.getOrDefault(openid, List.of());
        }

        List<Favorite> favoritesOf(String openid) {
            return favorites.getOrDefault(openid, List.of());
        }

        /** 入座（不算当法官）或当房主的、开了的局。 */
        List<Room> startedRoomsOf(String openid) {
            Map<String, Room> result = new LinkedHashMap<>();
            for (Seat seat : seatsOf(openid)) {
                Room room = rooms.get(seat.roomId());
                if (room != null && room.started() && !seat.judge()) {
                    result.put(room.roomId(), room);
                }
            }
            for (Room room : owned.getOrDefault(openid, List.of())) {
                if (room.started()) {
                    result.put(room.roomId(), room);
                }
            }
            return new ArrayList<>(result.values());
        }

        Set<String> seatedEver() {
            return known.stream().filter(openid -> !startedRoomsOf(openid).isEmpty()).collect(Collectors.toSet());
        }

        Set<String> finishedEver() {
            return known.stream()
                    .filter(openid -> startedRoomsOf(openid).stream().anyMatch(room -> STATUS_FINISHED.equals(room.status())))
                    .collect(Collectors.toSet());
        }

        Set<String> hostedEver() {
            return known.stream()
                    .filter(openid -> owned.getOrDefault(openid, List.of()).stream().anyMatch(Room::started))
                    .collect(Collectors.toSet());
        }

        Set<LocalDate> activeDates(String openid) {
            Set<LocalDate> dates = new TreeSet<>(opened.getOrDefault(openid, new TreeSet<>()));
            dates.addAll(acted.getOrDefault(openid, new TreeSet<>()));
            return dates;
        }

        Set<String> activeBetween(LocalDate from, LocalDate to) {
            return whoBetween(from, to, openid -> {
                TreeSet<LocalDate> o = opened.get(openid);
                TreeSet<LocalDate> a = acted.get(openid);
                return hasBetween(o, from, to) || hasBetween(a, from, to);
            });
        }

        Set<String> actedBetween(LocalDate from, LocalDate to) {
            return whoBetween(from, to, openid -> hasBetween(acted.get(openid), from, to));
        }

        private Set<String> whoBetween(LocalDate from, LocalDate to, Predicate<String> test) {
            return known.stream().filter(test).collect(Collectors.toSet());
        }

        private static boolean hasBetween(TreeSet<LocalDate> dates, LocalDate from, LocalDate to) {
            if (dates == null) {
                return false;
            }
            LocalDate first = dates.ceiling(from);
            return first != null && !first.isAfter(to);
        }

        boolean returnedInSecondWeek(String openid) {
            LocalDate day = created.get(openid);
            if (day == null) {
                return false;
            }
            return activeDates(openid).stream().anyMatch(date -> !date.isBefore(day.plusDays(7)) && !date.isAfter(day.plusDays(13)));
        }

        boolean cameBackAfterFirstDay(String openid) {
            LocalDate day = created.get(openid);
            return day != null && activeDates(openid).stream().anyMatch(date -> date.isAfter(day));
        }

        LocalDateTime lastOpen(String openid) {
            return lastOpen.get(openid);
        }

        LocalDateTime lastActive(User user) {
            LocalDateTime result = user.createTime();
            result = later(result, lastOpen.get(user.openid()));
            return later(result, lastAction.get(user.openid()));
        }
    }

    private static LocalDateTime later(LocalDateTime a, LocalDateTime b) {
        if (a == null) {
            return b;
        }
        if (b == null) {
            return a;
        }
        return a.isAfter(b) ? a : b;
    }
}
