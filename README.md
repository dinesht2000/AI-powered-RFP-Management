# AI-powered RFP Manager

A React buyer workspace backed by Express and MongoDB. Draft an RFP, preview invitations, review inbound quotes, compare eligible bids and record a reasoned selection. One organization per deployment and database.

For a self-contained demo with synthetic vendors and no provider keys, use the [Mailpit sandbox](sandbox/README.md).

## Run locally

Use a current Node.js LTS release and a dedicated MongoDB database. From the repository root, prepare the API in one terminal.

```sh
cd backend
npm ci
cp -n .env.example .env
npm run access-token -- buyer buyer
```

Save the generated sign-in token privately. Put the printed user **object** inside the JSON array in `RFP_USERS_JSON` in `backend/.env`. Set `MONGODB_URI` for the dedicated database. Add individual users with roles `viewer`, `buyer` or `admin` as needed. Missing or invalid user configuration disables API access. Restart the API after configuration changes.

Run `npm run dev` in backend, then in a separate terminal from the repository root run

```sh
cd frontend
npm ci
npm run dev
```

Open [the buyer workspace](http://localhost:3000) and sign in with the username and token. The frontend proxies the API to port 5500. Use the configured origin exactly. Refresh signs you out. Require TLS outside loopback. Keep tokens out of source control.

Manual drafts work without AI. Generation and extraction require an AI provider. Dispatch requires SMTP and mailbox polling requires IMAP. Use only authorized test accounts for staging. See [operations and boundaries](docs/architecture.md) and [API usage](backend/RFP_API_USAGE.md).

## Verification

Run `npm run build` and `npm run lint` in both packages. In backend run `npm test -- --runInBand` and `npm run test:integration`. Integration uses an isolated MongoDB process and simulated providers. Its first run may download a MongoDB test binary. See [QA evidence](docs/qa.md).

## Available Scripts

### Backend

- `npm run dev` - Start development server with hot reload
- `npm run build` - Build for production
- `npm start` - Start production server
- `npm run lint` - Run ESLint
- `npm run lint:fix` - Fix ESLint errors
- `npm run type-check` - Type check without building

### Frontend

- `npm run dev` - Start development server
- `npm run build` - Build for production
- `npm run preview` - Preview production build
- `npm run lint` - Run ESLint
- `npm run lint:fix` - Fix ESLint errors
- `npm run type-check` - Type check without building

## Technology Stack

### Frontend
- React 18
- TypeScript
- Vite
- React Router

### Backend
- Node.js
- Express
- TypeScript
- ESLint

## Development

### TypeScript

Both frontend and backend use TypeScript with strict mode enabled. Type checking can be run independently:

```bash
# Backend
cd backend && npm run type-check

# Frontend
cd frontend && npm run type-check
```

### Linting

ESLint is configured for both projects:

```bash
# Backend
cd backend && npm run lint

# Frontend
cd frontend && npm run lint
```

