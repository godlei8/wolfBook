"""核对一个板子在接口里下发的图是不是都真的打得开：板子背景图、阵容里每个角色的头像和立绘。只读。

用法：
  python .claude/skills/adding-a-board/scripts/check_images.py <板子名> [接口地址，默认线上 https://wolfbook.godlei8.top]
  python .claude/skills/adding-a-board/scripts/check_images.py <板子名> http://127.0.0.1:8088

板子要是上架的（下架的板子接口不给）。每张图要求：HTTP 200、是图片、大于 5KB、不是 picsum 占位图。
最后一行是「N 张图都正常」才算过；有问题的逐条列出来，退出码 1。
"""
import json
import sys
import urllib.parse
import urllib.request

sys.stdout.reconfigure(encoding="utf-8")


def get(url: str):
    request = urllib.request.Request(url, headers={"User-Agent": "wolfbook-check"})
    return urllib.request.urlopen(request, timeout=20)


def main() -> None:
    if len(sys.argv) not in (2, 3):
        sys.exit(__doc__)
    name = sys.argv[1]
    base = (sys.argv[2] if len(sys.argv) == 3 else "https://wolfbook.godlei8.top").rstrip("/")
    listing = json.load(get(f"{base}/api/boards?size=50&keyword={urllib.parse.quote(name)}"))
    boards = [board for board in (listing.get("data") or {}).get("list") or [] if board.get("name") == name]
    if not boards:
        sys.exit(f"{base} 上没有上架的「{name}」")
    board = json.load(get(f"{base}/api/boards/{boards[0]['id']}"))["data"]
    print(f"{board['name']}（id {board['id']}）：{board.get('playerCount')} 人，支持级别 {board.get('judgeSupportLevel')}")
    images = [("板子背景图", board.get("backgroundImage"))]
    for role in board.get("roles") or []:
        images.append((f"{role['name']} 头像", role.get("portrait")))
        images.append((f"{role['name']} 立绘", role.get("fullIllustration")))
    problems = []
    for label, url in images:
        if not url:
            problems.append(f"{label}：没配")
            continue
        if "picsum.photos" in url:
            problems.append(f"{label}：还是占位图")
            continue
        full = url if url.startswith("http") else base + url
        try:
            with get(full) as response:
                body = response.read()
                kind = response.headers.get("Content-Type", "")
            if not kind.startswith("image/") or len(body) < 5000:
                problems.append(f"{label}：不像一张图（{kind}，{len(body)} 字节）{full}")
        except Exception as error:  # noqa: BLE001
            problems.append(f"{label}：打不开（{error}）{full}")
    for line in problems:
        print("✖ " + line)
    if problems:
        sys.exit(1)
    print(f"{len(images)} 张图都正常")


if __name__ == "__main__":
    main()
