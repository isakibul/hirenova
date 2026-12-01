# HireNova Backend

Express/TypeScript/MongoDB API for HireNova, an AI-powered, role-based hiring platform with job posts, applications, AI smart matching, AI applicant ranking, S3-compatible resume storage, notifications, realtime messaging, newsletters, and admin operations.

## Responsibilities

- User auth with HttpOnly cookie sessions, CSRF-aware clients, and role checks.
- Jobseeker, employer, admin, and superadmin workflows.
- Job CRUD, approval, lifecycle updates, saved jobs, and applications.
- Application status updates, delete flow, and AI-assisted applicant ranking.
- Resume upload, download, and parsing through S3-compatible object storage.
- Notifications, realtime messaging support, newsletters, and dashboards.
- Audit logging, health checks, rate limiting, and production-readiness helpers.

## Tech Stack

- Node.js 20+
- Express 5 (TypeScript)
- MongoDB with Mongoose
- Redis for scalable runtime services
- Socket.IO integration
- Nodemailer and MailHog for local email
- MinIO/S3-compatible object storage for resumes
- OpenRouter-compatible AI integration

## Local Setup

### 1. Install Dependencies

```bash
npm ci
```

### 2. Create Environment File

```bash
cp .env.example .env
```

### 3. Start Local Infrastructure

```bash
docker compose --env-file .env up -d mongodb redis mailhog minio minio-init
```

### 4. Start Backend

```bash
npm run dev
```

The API runs on `http://localhost:4000` by default. Versioned API routes are mounted under `/api/v1`.

## Scripts

```bash
npm run dev        # Start development server with tsx watch
npm run build      # Compile TypeScript to dist/
npm start          # Run compiled production server
npm run typecheck  # Type-check without emitting
npm run check      # Run validation checks
npm run seed:jobs  # Seed sample jobs into MongoDB
```

## Required Environment

Core local variables are documented in `.env.example`.

Important groups:

- Database: `PORT`, `DATABASE_CONNECTION_URL`, `DB_NAME`
- Redis: `REDIS_URL` or `REDIS_HOST` / `REDIS_PORT`
- Client/CORS: `CLIENT_URL`, `CORS_ORIGINS`
- Auth: `ACCESS_TOKEN_SECRET`, `EMAIL_SECRET`, `CSRF_SECRET`
- Email: `EMAIL_HOST`, `EMAIL_PORT`, `EMAIL_FROM`
- Storage: `S3_ENDPOINT`, `S3_BUCKET`, `S3_ACCESS_KEY`, `S3_SECRET_KEY`
- AI: `OPENROUTER_API_KEY`, `OPENROUTER_MODEL`

For production, replace every secret-like value with a strong secret and point MongoDB, Redis, email, and object storage to managed services.

## Local Infrastructure

`docker-compose.yml` provides:

| Service | Purpose | URL |
| --- | --- | --- |
| MongoDB | Database | `mongodb://127.0.0.1:27018` |
| Mongo Express | Mongo UI | `http://localhost:8083` |
| Redis | Cache/realtime support | `localhost:6379` |
| Redis Commander | Redis UI | `http://localhost:8082` |
| MailHog | Email capture | `http://localhost:8025` |
| MinIO | Resume object storage | `http://localhost:9001` |

MinIO local defaults:

```bash
S3_ENDPOINT=http://127.0.0.1:9000
S3_REGION=us-east-1
S3_BUCKET=hirenova-resumes
S3_ACCESS_KEY=hirenova
S3_SECRET_KEY=hirenova-minio-secret
S3_FORCE_PATH_STYLE=true
S3_REQUEST_TIMEOUT_MS=5000
```

## Architecture

The backend uses feature modules. Each module owns routes, controllers, validation, and service logic for a product domain.

```txt
src/
  app.ts
  index.ts
  routes/v1/
  modules/
    auth/
    jobs/
    applications/
    users/
    messages/
    notifications/
    newsletters/
    dashboard/
    assistant/
  model/
  middleware/
  integrations/
  infrastructure/
  shared/
  utils/
scripts/
  seed-jobs.ts
  load-test.cjs
  data/
```

Guidelines:

- `routes/v1` composes versioned routes only.
- `modules/<feature>/<feature>.routes.ts` defines feature routes.
- Controllers adapt HTTP requests/responses and call services.
- Services contain business rules and persistence workflows.
- Validation files contain Joi request contracts.
- `shared/apiContract.ts` centralizes shared enum/status values.
- `integrations` contains external adapters such as HTTP, email, AI, and storage.
- `infrastructure` contains database entry points and observability concerns.

## Key API Areas

- `POST /api/v1/auth/signup`
- `POST /api/v1/auth/login`
- `GET /api/v1/auth/session`
- `GET /api/v1/jobs`
- `POST /api/v1/jobs`
- `PATCH /api/v1/jobs/:id/status`
- `PATCH /api/v1/jobs/:id/approval`
- `POST /api/v1/jobs/:id/apply`
- `GET /api/v1/jobs/:id/applications`
- `GET /api/v1/jobs/:id/applications/ranking`
- `PATCH /api/v1/applications/:id/status`
- `DELETE /api/v1/applications/:id`
- `GET /api/v1/notifications`
- `GET /api/v1/messages/conversations`
- `POST /api/v1/newsletter`

## License

ISC
