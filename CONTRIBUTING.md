# Contributing to diff-review

Thank you for your interest in contributing! This project welcomes bug reports, feature requests, and pull requests.

## Development setup

1. Fork and clone the repository
2. Copy `.env.example` to `.env` and fill in required values
3. Start dependencies: `docker compose up -d`
4. Install packages: `npm install`
5. Run migrations: `npm run migrate`
6. Start the dev server: `npm run dev`

## Code style

- TypeScript strict mode is enabled
- Run `npm run lint` before submitting
- Match existing patterns for error handling and logging

## Pull request process

1. Create a feature branch from `main`
2. Keep commits focused and write clear commit messages
3. Update README if you change configuration or architecture
4. Ensure the service builds: `npm run build`
5. Open a PR with a description of changes and testing performed

## Reporting issues

Include:

- Node.js version
- Steps to reproduce
- Expected vs actual behavior
- Relevant logs (redact secrets)

## Community

Please read and follow our [Code of Conduct](CODE_OF_CONDUCT.md).
