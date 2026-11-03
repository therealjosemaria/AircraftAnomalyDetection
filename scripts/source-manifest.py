"""Regenerate hashes of committed public research inputs; performs no network requests."""
import hashlib
import json
from pathlib import Path

sources = [
    ("data/research/learjet-2026-11-01.original.json.gz", "https://globe.adsb.lol/globe_history/2026/11/01/traces/17/trace_full_a9ab17.json", "ODbL-1.0"),
    ("public/data/learjet-2026-11-01.json", "https://globe.adsb.lol/globe_history/2026/11/01/traces/17/trace_full_a9ab17.json", "ODbL-1.0; gzip-decoded source"),
    ("data/research/egm96_15.tif", "https://cdn.proj.org/us_nga_egm96_15.tif", "Public domain / NGA via PROJ-data"),
]
manifest = {
    "retrieved_on": "2026-11-03",
    "inputs": [
        {"path": path, "url": url, "license": license_name, "bytes": Path(path).stat().st_size,
         "sha256": hashlib.sha256(Path(path).read_bytes()).hexdigest()}
        for path, url, license_name in sources
    ],
}
Path("docs/validation/provenance.json").write_text(json.dumps(manifest, indent=2) + "\n")
print(json.dumps(manifest, indent=2))
