# Biodigester Monitoring

Next.js App Router application for displaying and querying biodigester sensor
readings. Flespi REST history is stored in MongoDB, and the Monitoring page can
subscribe directly to Flespi MQTT over WebSocket. A persistent MQTT-to-MongoDB
worker is not implemented yet.

## Local setup

Use Node.js and the package manager matching the lockfile you use. Copy
`.env.example` to `.env.local` and fill in the values:

| Variable | Required | Purpose |
| --- | --- | --- |
| `MONGODB_URI` | Yes | MongoDB connection string |
| `MONGODB_DB` | No | Database name; defaults to `biodigester` |
| `FLESPI_TOKEN` | Yes for import | Flespi API token, kept server-side |
| `FLESPI_DEVICE_ID` | Yes for import and read APIs | Flespi device ID |
| `CRON_SECRET` | Yes for scheduled import | Bearer secret used to authorize the scheduled route |

Start the app with `npm run dev` or `pnpm dev`. The CSV seed command requires
Node.js 20.6 or newer because it reads `.env.local` using `--env-file`.

## Data import

- The Data Historis page (`/history`) can manually import Flespi data and then
  reload the displayed database results. Manual imports use a global limit of
  two accepted requests per rolling five-minute window; this is not per IP and
  the endpoint has no user authentication, so anyone who can reach the public
  deployment can use the same limited quota.
- Seed the initial history from the supplied CSV once with
  `npm run seed:csv`. First validate without writing with
  `npm run seed:csv -- --dry-run`. It reads
  `coretan/flespi_ESP32_history.csv` by default; pass a different file path as
  an argument if needed. The script processes
  the file in batches and can be safely rerun because it upserts by
  `deviceId + serverTimestampEpoch`.
- After the CSV seed, the REST importer continues from the latest
  `server.timestamp` in MongoDB. `FLESPI_INITIAL_FROM` is no longer needed. If
  MongoDB has no seed data, REST import stops and asks for the CSV seed first.
- `vercel.json` schedules `/api/cron/flespi-import` at 22:00 UTC, which is
  06:00 the following day in Makassar. Vercel authorizes this route using
  `CRON_SECRET`.
- Both triggers use the same server-side importer. It uses
  `server.timestamp` as the Flespi cursor and unique key (together with
  `deviceId`). Sensor event time uses `time.Recorded` when
  `valid.Recorded` is true; otherwise it falls back to Flespi `timestamp`,
  then `server.timestamp`.
- The importer fetches pages of 4,000 records, at most two pages per invocation.
  If a response reports `hasMore`, trigger another run to continue. A saved
  checkpoint lets the next run resume the same time range. A one-second cursor
  overlap and the unique index make boundary retries idempotent.
- History responses are cached in browser memory per selected time range for
  five minutes. Returning to the page during that window reuses the cached
  result; the manual import action invalidates it and reloads from MongoDB.
- Sensor values are stored using the firmware/Flespi field meanings:
  temperature (`temp_c`), pressure (`press_kpa`), MQ-135/MQ-4 readings in ppm,
  flow rate in L/min, flow interval/total in L, and interval pulses. A numeric
  zero remains zero; a missing/null reading remains null. To keep documents
  lean, the model excludes `etc.*`, validity flags, and Flespi channel/device/
  protocol metadata; it keeps the configured `deviceId` and source `ident`.

The MongoDB collection is `sensor_readings`; the import cursor is stored in
`import_state`.

## Read API

- `GET /api/readings/latest?limit=24` returns up to 100 recent readings.
- `GET /api/readings/history?from=<ISO>&to=<ISO>&limit=500` returns readings
  for a required range of at most 31 days, based on sensor event time, with a
  maximum page size of 1,000. Pass the returned `nextBefore` value as `before`
  to request the next page.

These APIs read Flespi-imported records. Dashboard and Data Historis now use
persisted readings; the series endpoint aggregates long ranges into a bounded
number of chart points and computes statistics over the full selected range.

## Live MQTT monitoring

The Monitoring page (`/monitoring`) connects from the browser directly to
`wss://mqtt.flespi.io:443` and subscribes to
`flespi/message/gw/devices/<FLESPI_DEVICE_ID>`. Enter a dedicated Flespi token
with only the required read/subscribe access for this device. The token stays
in browser memory for that page session; it is not stored in `.env`, sent to a
Next.js API, or persisted in local storage. Do not enter a full-access account
token. Live MQTT messages travel directly between the browser and Flespi; the
app only makes one initial request to read the public device/topic config.

This live connection is independent of historical storage. MQTT messages
received by the browser are not automatically written to MongoDB.

## Security notes

- Never commit `.env.local` or put MongoDB/Flespi credentials in client code.
- A Flespi token was previously present in experimental Python files under
  `coretan`; revoke/rotate that token before using imports. Those Python files
  are prototypes and are not used by this Next.js implementation.
- The manual import limit is global and persistent in MongoDB. The active-import
  lock prevents simultaneous runs, including conflicts with the scheduled job.
