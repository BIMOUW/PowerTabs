# Membuat icon.ico dengan bentuk yang sama seperti ui/logo.svg.
from PIL import Image, ImageDraw
K = 8
im = Image.new("RGBA", (256 * K, 256 * K), (0, 0, 0, 0))
d = ImageDraw.Draw(im)
def rect(x, y, w, h, r, c):
    d.rounded_rectangle((x * K, y * K, (x + w) * K, (y + h) * K), r * K, fill=c)
def quad(a, c, b, n=24):
    return [tuple((1-t)**2*a[i] + 2*(1-t)*t*c[i] + t*t*b[i] for i in (0, 1)) for t in (k / n for k in range(n + 1))]
rect(142, 32, 78, 70, 20, "#f2c94c")
body = (quad((108, 24), (126, 24), (130, 42)) + [(134, 62)] + quad((222, 62), (246, 62), (246, 86))
        + quad((246, 208), (246, 232), (222, 232)) + quad((34, 232), (10, 232), (10, 208)) + quad((10, 48), (10, 24), (34, 24)))
d.polygon([(x * K, y * K) for x, y in body], fill="#2f6fc4")
pts = [(62, 108), (104, 146), (62, 184)]
d.line([(x * K, y * K) for x, y in pts], fill="#ffffff", width=24 * K)
for x, y in pts:
    d.ellipse(((x - 12) * K, (y - 12) * K, (x + 12) * K, (y + 12) * K), fill="#ffffff")
rect(126, 172, 72, 24, 12, "#f2c94c")
im.resize((256, 256), Image.LANCZOS).save("icon.ico", sizes=[(n, n) for n in (16, 24, 32, 48, 64, 128, 256)])
