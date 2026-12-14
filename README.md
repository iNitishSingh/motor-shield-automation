# Motor Shield Automation

Playwright test automation for the Motor Shield private-car insurance portal (UI + API).

## Tech stack
- Playwright Test (JavaScript)
- Node.js 24
- dotenv for environment config

## Setup
```
npm ci
npx playwright install chromium
copy .env.example .env
```

## Run tests
| Command | What it runs |
|---|---|
| `npm test` | All tests |
| `npm run test:api` | API tests only (no browser) |
| `npm run test:smoke` | Smoke suite (`@smoke`) |
| `npm run test:regression` | Regression suite (`@regression`) |
| `npm run report` | Open the HTML report |

Run against another environment: set `TEST_ENV=qa` in `.env`.

## Folder structure
```
config/        environment settings (URL, credentials)
mock-app/      mock insurance portal + REST API (stand-in for the real app)
tests/api/     API tests
tests/ui/      UI tests
```