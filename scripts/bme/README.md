# Canton Observatory publication

The English and Chinese Pages routes share the same terminal components, data, archive and model. The site header, locale switch, canonical URLs, sitemap and visual tokens come from the Astro site. The compact gzip feed is public on the bme-feed branch. A bundled copy keeps the site usable if that feed cannot be reached.

The collector machine runs the Canton Observatory V5 ingestion engine. Its publisher exports only public source evidence and baseline forecasts. Set DATABASE_URL and point PYTHONPATH at the V5 repository, then run the following with the engine's Python environment and a dedicated checkout of bme-feed:

    python scripts/bme/publish.py /path/to/bme-feed --gh /path/to/gh

The publisher performs a fast-forward pull, verifies the baseline hashes, atomically replaces terminal.json.gz and pushes the new commit. The baseline contains the original canonical forecast JSON, timestamps and model input history. The browser verifies SHA-256 before reporting a successful archive check. The Git branch retains prior editions. Source timestamps and reconciliation differences are visible in both languages.

Custom policy and price experiments are stored in the visitor's localStorage on drjingle.com. They remain private to that browser. Clearing site data removes them. Custom conditionals use the original engine's empirical quantiles of 4,000 seeded normal draws, transformed with the selected drift and volatility for each walk-forward window. The server-side baseline and local experiments are both conditional simulations.
