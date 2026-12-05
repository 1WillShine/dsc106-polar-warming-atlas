"""Export ACCESS-CM2 annual zonal warming. Requires numpy, numcodecs, cftime."""
import argparse
from concurrent.futures import ThreadPoolExecutor
import json
from pathlib import Path
from urllib.request import urlopen

import cftime
import numpy as np
from numcodecs import get_codec


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cache", type=Path, required=True)
    args = parser.parse_args()
    args.cache.mkdir(parents=True, exist_ok=True)
    data_dir = Path(__file__).resolve().parents[1] / "data"
    stores = json.loads((data_dir / "warming-grid.json").read_text())["metadata"]["stores"]

    def read_object(experiment, key):
        path = args.cache / (experiment + "-" + ("meta" if key == ".zmetadata" else key.replace("/", "-")))
        if not path.exists():
            store = stores["ssp245" if experiment == "future" else experiment]
            with urlopen(store.replace("gs://", "https://storage.googleapis.com/") + key, timeout=90) as response:
                path.write_bytes(response.read())
        return path.read_bytes()

    datasets = {}
    for experiment in ("historical", "future"):
        metadata = json.loads(read_object(experiment, ".zmetadata"))["metadata"]
        def decode(variable, key):
            array = metadata[f"{variable}/.zarray"]
            raw = read_object(experiment, f"{variable}/{key}")
            return np.frombuffer(get_codec(array["compressor"]).decode(raw), dtype=array["dtype"])

        attrs = metadata["time/.zattrs"]
        dates = cftime.num2date(decode("time", "0"), attrs["units"], attrs["calendar"])
        latitudes = decode("lat", "0")
        start_year, end_year = (1995, 2014) if experiment == "historical" else (2015, 2100)
        month_indices = np.flatnonzero([(start_year <= date.year <= end_year) for date in dates])
        chunk_size = metadata["tas/.zarray"]["chunks"][0]

        def zonal_chunk(chunk):
            values = decode("tas", f"{chunk}.0.0").reshape(-1, len(latitudes), metadata["tas/.zarray"]["shape"][2])
            offset = chunk * chunk_size
            rows = month_indices[(month_indices >= offset) & (month_indices < offset + len(values))] - offset
            relevant = values[rows]
            assert np.isfinite(relevant).all() and np.max(np.abs(relevant)) < 400
            return relevant.mean(axis=2, dtype=np.float64)

        with ThreadPoolExecutor(max_workers=3) as pool:
            zonal = np.concatenate(list(pool.map(zonal_chunk, np.unique(month_indices // chunk_size))))
        datasets[experiment] = (latitudes, dates[month_indices], zonal)

    historical_latitudes, historical_dates, historical = datasets["historical"]
    latitudes, dates, future = datasets["future"]
    np.testing.assert_array_equal(latitudes, historical_latitudes)
    baseline = np.average(historical, axis=0, weights=[date.daysinmonth for date in historical_dates])
    years = np.arange(2015, 2101)
    months = np.array([date.year for date in dates])
    days = np.array([date.daysinmonth for date in dates])
    annual = np.array([np.average(future[months == year], axis=0, weights=days[months == year]) for year in years]) - baseline

    # Verify the full annual grid against independently exported regional projections.
    old_trends = json.loads((data_dir / "regional-trends.json").read_text())
    assert years.tolist() == old_trends["years"] and annual.shape == (86, 144)
    for region in old_trends["regions"]:
        mask = (latitudes >= region["latitude_min"]) & (latitudes <= region["latitude_max"])
        derived = np.average(annual[:, mask], axis=1, weights=np.cos(np.deg2rad(latitudes[mask])))
        np.testing.assert_allclose(derived, region["annual"], atol=0.0001, rtol=0)
    payload = {
        "metadata": {
            "model": "ACCESS-CM2", "scenario": "SSP2-4.5", "member": "r1i1p1f1",
            "baseline": [1995, 2014], "units": "°C", "stores": stores,
            "method": "Longitude mean at each native latitude. Annual and baseline means are weighted by days per month."
        },
        "latitude": latitudes.tolist(), "years": years.tolist(), "warming": np.round(annual, 4).tolist()
    }
    (data_dir / "latitude-surface.json").write_text(json.dumps(payload, separators=(",", ":"), allow_nan=False) + "\n")
    print(f"Exported {annual.shape[0]} years × {annual.shape[1]} latitudes and verified all existing annual regional series.")


if __name__ == "__main__":
    main()
