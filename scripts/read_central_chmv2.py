"""Read native canopy heights from EarthEngine, without provider downloads."""
import argparse
import hashlib
import json
import sqlite3
import subprocess
import sys
import tempfile
from pathlib import Path
from urllib.request import urlopen

BASE = "https://raw.githubusercontent.com/CarlosVargasM/DeltaX-EarthEngine/main/"
ARCHIVE = "data/chmv2/panama/"
def fetch(path):
    with urlopen(BASE + path, timeout=60) as response:
        return response.read()

def read(site, row=None, col=None):
    with tempfile.TemporaryDirectory() as work:
        root = Path(work)
        manifest_bytes = fetch(ARCHIVE + "manifest.json")
        manifest = json.loads(manifest_bytes)
        if manifest["product"] != "Meta/WRI CHMv2" or site not in {x["site"] for x in manifest["coverage"]}:
            raise ValueError("Unknown product or territory")
        (root / "manifest.json").write_bytes(manifest_bytes)
        for part in manifest["parts"]:
            name = part["path"]
            if Path(name).name != name:
                raise ValueError("Invalid archive path")
            data = fetch(ARCHIVE + name)
            if len(data) != part["size"] or hashlib.sha256(data).hexdigest() != part["sha256"]:
                raise ValueError("Part integrity failure")
            (root / name).write_bytes(data)
        script = root / "restore.py"
        script.write_bytes(fetch("scripts/chmv2_panama_archive.py"))
        db = root / "native.sqlite"
        subprocess.run([sys.executable, str(script), "restore", str(root), str(db)], check=True, stdout=sys.stderr)
        with sqlite3.connect(db.as_uri() + "?mode=ro", uri=True) as conn:
            if row is not None and col is not None:
                result = conn.execute("SELECT tile,row,col,height_m,valid FROM height WHERE site=? AND row=? AND col=?", (site,row,col)).fetchall()
            else:
                result = conn.execute("SELECT count(*),sum(valid),min(height_m),max(height_m),avg(height_m) FROM height WHERE site=?", (site,)).fetchone()
            coverage = [x for x in manifest["coverage"] if x["site"] == site]
            if row is None:
                expected = sum(x["expected"] for x in coverage)
                valid = sum(x["valid"] for x in coverage)
                if tuple(result[:2]) != (expected, valid):
                    raise ValueError("Native counts differ from central manifest")
            tiles = conn.execute("SELECT key,crs,affine FROM tile").fetchall()
            return {"tiles":tiles,"site":site,"product":manifest["product"],"license":manifest["license"],"logical_sha256":manifest["logical_sha256"],"mode":"native_pixel" if row is not None else "count_valid_min_max_mean_m","result":result}

if __name__ == "__main__":
    p=argparse.ArgumentParser()
    p.add_argument("site")
    p.add_argument("--row",type=int)
    p.add_argument("--col",type=int)
    a=p.parse_args()
    if (a.row is None) != (a.col is None):
        p.error("--row and --col must be supplied together")
    print(json.dumps(read(a.site,a.row,a.col),ensure_ascii=False))
