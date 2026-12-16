"""在本地库或线上库跑一份 SQL 文件，或备份线上库。密码不打印、不落盘。

用法（在仓库根目录）：
  python .claude/skills/adding-a-board/scripts/db.py local  <文件.sql> [板子名]   本地库（密码读 application-local.yml）
  python .claude/skills/adding-a-board/scripts/db.py prod   <文件.sql> [板子名]   线上库（经 ssh，密码用容器里的环境变量）
  python .claude/skills/adding-a-board/scripts/db.py backup <说明>       备份线上库到 /opt/wolfbook/.deploy-backups/<说明>-<时间>/

带了板子名时，SQL 里的 __BOARD__ 换成它（check.sql 用）。
查询和迁移都写成 .sql 文件再跑：命令行里带中文和多层引号会坏。一律 utf8mb4。
改线上库（prod 跑写操作）之前先 backup，并且先得到用户同意。
"""
import os
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[4]
HOST = "root@124.222.9.209"
SSH = ["ssh", "-o", "BatchMode=yes", "-o", "ConnectTimeout=15", HOST]
REMOTE_MYSQL = (
    'docker exec -i wolfbook-mysql sh -c '
    '"mysql --default-character-set=utf8mb4 --table -uroot -p\\"\\$MYSQL_ROOT_PASSWORD\\" wolfbook"'
)


def local_password() -> str:
    text = (ROOT / "backend/src/main/resources/application-local.yml").read_text(encoding="utf-8")
    match = re.search(r"password:\s*(\S+)", text[text.index("datasource:"):])
    if not match:
        sys.exit("application-local.yml 里没找到 spring.datasource.password")
    return match.group(1).strip("'\"")


def mysql_bin() -> str:
    for candidate in (os.environ.get("MYSQL_BIN"), r"D:\Kf\mysql\bin\mysql.exe", "mysql"):
        if candidate and (candidate == "mysql" or Path(candidate).exists()):
            return candidate
    return "mysql"


def run_local(sql: bytes) -> int:
    env = dict(os.environ, MYSQL_PWD=local_password())
    cmd = [mysql_bin(), "-h127.0.0.1", "-uroot", "--default-character-set=utf8mb4", "--table", "wolfbook"]
    return subprocess.run(cmd, input=sql, env=env).returncode


def run_prod(sql: bytes) -> int:
    done = subprocess.run(SSH + [REMOTE_MYSQL], input=sql, stderr=subprocess.PIPE)
    noise = (b"Using a password", b"post-quantum", b"store now, decrypt later", b"openssh.com/pq")
    for line in done.stderr.splitlines():
        if line.strip() and not any(mark in line for mark in noise):
            sys.stderr.buffer.write(line + b"\n")
    return done.returncode


def backup(label: str) -> int:
    if not re.fullmatch(r"[A-Za-z0-9-]+", label):
        sys.exit("说明只能用字母、数字和连字符")
    script = (
        "set -e; D=/opt/wolfbook/.deploy-backups/%s-$(date +%%Y%%m%%d-%%H%%M%%S); mkdir -p $D; "
        'docker exec wolfbook-mysql sh -c "mysqldump --default-character-set=utf8mb4 --single-transaction '
        '-uroot -p\\"\\$MYSQL_ROOT_PASSWORD\\" wolfbook 2>/dev/null" | gzip > $D/wolfbook.sql.gz; '
        "test $(zcat $D/wolfbook.sql.gz | grep -c 'CREATE TABLE') -gt 10; ls -la $D; echo 备份在 $D"
    ) % label
    return subprocess.run(SSH + [script]).returncode


def main() -> None:
    if len(sys.argv) not in (3, 4) or sys.argv[1] not in ("local", "prod", "backup"):
        sys.exit(__doc__)
    mode, arg = sys.argv[1], sys.argv[2]
    if mode == "backup":
        sys.exit(backup(arg))
    sql = Path(arg).read_bytes()
    if len(sys.argv) == 4:
        board = sys.argv[3]
        if "'" in board or "\\" in board:
            sys.exit("板子名里不能有引号和反斜杠")
        sql = sql.replace(b"__BOARD__", board.encode("utf-8"))
    sys.exit(run_local(sql) if mode == "local" else run_prod(sql))


if __name__ == "__main__":
    main()
