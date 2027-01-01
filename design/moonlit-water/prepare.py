"""Build the lunar lighting, local orientation and twilight atlas with Tsukikage.

From moonless, with the existing Moon kernel set and baked terrain:
  ../Moon/.venv/bin/python -B design/moonlit-water/prepare.py
The HTML itself needs neither Python nor the Moon checkout.
"""
import argparse
import json
from datetime import datetime, timezone
from functools import cache
from pathlib import Path

import numpy as np
from PIL import Image

import moonlib
from moonlib.annotations import disk_frame
from moonlib.moonview import disk_sky_rotation_deg, render_moon, view_geometry
from moonlib.terrain import MOON_REFERENCE_RADIUS_KM
from illustrate import paint

HERE = Path(__file__).resolve().parent
MOON = Path(moonlib.__file__).resolve().parents[2]
CERULEA = MOON / 'web/static/cerulea'
XYZ_TO_RGB = np.array([[3.2406, -1.5372, -0.4986],
                       [-0.9689, 1.8758, 0.0415],
                       [0.0557, -0.2040, 1.0570]])


def pixels(rgb):
    return (np.clip(rgb, 0, 1) * 255 + 0.5).astype(np.uint8)


@cache
def atmosphere():
    file = CERULEA / 'transmission.bin'
    size, bands = map(int, np.fromfile(file, '<u4', 2))
    data = np.fromfile(file, '<f8', offset=8)
    return data[:size * 8].reshape(size, 8), data[size * 8:].reshape(bands, 6)


def apparent_altitude(geometric):
    """Invert Cerulea's refracted line of sight (degrees above the sea horizon)."""
    columns, _ = atmosphere()
    apparent = 90 * np.linspace(0, 1, len(columns)) ** 2
    return np.interp(geometric, columns[:, 6], apparent)


def transmission(altitude):
    """Integrate Cerulea's 81 spectral bands with refraction, AOD .05, 300 DU."""
    columns, spectrum = atmosphere()
    size = len(columns)
    index = np.rint((altitude / 90) ** 0.5 * (size - 1)).astype(int)
    depth = np.einsum('ij,kj->ik', columns[index, 3:6] * [1, 1, .05], spectrum[:, :3])
    xyz = np.einsum('ij,jk->ik', np.exp(-depth), spectrum[:, 3:])
    rgb = np.einsum('ij,kj->ik', xyz, XYZ_TO_RGB)
    assert np.isfinite(rgb).all()
    return np.clip(rgb / rgb[:, :1], 0., 1.)


def observation(when, lat, lon):
    stamp = datetime.fromisoformat(when.replace('Z', '+00:00'))
    if stamp.utcoffset() is None:
        raise ValueError('Include the UTC offset in --when, for example 18:00:00-04:00.')
    moonlib.init_kernels()
    site = moonlib.Observer(lat, lon)
    view = view_geometry(site, stamp.astimezone(timezone.utc))
    if view.moon_elevation_deg <= 0:
        raise ValueError('The Moon is below the horizon at this site and time.')
    roll = disk_sky_rotation_deg(view)
    if roll is None:
        raise ValueError('The Moon is at the zenith. Try a time a few minutes away.')
    return view, {
        'utc': view.when_utc.isoformat(),
        'latitude': site.lat,
        'longitude': round(site.lon, 8),
        'altitude': round(view.moon_elevation_deg, 6),
        'illuminated': round(view.illuminated_fraction, 7),
        'earthshineRatio': float(f'{view.earthshine_ratio:.7g}'),
        'roll': round(roll, 6),
        'brightLimb': round(view.bright_limb_position_angle_deg, 6),
    }


def landmarks():
    names = ('Clavius', 'Tycho', 'Copernicus', 'Ptolemaeus', 'Plato', 'Langrenus',
             'Petavius', 'Theophilus', 'Posidonius', 'Janssen', 'Archimedes',
             'Aristoteles', 'Eratosthenes', 'Maurolycus', 'Piccolomini',
             'Grimaldi', 'Kepler', 'Gassendi', 'Schickard', 'Aristarchus')
    by_name = {f.name_en: f for f in moonlib.annotation_catalogue()}
    return [by_name[name] for name in names]


def crater_marks(view, size, fraction):
    """Project a few landmarks into the same north-up frame as the light grid."""
    features = landmarks()
    projection = disk_frame(view, size, size, fraction)
    points = projection.project([f.lat_deg for f in features], [f.lon_deg for f in features])
    marks = []
    for i, f in enumerate(features):
        if not points['facing'][i] or points['incidence_deg'][i] >= 88:
            continue
        x, y = [(points[key][i] - (size - 1) / 2) / (size * fraction / 2)
                for key in ('x', 'y')]
        r = f.diameter_km / (2 * MOON_REFERENCE_RADIUS_KM)
        marks.append([round(float(v), 5) for v in (x, y, r)])
    return marks


def open_terrain():
    return moonlib.open_terrain(dem=MOON / 'kernels/ldem_128_usgs.tif',
                                albedo_detail=1, bake=False)


def illustration(view, info, terrain, exposure=16, earthlit=False):
    size = 1440
    options = moonlib.MoonRenderSettings(
        width=size, height=size, disk_fraction=.99, samples_per_pixel=2,
        band_workers=3, shadow_steps=72, earthshine_gain=1, earth_samples=5)
    frame = render_moon(view=view, terrain=terrain, settings=options, keep_disk_alpha=True)
    # Tsukikage traces the whole disc with the lunar pole up. The SVG uses
    # the local sky frame. The continuous texture is rotated in the browser.
    beam = transmission(np.array([info.get('apparentAltitude', view.moon_elevation_deg)]))
    coverage = np.maximum(frame.disk_alpha[:, :, None] / 255., 1 / 255)
    day = 1 - np.exp(-(exposure * frame.sunlit / coverage) ** 1.17)
    direct = day * beam ** .83 + .34 * day ** 5 * (1 - beam)
    direct *= info.get('gain', 1)

    def srgb(light):
        return np.where(light < .00313, 12.92 * light, 1.055 * light ** (1 / 2.4) - .055)

    # Keep the glints and aureole on the bright limb. The extra display
    # exposure for the night side below must not shift this centre of light.
    # The Poems renderer converts the two beam terms to linear luminance
    # before applying the transfer function for its monochrome palette.
    weights = [.2126, .7152, .0722]
    if 'gain' in info:
        luma = srgb(np.einsum('ijk,k->ij', direct, weights))
    else:
        luma = np.einsum('ijk,k->ij', srgb(direct), weights)
    luma *= coverage[:, :, 0]
    coords = ((np.arange(size) + .5) / size - .5) * 2 / options.disk_fraction
    flux = luma.sum()
    info['light'] = [round(float((luma.sum(axis=ax) * coords).sum() / flux), 5)
                     for ax in (0, 1)] if flux and not earthlit else [0., 0.]
    info['fraction'] = options.disk_fraction
    craters = [] if earthlit else crater_marks(view, size, options.disk_fraction)
    n = size // 5

    def downsample(field):
        return field.reshape(n, 5, n, 5).mean(axis=(1, 3))

    # Separate the local terrain response from the incident irradiance. The
    # SVG applies that irradiance once, with the same exposure for every view.
    reflected = downsample(frame.earthshine.mean(axis=2))
    if view.earthshine_ratio > 0:
        reflected /= view.earthshine_ratio
    sunlight = None if earthlit else pixels(downsample(luma)) / 255.
    svg = paint(dict(info, craters=craters), sunlight, reflected)
    # The optional continuous relief texture keeps its original exposure.
    rgb = srgb(direct + 16 * frame.earthshine / coverage * beam ** .83)
    return svg, rgb, frame.disk_alpha


def moon(view, info):
    svg, rgb, alpha = illustration(view, info, open_terrain())
    rgba = np.dstack((pixels(rgb), alpha))
    Image.fromarray(rgba).save(HERE / 'luna.webp', quality=94, method=6)
    (HERE / 'moon.svg').write_text(svg, encoding='utf8')
    print(json.dumps(info))
    (HERE / 'view.js').write_text(
        '// Generated by prepare.py. Roll is clockwise from lunar north up.\n'
        '// prettier-ignore\nconst moonlitView = ' + json.dumps(info, indent=2) + ';\n',
        encoding='utf8')


def twilight_samples(bearing, elevation, depressions):
    """Cerulea RGB radiances for rays relative to the Sun, AOD .05, 300 DU."""
    m = json.loads((CERULEA / 'manifest.json').read_text())
    grid = np.fromfile(CERULEA / 'twilight.bin', '<f2').reshape(
        2, len(m['aods']), 41, len(m['mu']), len(m['azimuth']), 3)
    az = np.interp(bearing, m['azimuth'], np.arange(len(m['azimuth'])))
    mu = np.interp(np.sin(np.radians(elevation)), m['mu'], np.arange(len(m['mu'])))
    i = np.minimum(mu.astype(int), len(m['mu']) - 2)
    j = np.minimum(az.astype(int), len(m['azimuth']) - 2)
    for depression in depressions:
        field = grid[1, m['aods'].index(.05), 2 * (24 - depression)].astype(float)
        log_xyz = sum(field[i + dy, j + dx] * (wy * wx)[:, :, None]
                  for dy, wy in enumerate([1 - (mu - i), mu - i])
                  for dx, wx in enumerate([1 - (az - j), az - j]))
        yield np.maximum(np.einsum('ijk,lk->ijl', np.exp2(log_xyz), XYZ_TO_RGB), 0)


def twilight():
    # Seven rows of full-sky gradients for the adjustable standalone illustration.
    y, x = np.mgrid[0:256, 0:96] / np.array([255, 95])[:, None, None]
    samples = twilight_samples(80 - 47 * x, 53 * (1 - y), range(6, 19, 2))
    base = ([4, 12, 23] + y[:, :, None] ** 1.3 * [11, 23, 27]) / 255
    images = []
    for rgb, peak in zip(samples, [1.12, .99, .82, .65, .43, .22, .085]):
        sky = (rgb / rgb.max()) ** .47
        sky *= (.45 + .55 * y[:, :, None]) * peak
        images.append(pixels(1 - (1 - base) * np.exp(-1.65 * sky)))
    Image.fromarray(np.vstack(images)).save(HERE / 'twilight.webp', lossless=True, method=6)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--when', default='1923-07-22T18:00:00-04:00')
    parser.add_argument('--lat', type=float, default=-34.6, help='Latitude, north positive')
    parser.add_argument('--lon', type=float, default=-58.38, help='Longitude, east positive')
    parser.add_argument('--geometry-only', action='store_true', help='Only print the angles')
    args = parser.parse_args()
    view, info = observation(args.when, args.lat, args.lon)
    if args.geometry_only:
        print(json.dumps(info))
        raise SystemExit()
    moon(view, info)
    twilight()
