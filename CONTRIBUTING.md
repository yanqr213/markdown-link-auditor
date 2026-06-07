# Contributing

Thanks for considering a contribution.

## Development setup

```bash
npm install
npm test
npm run check
```

## Guidelines

- Keep the project zero-build and dependency-light
- Prefer small focused modules under `lib/`
- Add or update `node:test` coverage for every behavior change
- Preserve offline-first behavior; remote checks must remain opt-in
- Update `README.md` and `CHANGELOG.md` when user-facing behavior changes

## Pull request checklist

- Tests pass locally
- `node --check` passes for touched JavaScript files
- New flags or rules are documented
- Fixtures reflect the intended behavior
