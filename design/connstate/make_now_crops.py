# 从审视时的整窗截图里裁出对照表要用的几段，存到 images/now/。
# 用法：python -X utf8 make_now_crops.py
from pathlib import Path
from PIL import Image

now = Path(__file__).resolve().parent / 'images' / 'now'


def crop(src, box, dst):
    im = Image.open(now / src)
    out = im.crop(box)
    out.save(now / dst)
    print(dst, out.size)


# 整窗截图是 2 倍图（3120 × 1956），下面的坐标都是截图里的像素。
# 状态栏分左右两段，中间与本题无关，拼成一张，中间留 40 像素。
def statusbar(src, dst, left=(0, 640), right=(2680, 3120)):
    im = Image.open(now / src)
    y0, y1 = 1906, 1956
    a = im.crop((left[0], y0, left[1], y1))
    b = im.crop((right[0], y0, right[1], y1))
    gap = 40
    out = Image.new('RGB', (a.width + gap + b.width, y1 - y0), im.getpixel((1300, 1925)))
    out.paste(a, (0, 0))
    out.paste(b, (a.width + gap, 0))
    out.save(now / dst)
    print(dst, out.size)


crop('shell-restored-ssh-tab.png', (0, 50, 1330, 128), 'shell-restored-tabs.png')
crop('shell-restored-ssh-tab.png', (1380, 920, 1990, 1110), 'shell-restored-guide.png')
statusbar('shell-restored-ssh-tab.png', 'shell-restored-statusbar.png')
statusbar('shell-reconnecting.png', 'shell-reconnecting-statusbar.png')
statusbar('shell-reconnected.png', 'shell-reconnected-statusbar.png')
crop('settings-zone-ssh.png', (842, 499, 2281, 1459), 'settings-window-ssh.png')
