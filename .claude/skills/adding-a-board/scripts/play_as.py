"""本地测试用：开局后把某个座位换成指定角色，好在浏览器里看这个角色的面板。只改本地库。

用法（在仓库根目录，房间已经开局）：
  python .claude/skills/adding-a-board/scripts/play_as.py <房号> <角色名> [座位号，默认 1]

身份是开局时随机发的，想看的角色多半不在你坐的座位上。这个脚本把你那个座位和拿到该角色的座位对调
（角色、阵营、机制、座位状态一起换），然后列出全场身份。角色名用库里的名字；同名角色有几个时换座位号最小的那个。
开局后马上跑（第一夜第一步结束前），晚了夜里已经交过的行动会对不上。线上库不能用。

查房间用 SELECT ... INTO，不要写成 SET @x := (SELECT ...)：后一种在 MySQL 里会给扫到的每个进行中的房间加共享锁，
和别的房间正在提交的更新撞成死锁（那边的玩家会收到一次 5000）。
"""
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from db import run_local  # noqa: E402

TEMPLATE = """
SET @room := NULL, @theirs := NULL, @mine := {seat};
SELECT room_id INTO @room FROM judge_rooms WHERE (room_code = '{room}' OR room_id = '{room}') AND room_status = 'playing' ORDER BY create_time DESC LIMIT 1;
SELECT MIN(seat_no) INTO @theirs FROM judge_room_players WHERE room_id = @room AND is_playing = 1 AND role_name = '{role}';
SELECT IF(@room IS NULL, '没找到在打的房间', IF(@theirs IS NULL, '这一局里没有这个角色', IF(@theirs = @mine, '已经是这个角色了', CONCAT(@mine, ' 号和 ', @theirs, ' 号对调')))) AS 结果;
SELECT role_id, role_name, faction, mechanic, CAST(status_json AS CHAR) INTO @ar, @an, @af, @am, @as FROM judge_room_players WHERE room_id = @room AND seat_no = @mine;
SELECT role_id, role_name, faction, mechanic, CAST(status_json AS CHAR) INTO @br, @bn, @bf, @bm, @bs FROM judge_room_players WHERE room_id = @room AND seat_no = @theirs;
UPDATE judge_room_players SET role_id = @br, role_name = @bn, faction = @bf, mechanic = @bm, status_json = @bs
 WHERE room_id = @room AND seat_no = @mine AND @theirs IS NOT NULL AND @theirs <> @mine;
UPDATE judge_room_players SET role_id = @ar, role_name = @an, faction = @af, mechanic = @am, status_json = @as
 WHERE room_id = @room AND seat_no = @theirs AND @theirs <> @mine;
SELECT seat_no, role_name, faction, mechanic FROM judge_room_players WHERE room_id = @room AND is_playing = 1 ORDER BY seat_no;
"""


def main() -> None:
    if len(sys.argv) not in (3, 4):
        sys.exit(__doc__)
    room, role = sys.argv[1], sys.argv[2]
    seat = sys.argv[3] if len(sys.argv) == 4 else "1"
    if not re.fullmatch(r"[A-Za-z0-9_]+", room) or not seat.isdigit() or re.search(r"['\\\\;]", role):
        sys.exit("房号只能是字母数字，座位号是数字，角色名里不能有引号、反斜杠和分号")
    sys.exit(run_local(TEMPLATE.format(room=room, role=role, seat=seat).encode("utf-8")))


if __name__ == "__main__":
    main()
