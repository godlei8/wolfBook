"""从 design/art/roles 的立绘裁出头像缩略图和卡面大图。

头像框按原图像素标注为 (脸部中心 x, 中心 y, 正方形边长)。换图后要重新标。
用法（仓库根目录）：python -I design/prompts/crop_roles.py
输出：design/art/avatars/<名字>.webp（512x512）、design/art/cards/<名字>.webp（900x1200）
"""
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parents[1] / 'art'
AVATAR_SIZE = 512
CARD_SIZE = (900, 1200)

# 平民是男女同图，分别出两个头像
AVATARS = {
    'seer': [('seer', 884, 860, 1150)],
    'witch': [('witch', 880, 800, 1100)],
    'hunter': [('hunter', 880, 760, 1050)],
    'idiot': [('idiot', 860, 1130, 950)],
    'villager': [('villager_male', 628, 860, 900), ('villager_female', 1268, 1040, 880)],
    'wolf': [('wolf', 850, 700, 1200)],
    'guard': [('guard', 845, 520, 1150)],
    'knight': [('knight', 890, 920, 900)],
    'wolf_beauty': [('wolf_beauty', 860, 800, 1150)],
    'white_wolf_king': [('white_wolf_king', 852, 720, 1150)],
    'black_wolf_king': [('black_wolf_king', 920, 620, 1000)],
    'mech_wolf': [('mech_wolf', 920, 730, 1300)],
    'gargoyle': [('gargoyle', 550, 468, 648)],  # 1086x1448
    'psychic': [('psychic', 888, 700, 1000)],
    'magician': [('magician', 870, 800, 1100)],
    'dream_catcher': [('dream_catcher', 540, 354, 620)],  # 1086x1448
    'gravekeeper': [('gravekeeper', 820, 720, 1050)],
    'nightmare': [('nightmare', 950, 760, 1050)],
}


def square(img, cx, cy, side):
    """以 (cx, cy) 为中心取正方形，超出画面时整体平移回来。"""
    side = min(side, img.width, img.height)
    x0 = min(max(cx - side // 2, 0), img.width - side)
    y0 = min(max(cy - side // 2, 0), img.height - side)
    return img.crop((x0, y0, x0 + side, y0 + side))


def main():
    (ROOT / 'avatars').mkdir(exist_ok=True)
    (ROOT / 'cards').mkdir(exist_ok=True)
    for role, boxes in AVATARS.items():
        img = Image.open(ROOT / 'roles' / f'{role}.png').convert('RGB')
        img.resize(CARD_SIZE, Image.LANCZOS).save(ROOT / 'cards' / f'{role}.webp', quality=90)
        for name, cx, cy, side in boxes:
            square(img, cx, cy, side).resize((AVATAR_SIZE, AVATAR_SIZE), Image.LANCZOS) \
                .save(ROOT / 'avatars' / f'{name}.webp', quality=90)
        print(role, '->', ', '.join(b[0] for b in boxes))


if __name__ == '__main__':
    main()
