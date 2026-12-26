# Backup, Migration, and Restoration Guide — DavidOkereke AI

## Architecture
- **Database:** Google Cloud SQL for PostgreSQL 18.7 (`europe-west1`)
- **Extensions:** `vector` (`pgvector` 0.8.7), `plpgsql`
- **ORM & Migrations:** Drizzle ORM (`src/db/schema.ts`, `src/db/drizzle.config.ts`)
- **Environments:** Separate `cloud_sql_development_database` (dev) and `cloud_sql_production_database` (production)

## Migration Management
1. Update `src/db/schema.ts`.
2. Review diff locally or generate versioned SQL migrations:
   ```bash
   npx drizzle-kit generate --config=src/db/drizzle.config.ts
   ```
3. Apply schema changes to the target environment (using `SQL_ADMIN_USER` / `SQL_ADMIN_PASSWORD` in dev):
   ```bash
   npx drizzle-kit push --config=src/db/drizzle.config.ts
   ```
4. Verify tables and `vector` columns via `information_schema.columns`.

## Automated Backups & Point-in-Time Recovery (PITR)
Enable and confirm in **Google Cloud Console → SQL → Instance → Backups**:
- Automated daily backups enabled.
- Point-in-Time Recovery (write-ahead log archiving) enabled.
- Retention window matched to your budget and compliance preference.

## Documented Restoration Test Checklist
Run this drill quarterly or before major schema releases:
1. Export a logical snapshot from source database:
   ```bash
   pg_dump -h "$SQL_HOST" -U "$SQL_ADMIN_USER" -d "$SQL_DB_NAME" -Fc -f backup-$(date +%Y%m%d).dump
   ```
2. Restore into a clean scratch database (never overwrite production directly):
   ```bash
   pg_restore -h "$SQL_HOST" -U "$SQL_ADMIN_USER" -d scratch_restore_db --no-owner backup-YYYYMMDD.dump
   ```
3. Verify `pgvector` extension, row counts across all 16 tables, and confirm public/private visibility counts match before deleting the scratch database.

## Portability (Vercel / Supabase / Neon)
Because the schema uses standard PostgreSQL and `pgvector`, migrating to any external Postgres host requires:
1. `pg_dump` / `pg_restore` into the target PostgreSQL database (with `pgvector` enabled).
2. Updating `SQL_HOST`, `SQL_USER`, `SQL_PASSWORD`, and `SQL_DB_NAME` on the target host.
3. Copying `GEMINI_API_KEY`, `OWNER_EMAIL`, and optional Twilio / GCS environment variables.
