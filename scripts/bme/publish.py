"""Publish verified public outputs to a dedicated Git branch without rebuilding the site."""

import argparse
import hashlib
import json
import os
from pathlib import Path
import subprocess
import tempfile
from export import render
from fastapi.encoders import jsonable_encoder
import gzip


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("feed_repo", type=Path)
    parser.add_argument("--gh", type=Path, required=True)
    args = parser.parse_args()

    def git(*cmd, **kwargs):
        return subprocess.run(
            [
                "git",
                "-c",
                "credential.helper=",
                "-c",
                f"credential.helper=!{args.gh} auth git-credential",
                *cmd,
            ],
            cwd=args.feed_repo,
            check=True,
            text=True,
            capture_output=True,
            **kwargs,
        )

    if git("branch", "--show-current").stdout.strip() != "bme-feed":
        raise ValueError("Expected a dedicated bme-feed checkout")
    data = jsonable_encoder(render())
    if not data["history"] or not data["baseline"]:
        raise ValueError("Incomplete release")
    for entry in data["baseline"]:
        if hashlib.sha256(entry["canonical"].encode()).hexdigest() != entry["id"]:
            raise ValueError("Digest mismatch")
    git("pull", "--ff-only", "origin", "bme-feed")
    payload = gzip.compress(
        json.dumps(data, ensure_ascii=False, separators=(",", ":")).encode(), mtime=0
    )
    with tempfile.NamedTemporaryFile(dir=args.feed_repo, delete=False) as tmp:
        tmp.write(payload)
    target = args.feed_repo / "terminal.json.gz"
    os.replace(tmp.name, target)
    git("add", "--", "terminal.json.gz")
    if git("status", "--porcelain").stdout.strip():
        git("commit", "-m", "Refresh public Canton research data")
    git("push", "origin", "HEAD:bme-feed")


if __name__ == "__main__":
    main()
