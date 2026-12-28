# channel-unpaper

Unpaper's read-only daily pipeline. It resolves the exact episode for each **09:00 or 19:00 IST** slot; invalid or missing episodes and missing page images are skipped, never replaced with another post. `START_UNPAPER_SHORT` defaults to `2099-01-01`. Every command runs dry: there is no renderer queue, upload workflow, ledger write, comment reply, or like.

## Local checks

```sh
npm ci
VIDEO_CORE_DIR=../video-core-yt STYLE_KINETIC_EXPLAINER_DIR=../style-kinetic-explainer npm run private
npm run check
python3 -m venv output/venv
output/venv/bin/python -m pip install edge-tts==7.4.2
PYTHON="$PWD/output/venv/bin/python" ./scripts/golden.sh
```

Golden defaults to the pinned fixture start `2026-11-23` and posts **2, 3, 9, 10, 11**. Both renders use the same Edge narration (`hi-IN-MadhurNeural`, `+6%`), with each side fitting its scene durations to the measured clips plus the pinned breathing allowance. Each final mix is normalized independently. Metrics and metadata parity are reported in `output/golden/results.json`; the original Remotion checkout is used only as a read-only source for the disposable reference checkout.

## Scheduled dry reads

- **Shadow:** runs at 19:10 IST and checks both slots. It restores any available `unpaper-daily-` cache scoped to this repository, then rebuilds `content/unpaper/daily/index.ts` from the committed and restored episodes. GitHub Actions cannot restore a cache from the separate Remotion repository. Until an authorized cache source is populated here, only the committed snapshot is available. If a restored episode is absent from the pinned reference, shadow cannot count it as a match.
- **Ledger:** shadow optionally calls the existing Supabase `videobot_channel_posts_status` read RPC when both `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are configured. Mismatched post numbers fail the check; no state is written to Supabase.
- **Engage:** runs every 30 minutes or on dispatch when `UNPAPER_ENGAGE_ENABLED` is true. It lists and screens comments, then reports aggregate counts without printing comment text or generating or sending replies. Configure `YT_TOKEN_UNPAPER_SHORT` (and `YT_TOKEN_UNPAPER_SHORT_CLIENT` or `YT_CLIENT_SECRET_JSON` if its OAuth client is separate) and `META_UNPAPER_SHORT_PAGE_ID`, `META_UNPAPER_SHORT_IG_USER_ID`, and `META_UNPAPER_SHORT_PAGE_TOKEN` for the relevant reads. Unconfigured platforms are skipped.
- Scheduled parity jobs require `WINPLAYBOX_PRIVATE_TOKEN` to install the pinned private packages.