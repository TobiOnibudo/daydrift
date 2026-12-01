# Routing deployment

Production uses explicit `OSRM_WALKING_URL`, `OSRM_CYCLING_URL`, and `OSRM_DRIVING_URL` route endpoints. These include `/route/v1/<profile>` and may include a reverse-proxy prefix. They can point to a managed OSRM-compatible service or three self-managed instances. Development alone retains the public-service fallback. An unconfigured or unavailable production router falls back to the itinerary's clearly labelled straight-line distance; it does not silently use a public demo router. Requests time out after 8 seconds and malformed geometry is rejected.

## Self-managed service

Use a Linux host with enough RAM/disk for the served region. Download a current regional `.osm.pbf` from an OSM extract provider and copy it as `region.osm.pbf` into each of `deploy/routing-data/foot`, `bike`, and `car`. Prepare each directory separately using its matching Lua profile:

```sh
docker run --rm -v "$PWD/deploy/routing-data/foot:/data" ghcr.io/project-osrm/osrm-backend:v6.0.0 osrm-extract -p /opt/foot.lua /data/region.osm.pbf
docker run --rm -v "$PWD/deploy/routing-data/foot:/data" ghcr.io/project-osrm/osrm-backend:v6.0.0 osrm-partition /data/region.osrm
docker run --rm -v "$PWD/deploy/routing-data/foot:/data" ghcr.io/project-osrm/osrm-backend:v6.0.0 osrm-customize /data/region.osrm
```

Repeat with `bike`/`bike.lua` and `car`/`car.lua`. Start `docker compose -f deploy/routing.compose.yml up -d`. Put a TLS reverse proxy in front of the local ports, with foot/bike/car prefixes mapped to 5001/5002/5003 respectively. Set the three URLs in the API/worker and Vercel preview environments. Each profile must be built separately: changing the URL's profile name cannot change the prepared routing graph.

Before enabling traffic, request a known two-point route inside your dataset for each mode, check `code=Ok`, finite distance, and a LineString with at least two coordinates. Monitor latency/error rate, restart policy, disk/RAM, and graph age. Build refreshed datasets in a separate directory and switch instances after smoke checks. No routing host is provisioned by this PR; infrastructure and environment configuration are required to enable road routing.

References: [OSRM deployment](https://github.com/Project-OSRM/osrm-backend#quick-start), [HTTP API and static profile selection](https://project-osrm.org/docs/v5.24.0/api/).
