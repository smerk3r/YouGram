# YouGram Online

Realtime messenger MVP. GitHub stores source; PostgreSQL stores accounts and messages.

## Deploy
1. Create a PostgreSQL database at Neon and copy its SSL connection string.
2. Connect this repository to Render as a Web Service; it reads render.yaml.
3. Set DATABASE_URL, JWT_SECRET and OWNER_SETUP_KEY in Render, then deploy.
4. Open the Render URL and register username smerk with the exact OWNER_SETUP_KEY to claim owner role. Keep the key private.

## Included
- Server-side bcrypt password hashing and JWT login
- PostgreSQL users, direct conversations and messages
- Socket.IO live updates across devices
- Owner-only user list and block/unblock

## MVP limitations
Group/channel creation, media, message editing/deletion, read receipts, account recovery and end-to-end encryption are not implemented yet. Free plans have quotas/sleep limits. Never commit secrets.