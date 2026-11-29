"""Export public observations and signed-off baseline simulations from the local engine."""

import argparse
import gzip
import json
from datetime import date
from pathlib import Path
from fastapi.encoders import jsonable_encoder
from observatory import api, forecast, market, policy, store


def render():
    reports = []
    for row in forecast.archive():
        if row["parameters"] != forecast.Conditions().model_dump():
            continue
        report = forecast.read_forecast(row["id"])
        if not report["verified"]:
            raise ValueError("Baseline archive digest mismatch")
        body = {
            k: v for k, v in report.items() if k not in ("id", "issued", "verified")
        }
        canonical = json.dumps(body, sort_keys=True, separators=(",", ":"))
        reports.append(
            {"id": row["id"], "issued": row["issued"], "canonical": canonical}
        )
    if not reports:
        raise ValueError("Missing issued baseline")
    history = api.history()
    public_feeds = {
        "flows",
        "record",
        "primary_registry",
        "secondary_registry",
        "scan_round",
        "rules",
        "book",
        "candles",
        "policies",
    }
    with store.connect() as db:
        evidence = {}
        for d, f, h, b, t in db.execute(
            "SELECT day,feed,hash,body,retrieved FROM observations JOIN evidence USING(hash) ORDER BY day,feed"
        ):
            if f in public_feeds:
                evidence.setdefault(str(d), []).append(
                    dict(feed=f, sha256=h, body=b, retrieved=t)
                )
    statuses = api.status()
    for job in statuses["jobs"]:
        if job["error"]:
            job["error"] = "Source unavailable"
    return dict(
        history=history,
        methods=api.methods(),
        status=statuses,
        market=market.market(),
        policies=policy.policies(),
        rules=policy.rule_versions(),
        evidence=evidence,
        baseline=reports,
        normals={
            h: forecast.quantiles(1, 1, h, forecast.Conditions(), h)
            for h in forecast.HORIZONS
        },
    )


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("output", type=Path)
    out = parser.parse_args().output
    out.write_bytes(
        gzip.compress(
            json.dumps(
                jsonable_encoder(render()), ensure_ascii=False, separators=(",", ":")
            ).encode(),
            mtime=0,
        )
    )
