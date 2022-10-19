# diff-review

Automated LLM-powered pull request code reviews with diff-aware prompts and embedding-based historical context.

## Architecture

```
GitHub PR webhook / GitHub Action
         │
         ▼
   Express API ──► Redis (Bull queue + cache)
         │
         ▼
   Review Pipeline
   ├── Ingest (parse diff, chunk files)
   ├── Enrich (embedding similarity context)
   ├── Generate (OpenAI completion)
   ├── Filter (confidence + severity)
   └── Publish (GitHub PR comments)
         │
         ▼
   PostgreSQL + pgvector
```

## Features

- Diff-aware prompt construction with hunk deduplication and chunking
- Historical context via `text-embedding-ada-002` and pgvector similarity search
- GitHub App integration for posting inline review comments
- GitHub Action for CI-based reviews without self-hosting
- Configurable noise threshold and confidence filtering

## Requirements

- Node.js 18+
- PostgreSQL 14+ with [pgvector](https://github.com/pgvector/pgvector)
- Redis 6+
- OpenAI API key
- GitHub App (for webhook + comment posting)

## Environment Variables

| Variable | Description | Default |
|----------|-------------|---------|
| `PORT` | HTTP server port | `3000` |
| `OPENAI_API_KEY` | OpenAI API key | required |
| `OPENAI_MODEL` | Completion model | `gpt-3.5-turbo` |
| `OPENAI_TEMPERATURE` | Completion temperature | `0.2` |
| `PGHOST`, `PGPORT`, `PGUSER`, `PGPASSWORD`, `PGDATABASE` | Postgres connection | see `.env.example` |
| `REDIS_HOST`, `REDIS_PORT` | Redis connection | `localhost:6379` |
| `GITHUB_WEBHOOK_SECRET` | Webhook HMAC secret | required |
| `GITHUB_APP_ID` | GitHub App ID | required |
| `GITHUB_APP_PRIVATE_KEY` | GitHub App private key (PEM) | required |
| `REVIEW_NOISE_THRESHOLD` | Noise filter threshold (0-1) | `0.65` |
| `REVIEW_MIN_CONFIDENCE` | Minimum finding confidence | `0.6` |
| `REVIEW_MIN_SEVERITY` | Minimum severity to post | `info` |

## Local Development

```bash
# Install dependencies
npm install

# Start Postgres + Redis (requires Docker)
docker compose up -d

# Run migrations
npm run migrate

# Start dev server
npm run dev
```

## Webhook Setup

1. Create a GitHub App with pull request read/write permissions
2. Set the webhook URL to `https://your-host/webhooks/github`
3. Subscribe to `pull_request` events
4. Install the app on target repositories

## GitHub Action Usage

```yaml
- uses: your-org/diff-review/action@v1
  with:
    diff-path: pr.diff
    api-url: ${{ secrets.DIFF_REVIEW_API_URL }}
    api-token: ${{ secrets.DIFF_REVIEW_API_TOKEN }}
    model: gpt-3.5-turbo
    min-severity: warning
```

## API Endpoints

| Method | Path | Description |
|--------|------|-------------|
| GET | `/health` | Liveness check |
| GET | `/ready` | Readiness (Postgres + Redis + queue) |
| POST | `/webhooks/github` | GitHub webhook receiver |

## License

MIT
