# Matteh VMS

Visitor management for buildings in Kenya. Next.js, Supabase, Cloudflare R2.

```bash
npm install
npm run dev
```

| Document | Content |
| --- | --- |
| [docs/environment.md](docs/environment.md) | Every environment variable and how to create the secrets |
| [supabase/migrations/README.md](supabase/migrations/README.md) | Migrations, the order for a live database, and checks to run first |
| [DATA_PROTECTION_COMPLIANCE.md](DATA_PROTECTION_COMPLIANCE.md) | Data-protection controls and open points |
| [docs/runbooks](docs/runbooks) | Admin code outage, and personal data breach |

Before a commit: `npx tsc --noEmit`, `npm run lint -- --max-warnings=0`, `npm run build`.
