# vision-dashboard

Next.js dashboard for vision-cloud: live event feed with video, camera health, sites and device keys.

## Run

```bash
cp .env.example .env.local     # fill in Supabase URL + ANON key, and the API URL
npm install
npm run dev                    # http://localhost:3001
```

vision-cloud must be running, with `CORS_ORIGINS=http://localhost:3001` in its `.env`
(restart it after changing that).

## First use

1. Sign in with the Supabase user you created (Authentication > Users).
2. The first time, it asks for an organisation name. You become its owner.
3. Settings > add a site > create a device key. Put the key in the edge agent: `API_KEY=vk_...`
4. Start the agent. The camera shows up under Cameras, and events appear on the Events page.

## Pages

| Page | What it does |
| --- | --- |
| `/login` | Email and password sign-in through Supabase Auth |
| `/` | Events feed: thumbnails, camera and status filters, picks up new events every 15 s |
| `/events/:id` | Video player, details, mark reviewed or flag (owners and admins) |
| `/cameras` | Online / no video / offline status per camera, refreshed every 15 s |
| `/alerts` | Connect Telegram, add webhooks, edit rules per channel, send a test, see recent alerts and failures |
| `/settings` | Add sites, create and revoke device keys (the key is shown once) |

## Notes

- Only the Supabase **anon** key belongs in this app. All data goes through vision-cloud, which checks the user's organisation on every request.
- Clip links expire after 10 minutes (set by `SIGNED_URL_TTL` in vision-cloud). The event page offers a fresh link when one expires.
- Opening an event writes a row to the audit log, so the page loads that endpoint once per visit.
- Deploying: Vercel or Netlify work as-is. Set the three `NEXT_PUBLIC_*` variables, and add the deployed URL to `CORS_ORIGINS` on the API.
