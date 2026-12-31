"""Turn Tsukikage's lunar radiance into a small, transparent vector illustration."""
import math
from collections import defaultdict

import numpy as np


# Cool slate shades become warm ivory towards the sunlit limb.
PALETTE = (
    ('#617486', .22), ('#838996', .43), ('#98989b', .78),
    ('#a9a6a2', 1), ('#bab4a9', 1), ('#cbc5b8', 1),
    ('#dfd9cb', 1), ('#eee9d9', 1), ('#fbf8eb', 1),
)

# Response to unit Earth irradiance, cool pigment, opacity. Low-albedo
# maria stay close to the sky colour, with a few lighter highland terraces.
EARTHLIGHT = (
    (.030, '#506787', .16), (.082, '#768fa9', .07), (.109, '#8ea4bc', .09),
    (.135, '#a2b6c8', .08), (.163, '#b6c6d2', .06),
)


RIMS = (
    ('M-8 2V-3L-4-7H3Q7-6 7-2L3-4H-2L-6 0V4Z',
     'M-6 4Q2 8 6 1V-2H8V2L5 6H-3ZM-7-5L-4-9H2V-7H-3Z'),
    ('M-7 3Q-11-7 0-8L5-6V-4H-2L-5-1V3ZM5-4H7V-2H5Z',
     'M-4 5H2L6 2V-1L8 0Q7 8-3 7ZM-5-7L-2-10H4V-8H-2Z'),
    ('M-8 1V-2L-4-6Q0-9 6-5L2-4Q-5-4-6 2Z',
     'M-5 4L1 5Q6 4 7 0L8 2L4 6H-3ZM-8-4V-6L-3-9V-7Z'),
)


def outline(mask):
    """Join adjoining pixels into closed stair-step contours, including holes."""
    border = defaultdict(list)
    for y, x in zip(*np.nonzero(mask)):
        y, x = int(y), int(x)
        if y == 0 or not mask[y-1, x]:
            border[x, y].append((x+1, y))
        if x == mask.shape[1]-1 or not mask[y, x+1]:
            border[x+1, y].append((x+1, y+1))
        if y == mask.shape[0]-1 or not mask[y+1, x]:
            border[x+1, y+1].append((x, y+1))
        if x == 0 or not mask[y, x-1]:
            border[x, y+1].append((x, y))
    commands = []
    while border:
        start = p = next(iter(border))
        commands.append(f'M{p[0]} {p[1]}')
        previous = ''
        while True:
            q = border[p].pop()
            if not border[p]:
                del border[p]
            if q == start:
                break
            axis = 'V' if p[0] == q[0] else 'H'
            if previous == axis:
                commands.pop()
            commands.append(f'{axis}{q[1] if axis == "V" else q[0]}')
            previous, p = axis, q
        commands.append('Z')
    return ''.join(commands)


def paint(view, sunlight, reflected, side=80):
    """Simplify the highlands and maria into islands of colour at two scales."""
    seed = np.random.default_rng(1923)
    angle = math.radians(view['roll'])
    c, s = math.cos(angle), math.sin(angle)
    half = side / 2
    y, x = (np.indices((side, side)) + .5 - half) / half
    distance = np.hypot(x, y)

    def sample(field):
        # Both illuminants use the same local sky rotation and pixel grid.
        n = len(field)
        scale = n * view['fraction'] / 2

        def pick(u, v):
            a = (n/2 + scale * (c*u + s*v)).astype(int)
            b = (n/2 + scale * (c*v - s*u)).astype(int)
            return field[b.clip(0, n-1), a.clip(0, n-1)]

        point = pick(x, y)
        d = .78 / half
        wash = (pick(x+d, y) + pick(x-d, y) + pick(x, y+d) + pick(x, y-d))/4
        return point, .35 * point + .65 * wash

    svg = [f'<svg xmlns="http://www.w3.org/2000/svg" width="640" height="640" viewBox="0 0 {side} {side}" fill-rule="evenodd">']
    # Near new moon the Earth delivers roughly 1e-4 of the Sun's irradiance.
    # A single exposure preserves differences between phases and observers.
    strength = min(1., view['earthshineRatio'] / 1.12e-4)
    if strength >= 1/255:
        _, response = sample(reflected)
        svg.append(f'<g id="earthshine" opacity="{strength:.5f}">')
        for level, colour, alpha in EARTHLIGHT:
            path = outline((distance <= 1) & (response >= level))
            if path:
                svg.append(f'<path fill="{colour}" opacity="{alpha}" d="{path}"/>')
        svg.append('</g>')
    if sunlight is None:
        return '\n'.join(svg + ['</svg>', ''])

    point, lit = sample(sunlight)
    # Vary whole clumps of pigment, then chip a few individual corners.
    patches = seed.uniform(-.24, .24, (side//3+1, side//3+1))
    tone = 9.5 * np.maximum(0, (lit-.12)/.87) ** 1.45
    tone += patches.repeat(3, 0).repeat(3, 1)[:side, :side]
    tone += seed.uniform(-.36, .36, tone.shape)
    tone += (distance > .947) * (point > .6) * .88
    tone[(distance > 1) | (point < .055)] = 0
    cells = np.clip(np.rint(tone), 0, len(PALETTE)).astype(int)
    for level, (colour, alpha) in enumerate(PALETTE, 1):
        path = outline(cells >= level)
        if path:
            svg.append(f'<path fill="{colour}" opacity="{alpha}" d="{path}"/>')

    # Fine square accents between the larger shapes, kept inside the limb.
    for colour in ('#fffbed', '#928e89'):
        marks = []
        for i, j in zip(*np.nonzero((cells > 1) & (seed.random(cells.shape) < .064))):
            dx, dy = seed.integers(0, 2, 2)
            marks.append(f'M{j*2+dx} {i*2+dy}h1v1h-1Z')
        svg.append(f'<path transform="scale(.5)" fill="{colour}" opacity=".45" d="{"".join(marks)}"/>')

    # Hand-shaped, broken rims. The projected crater centres and orientation
    # come from the same observer as the disc. Widen small rims for legibility.
    light_angle = view['brightLimb'] + view['roll']
    svg.append(f'<clipPath id="sunlight"><path clip-rule="evenodd" d="{outline(cells >= 3)}"/></clipPath>')
    svg.append('<g clip-path="url(#sunlight)">')
    for k, (a, b, radius) in enumerate(view['craters']):
        u, v = c*a - s*b, s*a + c*b
        cx, cy = half*(1+u), half*(1+v)
        if not (0 <= cx < side and 0 <= cy < side) or cells[int(cy), int(cx)] < 2:
            continue
        phi = math.degrees(math.atan2(v, u))
        squash = math.sqrt(max(.16, 1-u*u-v*v))
        r = (radius*half*1.32 + .28)/8
        transform = (f'translate({cx:.2f} {cy:.2f}) rotate({phi:.1f}) '
                     f'scale({r*squash:.3f} {r:.3f}) rotate({light_angle-phi:.1f})')
        shadow, rim = RIMS[k % len(RIMS)]
        svg.append(f'<g transform="{transform}">')
        svg.append(f'<path fill="#686b76" opacity=".44" d="{shadow}"/>')
        svg.append(f'<path fill="#fffdf3" opacity=".84" d="{rim}"/>')
        svg.append('</g>')
    return '\n'.join(svg + ['</g>', '</svg>', ''])
