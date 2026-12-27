-- Migrate legacy local static image paths (`assets/foods/<slug>.webp`)
-- to Cloudflare R2 media routes (`/media/foods/<slug>.webp`) served by Worker `GET /media/*`.
-- Idempotent: safe to re-run without affecting rows already using `/media/foods/...` or `https://...`.

UPDATE foods
SET image = '/media/' || substr(image, 8),
    updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
WHERE image LIKE 'assets/foods/%';
