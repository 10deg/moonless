"""Render lunar presets for Poems with the same Tsukikage kernels as prepare.py."""
import argparse
import base64
import json

import numpy as np
from PIL import Image

from moonlib.frames import az_el
from moonlib.moonview import MEAN_LUNAR_DISTANCE_KM
from illustrate import EARTHLIGHT, PALETTE, RIMS
from prepare import (HERE, apparent_altitude, illustration, landmarks, observation,
                     open_terrain, pixels, transmission, twilight_samples)

# UTC crossings of +0.683° geometric altitude in 1923. With refraction the
# Moon is about two mean diameters above the sea. Waxing moons are setting,
# waning moons are rising. Match illumination across sites, not calendar dates.
SITES = {'north': (31.2304, 121.4737), 'south': (-34.6, -58.38)}
VIEWS = {
    'new': ('02-16T10:03:55', '05-15T10:16:09'),
    'waxing-crescent': ('09-12T11:02:26', '02-17T23:39:59'),
    'first-quarter': ('09-17T14:57:27', '02-24T03:06:29'),
    'waxing-gibbous': ('04-26T18:26:38', '11-18T06:00:20'),
    'full': ('09-25T10:11:30', '08-26T22:01:00'),
    'waning-gibbous': ('08-31T13:19:18', '10-30T02:43:36'),
    'last-quarter': ('05-07T16:45:12', '10-03T04:48:11'),
    'waning-crescent': ('05-13T20:12:03', '10-08T08:28:28'),
}


def horizon(view, info):
    moon = az_el('MOON', view.et, view.observer)
    sun = az_el('SUN', view.et, view.observer)
    if sun.elevation_deg >= 0 or moon.elevation_deg <= view.angular_diameter_deg / 2:
        raise ValueError('Choose a night view with the entire Moon above the horizon.')
    # Apparent heights of the lower limb, centre and upper limb. The lower
    # limb is lifted more than the upper one, compressing the vertical axis.
    bottom, center, top = apparent_altitude(
        moon.elevation_deg + np.array([-.5, 0, .5]) * view.angular_diameter_deg)
    info.update(moonAzimuth=round(moon.azimuth_deg, 6),
                sunAzimuth=round(sun.azimuth_deg, 6),
                sunAltitude=round(sun.elevation_deg, 6),
                apparentAltitude=round(float(center), 6),
                verticalScale=round(float((top - bottom) / view.angular_diameter_deg), 6))
    # Compensate low-altitude extinction for the limited range of the inks.
    # Apply the same exposure to the ray-traced icons and the moving surface.
    beam = transmission(np.array([center]))[0]
    luma = np.array([.2126, .7152, .0722])
    terms = np.array([beam ** .83, .34 * (1 - beam)]) @ luma
    info['gain'] = round(float(.91 / terms.sum()), 6)
    info['transmission'] = [round(float(t), 6) for t in terms * info['gain']]


def horizon_atlas():
    """A full turn around the sea horizon, centred on the solar azimuth."""
    # Each slice spans 4° of apparent elevation. Wrap an extra 16° on each
    # end so the field crosses the antisolar point without a visible seam.
    bearings = np.arange(-196, 197)
    angles = np.abs((bearings + 180) % 360 - 180)
    az, alt = np.meshgrid(angles, np.linspace(4, 0, 33))
    depressions = range(4, 19)
    rays = twilight_samples(az, alt, depressions)
    # Keep the upper wash dark for the stars. Increase local contrast in
    # the sunward glow so its direction reads even in a few degrees of sky.
    mist = np.exp(-(alt[:, :, None] / .88) ** 1.7)
    base = ([4, 10, 21] + np.exp(-alt[:, :, None] / 1.35) * [18, 32, 40]) / 255
    images = []
    for depression, rgb in zip(depressions, rays):
        peak = np.interp(depression, [4, 6, 8, 10, 12, 14, 16, 18],
                         [1.3, 1.16, .97, .83, .65, .44, .20, 0])
        sky = (rgb / rgb.max()) ** .47
        warm = np.maximum(sky[:, :, :1] - sky[:, :, 2:], 0)
        contrast = .55 + 2.0 * (warm / np.maximum(.1, warm.max(axis=1, keepdims=True))) ** 6
        images.append(pixels(1 - (1 - base) * np.exp(-peak * contrast * sky * mist)))
    Image.fromarray(np.vstack(images)).save(HERE / 'horizon.webp', lossless=True, method=6)


def surface(terrain):
    """Stereographic map of the near side, padded for optical libration."""
    size, radius = 176, 72
    y, x = (np.indices((size, size)) + .5 - size / 2) / radius
    r2 = x * x + y * y
    lon = np.degrees(np.arctan2(2 * x, 1 - r2))
    lat = np.degrees(np.arcsin(-2 * y / (1 + r2)))
    albedo = terrain.albedo_rgb(lon, lat, level=4).mean(axis=-1)
    albedo *= .136 / terrain.albedo.relative_mean
    east, north = terrain.dem.slopes(lon, lat, level=4)

    # One byte of normal albedo and a signed four-bit slope on each axis.
    def slope(value):
        return np.clip(np.rint(value * 48) + 8, 0, 15).astype(np.uint8)

    grid = np.empty((size, size, 2), dtype=np.uint8)
    grid[:, :, 0] = np.clip(np.rint(albedo * 800), 0, 255)
    grid[:, :, 1] = (slope(east) << 4) | slope(north)
    grid[r2 > 1.22**2] = 0
    mean_radius = np.arcsin(terrain.reference_radius_km / MEAN_LUNAR_DISTANCE_KM)
    return {
        'size': size, 'radius': radius,
        'meanAngularDiameter': round(float(2 * np.degrees(mean_radius)), 8),
        'craters': [
            [round(f.lon_deg, 5), round(f.lat_deg, 5),
             round(f.diameter_km / (2 * terrain.reference_radius_km), 6)]
            for f in landmarks()
        ],
        'rims': RIMS, 'day': PALETTE, 'night': EARTHLIGHT,
        'samples': base64.b64encode(grid.tobytes()).decode('ascii'),
    }


def main(surface_only=False):
    output = HERE.parents[1] / 'public' / 'moon-phases'
    horizon_atlas()
    terrain = open_terrain()
    (HERE / 'surface.json').write_text(json.dumps(surface(terrain), indent=2) + '\n', encoding='utf8')
    path = HERE / 'phases.json'
    previous = json.loads(path.read_text()) if surface_only else {}
    catalogue = {}
    for phase, times in VIEWS.items():
        for (hemisphere, site), stamp in zip(SITES.items(), times):
            key = f'{hemisphere}/{phase}'
            view, info = observation(f'1923-{stamp}Z', *site)
            horizon(view, info)
            info['angularDiameter'] = round(view.angular_diameter_deg, 8)
            info['observer'] = [round(view.libration_lon_deg, 6), round(view.libration_lat_deg, 6)]
            info['sun'] = [round(view.sub_solar_lon_deg, 6), round(view.sub_solar_lat_deg, 6)]
            if surface_only:
                if any(previous.get(key, {}).get(k) != info[k] for k in ('utc', 'latitude', 'longitude')):
                    raise ValueError('Observation changed. Regenerate the SVG presets too.')
                info.update(light=previous[key]['light'], fraction=previous[key]['fraction'])
            else:
                # Retain the pixel palette in the darker crescents and bright highlands.
                exposure = np.interp(info['illuminated'], [.04, .17, .5, .7, .8, 1],
                                     [140, 40, 21, 16, 16, 12])
                svg, _, _ = illustration(view, info, terrain, exposure, phase == 'new')
                target = output / f'{key}.svg'
                target.parent.mkdir(parents=True, exist_ok=True)
                target.write_text(svg, encoding='utf8')
            catalogue[key] = info
            print(key, info['illuminated'], info['roll'], flush=True)
    path.write_text(json.dumps(catalogue, indent=2) + '\n', encoding='utf8')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--surface-only', action='store_true', help='Keep the existing SVG previews')
    main(parser.parse_args().surface_only)
