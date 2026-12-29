"""확장 프로그램 아이콘을 만듭니다. 사용법: python scripts/make-icons.py (Pillow, 윈도우 기본 글꼴 필요)"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

root = Path(__file__).parent.parent
out = root / "extension" / "icons"
S = 8  # 크게 그린 뒤 줄여서 가장자리를 매끄럽게
RED, BLUE, WHITE = "#ef5350", "#2563eb", "#ffffff"


def bubble(draw, box, tail, fill, outline=None, width=0):
    """말풍선. outline이 있으면 바깥쪽에 테두리를 둘러 뒤 말풍선과 구분합니다."""
    if outline:
        x0, y0, x1, y1 = box
        draw.rounded_rectangle([v * S for v in (x0 - width, y0 - width, x1 + width, y1 + width)], (13 + width) * S, fill=outline)
        draw.line([(x * S, y * S) for x, y in (*tail, tail[0])], fill=outline, width=width * 2 * S, joint="curve")
    draw.rounded_rectangle([v * S for v in box], 13 * S, fill=fill)
    draw.polygon([(x * S, y * S) for x, y in tail], fill=fill)


def text(draw, center, value, font, size, fill):
    draw.text([v * S for v in center], value, font=ImageFont.truetype(font, size * S), fill=fill, anchor="mm")


def large():
    """96x96 그림: あ 말풍선 앞에 한 말풍선"""
    image = Image.new("RGBA", (96 * S, 96 * S))
    draw = ImageDraw.Draw(image)
    bubble(draw, (0, 3, 58, 53), ((9, 46), (9, 68), (28, 50)), RED)
    text(draw, (22, 23), "あ", "YuGothB.ttc", 33, WHITE)
    bubble(draw, (36, 35, 92, 82), ((66, 76), (82, 91), (82, 76)), BLUE, WHITE, 4)
    text(draw, (64, 57), "한", "malgunbd.ttf", 40, WHITE)
    return image


def small():
    """16px에서는 글자 두 개가 뭉개지므로 앞 말풍선을 크게"""
    image = Image.new("RGBA", (96 * S, 96 * S))
    draw = ImageDraw.Draw(image)
    bubble(draw, (0, 0, 60, 50), ((8, 44), (8, 62), (26, 46)), RED)
    bubble(draw, (14, 14, 96, 84), ((66, 78), (86, 96), (86, 78)), BLUE)
    text(draw, (55, 47), "한", "malgunbd.ttf", 66, WHITE)
    return image


store = Image.new("RGBA", (128, 128))
store.paste(large().resize((96, 96), Image.LANCZOS), (16, 16))  # 스토어 규격: 사방 16px 투명 여백
store.save(out / "128.png")
large().resize((48, 48), Image.LANCZOS).save(out / "48.png")
small().resize((16, 16), Image.LANCZOS).save(out / "16.png")
