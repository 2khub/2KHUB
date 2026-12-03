"""Draws the made-up briefcase used by the universe tracker (belts/case.png), pixel by pixel.
Run `python make-case-art.py` to rebuild it."""
import os
from PIL import Image

W, H = 68, 32
os.makedirs('belts', exist_ok=True)
im = Image.new('RGBA', (W, H), (0, 0, 0, 0))
px = im.load()


def rect(x0, y0, x1, y1, c):
    for y in range(y0, y1 + 1):
        for x in range(x0, x1 + 1):
            px[x, y] = c


OUT = (12, 12, 18, 255)
GREEN, GREEN_L, GREEN_D = (47, 158, 68, 255), (86, 196, 108, 255), (28, 104, 44, 255)
GOLD, GOLD_D = (255, 199, 44, 255), (190, 140, 20, 255)
GRAY, GRAY_D = (170, 174, 186, 255), (96, 100, 112, 255)

# handle
rect(26, 3, 41, 3, OUT); rect(26, 4, 26, 9, OUT); rect(41, 4, 41, 9, OUT)
rect(28, 5, 39, 5, OUT); rect(28, 6, 28, 9, OUT); rect(39, 6, 39, 9, OUT)
rect(27, 4, 40, 4, GRAY); rect(27, 5, 27, 9, GRAY); rect(40, 5, 40, 9, GRAY)
rect(27, 9, 40, 9, GRAY_D)
# body
rect(8, 9, 59, 29, OUT)
rect(9, 10, 58, 28, GREEN)
rect(9, 10, 58, 11, GREEN_L)
rect(9, 27, 58, 28, GREEN_D)
# gold band, with a dark seam
rect(9, 17, 58, 20, GOLD)
rect(9, 17, 58, 17, (255, 226, 120, 255))
rect(9, 20, 58, 20, GOLD_D)
# clasps
for cx in (17, 46):
    rect(cx, 14, cx + 4, 23, OUT)
    rect(cx + 1, 15, cx + 3, 22, GOLD)
    rect(cx + 2, 18, cx + 2, 19, OUT)
# corners
for x, y in ((9, 10), (58, 10), (9, 28), (58, 28)):
    px[x, y] = GOLD
im.save('belts/case.png')
print('belts/case.png')
