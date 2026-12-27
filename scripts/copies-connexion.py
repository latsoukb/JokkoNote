"""Copies d'élèves de l'écran de connexion (frontend/public/entree/*.svg), sur le modèle de SeNote.

Usage : python3 copies-connexion.py <WaitingfortheSunrise.ttf> <dossier de sortie>   (demande fonttools)
L'écriture est posée sur les lignes du papier Seyès de l'application (repère 595 × 842, un carreau = 22,68).
Police : « Waiting for the Sunrise », Kimberly Geswein, licence OFL ; seuls les tracés sont dans les images.
"""
import math, random, sys
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.ttLib import TTFont

font = TTFont(sys.argv[1])
glyphs, cmap, upm = font.getGlyphSet(), font.getBestCmap(), font['head'].unitsPerEm
BLUE, RED, PENCIL = '#1f3a8a', '#c0262d', '#4a4f57'
STEP, FIRST, MARGIN = 22.677, 93.2, 96.3
rnd = random.Random(7)
line = lambda n: FIRST + STEP * n


class Page:
    def __init__(self):
        self.used, self.body = {}, []

    def width(self, text, size):
        return sum(glyphs[cmap[ord(c)]].width for c in text) * size / upm

    def write(self, text, x, n, size=27, color=BLUE, up=0, tilt=None):
        """Mot après mot : chaque mot monte ou descend un peu, chaque lettre varie à peine."""
        y0, k = line(n) - up, size / upm
        slope = rnd.uniform(-.0035, .002) if tilt is None else math.tan(math.radians(tilt))
        start, dy, out = x, rnd.uniform(-.4, .4), []
        for c in text:
            name = cmap[ord(c)]
            if c == ' ':
                dy = rnd.uniform(-.55, .45)
                x += glyphs[name].width * k * rnd.uniform(.9, 1.15)
                continue
            if name not in self.used:
                pen = SVGPathPen(glyphs, ntos=lambda v: str(round(v)))
                glyphs[name].draw(pen)
                self.used[name] = (f'g{len(self.used)}', pen.getCommands())
            s = k * rnd.uniform(.97, 1.035)
            a = math.radians(rnd.uniform(-1.3, 1.3) + (tilt or 0))
            y = y0 + dy + (x - start) * slope
            out.append(f'<use href="#{self.used[name][0]}" transform="matrix({s*math.cos(a):.4f} {s*math.sin(a):.4f} {s*math.sin(a):.4f} {-s*math.cos(a):.4f} {x:.1f} {y:.1f})"/>')
            x += glyphs[name].width * k * rnd.uniform(.975, 1.02)
        self.body.append(f'<g fill="{color}" stroke="{color}" stroke-width="{upm*.011:.0f}">{"".join(out)}</g>')
        return x

    def rule(self, x1, y1, x2, y2, color=RED, w=1.1):
        self.body.append(f'<path d="M{x1:.1f} {y1:.1f}L{x2:.1f} {y2:.1f}" stroke="{color}" stroke-width="{w}" stroke-linecap="round" fill="none"/>')

    def title(self, text, n, size=31, x=None):
        x = x if x is not None else MARGIN + (585 - MARGIN - self.width(text, size)) / 2
        end = self.write(text, x, n, size, RED)
        self.rule(x - 2, line(n) + 5.6, end + 2, line(n) + 5.3)

    def save(self, path):
        defs = ''.join(f'<path id="{i}" d="{d}"/>' for i, d in self.used.values())
        with open(path, 'w') as f:
            f.write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 595 842"><defs>{defs}</defs>{"".join(self.body)}</svg>\n')


X = MARGIN + 9


def wavy(p, x1, x2, y):
    """Trait ondulé sous un mot à reprendre."""
    d, x, up = f'M{x1:.1f} {y:.1f}', x1, True
    while x < x2:
        d += f'q3 {-3.4 if up else 3.4} 6 0'
        x, up = x + 6, not up
    p.body.append(f'<path d="{d}" stroke="{RED}" stroke-width="1.5" stroke-linecap="round" fill="none"/>')


def tick(p, x, n, k=1):
    y = line(n) - 6
    p.body.append(f'<path d="M{x:.1f} {y:.1f}q{4*k:.1f} {3*k:.1f} {6*k:.1f} {9*k:.1f}q{6*k:.1f} {-19*k:.1f} {19*k:.1f} {-27*k:.1f}" stroke="{RED}" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" fill="none"/>')


def mark(p, text, x, y, size, rx, ry):
    """La note, entourée d'un geste qui ne se referme pas tout à fait."""
    n = (y - FIRST) / STEP
    p.write(text, x - p.width(text, size) / 2, n, size, RED, tilt=-5)
    cy = y - size * .28
    p.body.append(f'<path d="M{x-rx*.55:.1f} {cy-ry*.86:.1f}C{x-rx*1.25:.1f} {cy-ry*.3:.1f} {x-rx*1.05:.1f} {cy+ry*.95:.1f} {x:.1f} {cy+ry:.1f}S{x+rx*1.15:.1f} {cy+ry*.35:.1f} {x+rx:.1f} {cy-ry*.25:.1f}S{x-rx*.1:.1f} {cy-ry*1.2:.1f} {x-rx*.8:.1f} {cy-ry*.72:.1f}" stroke="{RED}" stroke-width="2.3" stroke-linecap="round" fill="none"/>')


p = Page()
p.write('Awa Diop', X, -2, 27)
p.write('3e B', X, -1, 25)
mark(p, '17/20', 508, line(-1.1), 50, 66, 34)
p.title('Devoir de mathématiques', 2, 33)
p.write('Exercice 1', X, 4, 29)
p.rule(X, line(4) + 5.5, X + p.width('Exercice 1', 29), line(4) + 5.2, BLUE)
p.write('ABC est rectangle en A, donc d’après', X, 6)
p.write('le théorème de Pythagore :', X, 7)
e = p.write('BC² = AB² + AC²', X + 30, 9, 29)
tick(p, e + 22, 9)
p.write('BC² = 36 + 64 = 100', X + 30, 10, 29)
e = p.write('BC = 10 cm', X + 30, 11, 29)
tick(p, e + 22, 11)
p.write('Exercice 2', X, 14, 29)
p.rule(X, line(14) + 5.5, X + p.width('Exercice 2', 29), line(14) + 5.2, BLUE)
p.write('5² + 12² = 169 et 13² = 169', X, 16)
a = X + p.width('donc ', 27)
e = p.write('donc le triangle est rectangle.', X, 17)
wavy(p, a, e, line(17) + 7)
p.write('Cite la réciproque !', X + 128, 19, 28, RED, tilt=-2)
tick(p, 34, 16, 1.1)
p.write('Très bon travail, Awa.', X, 23, 30, RED, tilt=-1)
tip = p.write('Rédige chaque étape.', X, 25, 30, RED, tilt=-1)
print(f'Pointe du stylo : {tip:.1f} {line(25):.1f}')
p.save(f'{sys.argv[2]}/copie-1.svg')

# Les copies du dessous : seuls leurs bords dépassent.
for i, (name, note, title) in enumerate((('Modou Fall', '14/20', 'Devoir de mathématiques'), ('Fatou Sy', '12/20', 'Devoir de mathématiques')), 2):
    p = Page()
    p.write(name, X, -2, 27)
    p.write('3e B', X, -1, 25)
    mark(p, note, 508, line(-1.1), 50, 66, 34)
    p.title(title, 2, 33)
    for n in range(4, 30):
        if n % 5:
            p.write(rnd.choice(('donc BC = 10 cm', 'AB² + AC² = BC²', 'le triangle est rectangle', 'd’après le théorème')), X + rnd.choice((0, 130)), n)
    p.save(f'{sys.argv[2]}/copie-{i}.svg')
