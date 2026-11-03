"""Build country lookups from an authentic OurAirports airports.csv download.

Usage: python3 scripts/build-airport-countries.py /path/to/airports.csv
Source: https://raw.githubusercontent.com/davidmegginson/ourairports-data/main/airports.csv
"""
import csv
import hashlib
import json
import math
from datetime import datetime, timezone
from pathlib import Path
import sys

raw = Path(sys.argv[1]).read_bytes()
lookups = {'iata': {}, 'icao': {}}
locations = {}
for row in csv.DictReader(raw.decode('utf-8').splitlines()):
    if row['type'] == 'closed':
        continue
    for kind, column, length in [('iata', 'iata_code', 3), ('icao', 'icao_code', 4)]:
        code, country = row[column], row['iso_country']
        if len(code) == length and code.isalpha() and len(country) == 2:
            lookups[kind].setdefault(code, set()).add(country)
            try:
                lat, lon = float(row['latitude_deg']), float(row['longitude_deg'])
                if math.isfinite(lat) and math.isfinite(lon) and abs(lat) <= 90 and abs(lon) <= 180:
                    locations.setdefault(f'{kind}:{code}', set()).add((round(lat, 5), round(lon, 5)))
            except ValueError:
                pass
# Ambiguous codes must not establish a country.
result = {kind: {code: next(iter(countries)) for code, countries in sorted(rows.items())
                 if len(countries) == 1} for kind, rows in lookups.items()}
folder = Path('data/reference')
folder.mkdir(parents=True, exist_ok=True)
coordinates = {key: next(iter(points)) for key, points in sorted(locations.items()) if len(points) == 1}
(folder / 'airport-locations.json').write_text(json.dumps(coordinates, separators=(',', ':')) + '\n')
(folder / 'airport-countries.json').write_text(json.dumps(result, indent=2) + '\n')
manifest = folder / 'airport-provenance.json'
previous = json.loads(manifest.read_text()) if manifest.exists() else {}
checksum = hashlib.sha256(raw).hexdigest()
retrieved = previous.get('retrievedAt') if previous.get('sourceSha256') == checksum else None
manifest.write_text(json.dumps({
    'source': 'https://raw.githubusercontent.com/davidmegginson/ourairports-data/main/airports.csv',
    'retrievedAt': retrieved or datetime.fromtimestamp(Path(sys.argv[1]).stat().st_mtime, timezone.utc).isoformat(),
    'sourceSha256': hashlib.sha256(raw).hexdigest(),
    'license': 'Public domain: https://ourairports.com/data/',
    'transformation': 'Non-closed airports; unambiguous alphabetic IATA and ICAO codes mapped to ISO country. No route inference. Coordinates rounded to five decimals; ambiguous locations omitted.',
    'counts': {kind: len(rows) for kind, rows in result.items()},
}, indent=2) + '\n')
