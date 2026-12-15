"""生成 GitHub README 用的图：横幅、角色卡缩略图、板子缩略图。

python -I design/readme/build_readme_art.py
输出到 docs/design/readme/（README 引用这里的图，要随仓库提交）。
"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parents[2]
ART = ROOT / 'design' / 'art'
OUT = ROOT / 'docs' / 'design' / 'readme'
FONTS = Path('C:/Windows/Fonts')

BG = (16, 13, 22)
INK = (7, 6, 10)
TEXT = (244, 234, 213)
TEXT2 = (184, 173, 201)
GOLD = (242, 179, 61)
MOON = (95, 227, 224)

CARDS = ['villager', 'wolf', 'black_wolf_king', 'white_wolf_king', 'wolf_beauty', 'mech_wolf',
         'nightmare', 'gargoyle', 'seer', 'witch', 'hunter', 'guard', 'idiot', 'knight',
         'psychic', 'gravekeeper', 'magician', 'dream_catcher']
BOARDS = ['yunvliebai', 'shouwei_9', 'langwang_shouwei', 'langmeiren_qishi', 'bailangwang_qishi',
          'jixielang_tonglingshi', 'langwang_moshushi', 'langwang_shemeng', 'mengyan_shemeng',
          'shixianggui_shoumuren']


def font(name, size, variation=None):
    f = ImageFont.truetype(str(FONTS / name), size)
    if variation:
        f.set_variation_by_name(variation)
    return f


def cover(im, w, h):
    sw, sh = im.size
    s = max(w / sw, h / sh)
    im = im.resize((round(sw * s), round(sh * s)), Image.LANCZOS)
    x, y = (im.width - w) // 2, (im.height - h) // 2
    return im.crop((x, y, x + w, y + h))


def rounded(im, r):
    mask = Image.new('L', im.size, 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, im.width - 1, im.height - 1), r, fill=255)
    out = Image.new('RGBA', im.size, (0, 0, 0, 0))
    out.paste(im.convert('RGBA'), (0, 0), mask)
    return out


def ink_card(name, w, h):
    """卡面：粗描边 + 右下硬投影，和小程序 nt-ink 一个样子。"""
    card = cover(Image.open(ART / 'cards' / f'{name}.webp').convert('RGB'), w, h)
    pad, off = 6, 10
    tile = Image.new('RGBA', (w + pad * 2 + off, h + pad * 2 + off), (0, 0, 0, 0))
    d = ImageDraw.Draw(tile)
    d.rounded_rectangle((off, off, w + pad * 2 + off - 1, h + pad * 2 + off - 1), 22, fill=INK + (255,))
    d.rounded_rectangle((0, 0, w + pad * 2 - 1, h + pad * 2 - 1), 22, fill=INK + (255,))
    tile.alpha_composite(rounded(card, 16), (pad, pad))
    d.rounded_rectangle((pad, pad, w + pad - 1, h + pad - 1), 16, outline=GOLD + (150,), width=2)
    return tile


def banner():
    W, H = 1600, 640
    base = cover(Image.open(ART / 'boards' / 'web' / 'langmeiren_qishi.webp').convert('RGB'), W, H)
    base = base.filter(ImageFilter.GaussianBlur(3))
    img = base.convert('RGBA')
    # 左深右浅的夜色压暗，文字区几乎纯夜色
    shade = Image.new('RGBA', (W, H))
    sd = ImageDraw.Draw(shade)
    for x in range(W):
        t = min(1, max(0, (x - 560) / 800))
        a = int(252 - 140 * t)
        sd.line((x, 0, x, H), fill=BG + (a,))
    img.alpha_composite(shade)
    vign = Image.new('RGBA', (W, H))
    vd = ImageDraw.Draw(vign)
    for y in range(140):
        a = int(200 * (1 - y / 140))
        vd.line((0, y, W, y), fill=BG + (a,))
        vd.line((0, H - 1 - y, W, H - 1 - y), fill=BG + (a,))
    img.alpha_composite(vign)

    # 右侧扇形摊开的五张卡
    fan = [('witch', -16, 0), ('seer', -8, 1), ('white_wolf_king', 0, 2), ('wolf_beauty', 8, 1), ('hunter', 16, 0)]
    cw, ch = 206, 274
    cx, cy = 1215, 335
    layer = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    order = sorted(range(len(fan)), key=lambda i: fan[i][2])
    for i in order:
        name, ang, _ = fan[i]
        tile = ink_card(name, cw, ch).rotate(-ang, resample=Image.BICUBIC, expand=True)
        dx = (i - 2) * 122
        dy = abs(i - 2) * 22
        layer.alpha_composite(tile, (cx + dx - tile.width // 2, cy + dy - tile.height // 2))
    glow = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    ImageDraw.Draw(glow).ellipse((cx - 420, cy - 230, cx + 420, cy + 260), fill=GOLD + (40,))
    img.alpha_composite(glow.filter(ImageFilter.GaussianBlur(90)))
    img.alpha_composite(layer)

    # 左侧：图标、字标、副标题
    d = ImageDraw.Draw(img)
    icon = rounded(Image.open(ART / 'brand' / 'app_icon_512.png').convert('RGB').resize((132, 132), Image.LANCZOS), 30)
    d.rounded_rectangle((96 + 8, 112 + 8, 96 + 132 + 8, 112 + 132 + 8), 30, fill=INK)
    img.alpha_composite(icon, (96, 112))
    d.rounded_rectangle((96, 112, 96 + 131, 112 + 131), 30, outline=GOLD, width=3)

    title = font('georgiab.ttf', 84)
    x = 96
    for ch_ in 'WOLFBOOK':
        d.text((x, 272), ch_, font=title, fill=TEXT)
        x += d.textlength(ch_, font=title) + 6
    serif = font('NotoSerifSC-VF.ttf', 46, 'Bold')
    d.text((100, 392), '夜镇 · 狼人杀内容平台', font=serif, fill=GOLD)
    d.line((100, 466, 160, 466), fill=MOON, width=3)
    small = font('NotoSerifSC-VF.ttf', 27, 'Regular')
    d.text((100, 486), '电子法官  ·  板子图鉴  ·  对局笔记  ·  规则速查', font=small, fill=TEXT2)
    d.text((100, 530), '一座原创的小镇，十二个板子，十九个角色', font=small, fill=(154, 144, 174))

    img.convert('RGB').save(OUT / 'banner.webp', quality=88, method=6)


def thumbs():
    (OUT / 'cards').mkdir(exist_ok=True)
    (OUT / 'boards').mkdir(exist_ok=True)
    for n in CARDS:
        im = Image.open(ART / 'cards' / f'{n}.webp').convert('RGB').resize((300, 400), Image.LANCZOS)
        im.save(OUT / 'cards' / f'{n}.webp', quality=84, method=6)
    for n in BOARDS:
        im = cover(Image.open(ART / 'boards' / 'web' / f'{n}.webp').convert('RGB'), 800, 450)
        im.save(OUT / 'boards' / f'{n}.webp', quality=82, method=6)


SHOTS = ROOT / 'release' / 'screenshots'
SHOWCASE = {
    'showcase-content': [('02-板子详情', '板子详情'), ('04-角色图鉴', '角色图鉴'),
                         ('05-角色详情', '角色详情'), ('06-夜镇编年史', '夜镇编年史')],
    'showcase-judge': [('12-夜晚-狼人', '夜晚 · 狼人'), ('15-夜晚-女巫', '夜晚 · 女巫'),
                       ('22-票型公布', '票型公布'), ('25-结算-好人视角', '结算')],
}


def showcase():
    """四台手机一排，截图来自 scripts/release-shots.py / release-game.py 的输出。"""
    pw, ph = 330, 714
    gap, pad, cap = 44, 40, 70
    W = pad * 2 + pw * 4 + gap * 3 + 16
    H = pad + ph + 16 + cap
    label = font('NotoSerifSC-VF.ttf', 30, 'SemiBold')
    for name, shots in SHOWCASE.items():
        img = Image.new('RGBA', (W, H), BG + (255,))
        d = ImageDraw.Draw(img)
        for i, (f, text) in enumerate(shots):
            x = pad + i * (pw + gap)
            shot = cover(Image.open(SHOTS / f'{f}.png').convert('RGB'), pw - 12, ph - 12)
            d.rounded_rectangle((x + 12, pad + 12, x + pw + 12, pad + ph + 12), 40, fill=INK)
            d.rounded_rectangle((x, pad, x + pw, pad + ph), 40, fill=(30, 26, 40), outline=(74, 64, 96), width=2)
            img.alpha_composite(rounded(shot, 34), (x + 6, pad + 6))
            tw = d.textlength(text, font=label)
            d.text((x + (pw - tw) / 2, pad + ph + 26), text, font=label, fill=TEXT2)
        img.convert('RGB').save(OUT / f'{name}.webp', quality=86, method=6)


if __name__ == '__main__':
    OUT.mkdir(parents=True, exist_ok=True)
    banner()
    thumbs()
    showcase()
    total = sum(p.stat().st_size for p in OUT.rglob('*.webp'))
    print(f'{len(list(OUT.rglob("*.webp")))} files, {total / 1024:.0f} KB -> {OUT}')
