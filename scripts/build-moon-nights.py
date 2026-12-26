"""Generate the observing planner's static inputs with Tsukikage 1.8.3.

Run with Tsukikage's environment, e.g.
  ../Moon/.venv/bin/python -B scripts/build-moon-nights.py ../Moon
The browser only needs the catalogue and the selected month's track.
"""
import argparse
import csv
import json
import math
from datetime import datetime, timedelta, timezone
from pathlib import Path

from moonlib import Observer, annotations, frames, init_kernels, libration
from moonlib.clair_obscur import load_clair_obscur, XVL_COMPONENTS
from moonlib.events import _clair_visibility_points
from moonlib.features import load_features, load_priority_features
from moonlib.illumination import illuminated_fraction, topocentric_phase_angle_deg
from moonlib.observing import observing_solar_altitudes
from moonlib.outlines import outline_index
from moonlib.terrain import MOON_REFERENCE_RADIUS_KM
from moonlib.timeutil import to_et

DATA = Path(__file__).resolve().parents[1] / 'src' / 'data'
TZ = timezone(timedelta(hours=8))
SITE = Observer(30, 120, 0).with_timezone(TZ)
STEP = 5
# Same eligible terrain classes and default size range as 阴影带优先.
RELIEF = {'basin', 'crater', 'rima', 'vallis', 'mons', 'dorsum', 'rupes',
          'catena', 'promontorium', 'dome', 'pit'}


def save(name, value):
    path = DATA / 'nights' / (name + '.json')
    path.parent.mkdir(exist_ok=True)
    path.write_text(json.dumps(value, ensure_ascii=False, allow_nan=False,
                               separators=(',', ':')) + '\n', encoding='utf8')


def track(day):
    midnight = datetime.fromisoformat(day).replace(tzinfo=TZ)
    samples = []
    # Include the following morning even on December 31.
    for minute in range(16 * 60, 32 * 60 + 1, STEP):
        et = to_et(midnight + timedelta(minutes=minute))
        if frames.earth_fixed_frame(et) != 'ITRF93':
            raise ValueError(f'No ITRF93 coverage for {day}')
        solar_alt = frames.az_el('SUN', et, SITE).elevation_deg
        if solar_alt > -6:
            continue
        if not samples:
            first = minute
        assert minute == first + STEP * len(samples)
        horizontal = frames.az_el('MOON', et, SITE)
        camera = frames.vector_to_spherical(frames.observer_position_moon_frame(et, SITE))
        sun = frames.vector_to_spherical(frames.direction_in_moon_frame('SUN', et))
        light = illuminated_fraction(topocentric_phase_angle_deg(et, SITE))
        # Column order is shared with SkySample in lunar-night.ts.
        samples.append([
            round(horizontal.elevation_deg, 3), round(horizontal.azimuth_deg, 2),
            round(solar_alt, 2), round(camera.radius_km), round(100 * light, 3),
            round(camera.lon_deg, 5), round(camera.lat_deg, 5),
            round(sun.lon_deg, 5), round(sun.lat_deg, 5),
        ])
    assert 16 * 60 < first < 24 * 60 < first + STEP * (len(samples) - 1) < 32 * 60
    return dict(first=first, sky=samples)


def catalogue(root, max_offset):
    meta = root / 'src/moonlib/data/lunar_nomenclature_meta.csv'
    with meta.open(encoding='utf-8-sig', newline='') as stream:
        ids = {r['English Name']: r['Feature ID'] for r in csv.DictReader(stream)
               if r['Feature ID'].isdigit()}
    priority = set(load_priority_features()) | {f.name_en.casefold() for f in load_features()}
    relief = []
    for f in annotations.annotation_catalogue():
        group = annotations.feature_class(f.kind, f.diameter_km)
        if group not in RELIEF or not 15 <= f.diameter_km <= 300:
            continue
        # Drop only points beyond the most favourable libration of all calendars.
        if frames.moon_fixed_unit_vector(f.lat_deg, f.lon_deg)[0] < -math.sin(max_offset):
            continue
        lo, hi = observing_solar_altitudes(f.diameter_km)
        relief.append(dict(name=f.name_en, zh=annotations.display_chinese_name(f),
                           kind=group, lon=f.lon_deg, lat=f.lat_deg, km=f.diameter_km,
                           low=lo, high=hi, iau=ids.get(f.name_en),
                           priority=f.name_en.casefold() in priority))
    limb = []
    for t in libration.load_targets():
        limb.append(dict(name=t.english_name, zh=t.name_zh or t.english_name,
                         kind=t.feature_type, lon=t.lon_deg, lat=t.lat_deg,
                         km=2 * (t.radius_km or 0), radius=t.effective_radius_deg,
                         iau=ids.get(t.english_name)))
    # Use visibility anchors, which can differ from the map's pointing markers.
    specs = {s.key: s for s in load_clair_obscur() if s.forecastable}
    anchors = {s.title: [[p['lon'], p['lat']] for p in _clair_visibility_points(s)]
               for s in specs.values()}
    x, v, ell = [anchors[specs[key].title] for key in XVL_COMPONENTS]
    anchors['Lunar X/V'] = x + v
    anchors['Lunar X/V/L'] = x + v + ell
    rings = {}
    for entry in outline_index().values():
        name, geom = entry['name'], entry['geometry']
        if (name.startswith(('Mare ', 'Oceanus ')) and not entry['bbox_only']
                and geom['type'] == 'Polygon'):
            rings[name] = [[round(lon, 2), round(lat, 2)] for lon, lat in geom['coordinates'][0]]
    return dict(step=STEP, radius=MOON_REFERENCE_RADIUS_KM, relief=relief, limb=limb,
                anchors=anchors, maria=list(rings.values()))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('tsukikage', type=Path)
    parser.add_argument('--eop', type=Path, help='directory with the two 2027 calendar EOP kernels')
    args = parser.parse_args()
    root = args.tsukikage.resolve()
    eop = (args.eop or root / 'out/calendar-2027/eop').resolve()
    init_kernels(kernel_dir=root / 'kernels', extra_kernels=[
        str(eop / 'earth_2026_260806_2126_predict.bpc'),
        str(eop / 'earth_000101_270320_261222.bpc'),
    ])
    max_offset = 0
    titles = set()
    for path in sorted(DATA.glob('moon-[0-9][0-9][0-9][0-9].json')):
        forecast = json.loads(path.read_text(encoding='utf8'))
        titles.update(row['title'] for row in forecast['rows']
                      if row['cat'] == 'Clair-Obscur Events')
        for month in range(1, 13):
            key = f'{path.stem[5:]}-{month:02}'
            nights = {day: track(day) for day in forecast['days'] if day.startswith(key)}
            max_offset = max(max_offset, *(math.acos(frames.moon_fixed_unit_vector(s[6], s[5])[0])
                                            for night in nights.values() for s in night['sky']))
            save(key, nights)
            print(key, len(nights), 'nights', flush=True)
    data = catalogue(root, max_offset)
    for title in titles:
        assert data['anchors'].get(title), title
    save('catalogue', data)
    print(len(data['relief']), 'landforms,', len(data['limb']), 'limb targets')


if __name__ == '__main__':
    main()
