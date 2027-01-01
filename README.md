# Open Pages

Open Pages is a full-stack blogging platform with a server-rendered web app, a JSON API, and a local [Model Context Protocol (MCP)](https://modelcontextprotocol.io/) server. Its MCP integration lets a compatible AI client create and immediately publish a Markdown blog post to the same PostgreSQL database used by the site.

## Features

- Browse, search, and paginate published posts.
- Register and sign in with email/password; optionally use Google OAuth.
- Create, edit, delete, and filter your own draft and published posts.
- Use the JSON API for post and authentication operations.
- Connect an MCP-compatible client over `stdio` and publish via the `create_post` tool.
- Render pages with EJS and store posts, users, OAuth accounts, and sessions in PostgreSQL.

## Technology

- Node.js (20 or newer) and npm
- Express 4, EJS, and browser-side JavaScript/CSS
- PostgreSQL
- MCP SDK for JavaScript, with a `stdio` transport

## Requirements

- Node.js 20+ and npm
- PostgreSQL 12+ (or a compatible PostgreSQL service)
- An MCP-compatible client only if you intend to use the MCP publishing tool

## Getting started

### 1. Install dependencies

```sh
npm install
```

### 2. Configure environment variables

Copy `.env.example` to `.env`, then update the database credentials and session secret for your environment.

PowerShell:

```powershell
Copy-Item .env.example .env
```

macOS/Linux:

```sh
cp .env.example .env
```

Available settings:

| Variable | Purpose | Default / example |
| --- | --- | --- |
| `NODE_ENV` | Runtime environment | `development` |
| `API_PORT` | JSON API port | `4000` |
| `WEB_PORT` | Web app port | `3000` |
| `DATABASE_URL` | PostgreSQL connection string | `postgresql://postgres:postgres@localhost:5432/open-pages-db` |
| `SESSION_SECRET` | Session signing secret | Set a unique secret; do not use the development fallback in production |
| `GOOGLE_CLIENT_ID` | Google OAuth client ID | Optional for local development |
| `GOOGLE_CLIENT_SECRET` | Google OAuth client secret | Optional for local development |
| `GOOGLE_CALLBACK_URL` | Google OAuth callback URL | `http://localhost:3000/auth/google/callback` |

Create the database named in `DATABASE_URL` before migrating. For local development, create a database such as `open-pages-db` and make sure the connection string matches your PostgreSQL user, password, host, port, and database name. Do not commit `.env` or put production credentials in source control.

The app's production configuration requires `DATABASE_URL`, `SESSION_SECRET`, `GOOGLE_CLIENT_ID`, and `GOOGLE_CLIENT_SECRET`. Google OAuth can be omitted for local development, but production startup currently requires both Google credentials.

### 3. Migrate and optionally seed the database

```sh
npm run db:migrate
```

To add the sample users and posts:

```sh
npm run db:seed
```

Run migrations before seeding a new database. The sample accounts use the password `password123`; use these credentials only in a local development database and never expose them in a deployed environment. The seed script is intended for initial demo data and may create duplicate sample posts if run repeatedly.

> **Warning:** `npm run db:fresh` drops the application's user, post, OAuth, session, and migration tables, then recreates and reseeds them. This permanently deletes their existing data. Use it only with disposable development data.

### 4. Start the application

Start the API and web app together:

```sh
npm run dev
```

Then visit [http://localhost:3000](http://localhost:3000). The JSON API listens on [http://localhost:4000](http://localhost:4000) by default. To run processes separately, use `npm run dev:web` and `npm run dev:api` during development, or `npm run start:web` and `npm run start:api` without the file watcher.

## Application overview

The web app and API are separate Express processes. They use the same PostgreSQL database; the web app renders pages directly and is not an API proxy.

### Web app

- `/` — published posts
- `/search?q=...` — search published posts
- `/post/:id` — post details
- `/register` and `/login` — account registration and login
- `/new` — create a post (signed-in users)
- `/my-posts` — manage your posts; accepts `status=all`, `status=published`, or `status=draft`
- `/edit/:id` — edit a post you own
- `POST /delete/:id` — delete a post you own
- `/auth/google` — optional Google OAuth sign-in, when configured

### JSON API

The API is rooted at `http://localhost:4000` by default:

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/posts` | List/search posts; accepts `page`, `limit`, `q`, and `status` query parameters |
| `GET` | `/posts/:id` | Retrieve a post, subject to draft visibility rules |
| `POST` | `/posts` | Create a post (authenticated session required) |
| `PATCH` | `/posts/:id` | Update a post you own |
| `DELETE` | `/posts/:id` | Delete a post you own |
| `POST` | `/auth/register` | Register an account |
| `POST` | `/auth/login` | Sign in |
| `POST` | `/auth/logout` | Sign out |
| `GET` | `/auth/me` | Get the current session user |

The API uses cookie-based sessions. Post creation and modification require authentication; modifying or deleting a post also requires ownership.

## MCP: publish posts from an AI client

The MCP server exposes one tool, `create_post`, using the MCP `stdio` transport. It is a separate process from the web and API servers and does not expose an HTTP endpoint.

### What `create_post` does

The tool accepts:

- `title` — required, 1–300 characters.
- `content` — required Markdown text.

It converts GitHub-Flavored Markdown to HTML, sanitizes the resulting HTML, and publishes the post immediately. Posts created this way are always published, not saved as drafts. The tool uses a service account named `admin-open-pages` (`admin@openpages.local`); it creates that account in the database on first use when needed. This account has no password and cannot sign in through the web login form.

**Publishing is a live action.** Any MCP client permitted to launch this server with access to the configured database can publish posts. Only connect trusted clients and review the title and content before calling the tool. There is no per-user authentication or approval step in the MCP tool.

### Use with VS Code

The repository includes `.vscode/mcp.json`, which configures VS Code to run the local MCP server with Node.js. Open this repository as a workspace and ensure `.env` is configured with a working `DATABASE_URL`. Start or refresh the `open-pages` server from VS Code's MCP controls. The server command is equivalent to:

```sh
npm run mcp
```

The configuration uses the workspace folder as its working directory, so it works from a clone without a machine-specific absolute path. VS Code must be able to find `node` on its environment `PATH`.

### Use with another MCP client

Configure the client to launch the server locally using the repository as its working directory. A typical stdio server entry is:

```json
{
  "mcpServers": {
    "open-pages": {
      "command": "node",
      "args": ["src/mcp/index.js"],
      "cwd": "/absolute/path/to/open-pages"
    }
  }
}
```

Replace `cwd` with the absolute path to your clone. The MCP process loads `.env` from the working directory and needs a reachable PostgreSQL database with the Open Pages migrations applied. The MCP server itself does not run the web or API servers.

### MCP smoke test

With dependencies installed and Node.js available, run:

```sh
node src/mcp/smoke_test.js
```

This test starts the MCP process and verifies initialization and that `create_post` appears in the tool list. It does **not** call the publishing tool or verify a database write.

## Useful npm scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Run API and web servers with file watching |
| `npm run dev:web` | Run only the web server with file watching |
| `npm run dev:api` | Run only the API server with file watching |
| `npm run start:web` | Run the web server without file watching |
| `npm run start:api` | Run the API server without file watching |
| `npm run mcp` | Start the MCP server over `stdio` |
| `npm run db:migrate` | Apply pending SQL migrations |
| `npm run db:seed` | Insert sample users and posts |
| `npm run db:fresh` | **Destructively** drop and recreate application tables, then seed |
| `npm run lint` | Run ESLint on `src/` |
| `npm test` | Run Jest (no project test suite is currently included) |
| `npm run format` | Format JavaScript and EJS files in place |

## Security and operational notes

- Use a long, unique `SESSION_SECRET` in every deployed environment. The built-in fallback is for development only.
- Keep `.env`, database credentials, OAuth secrets, and production data out of Git.
- The MCP tool publishes immediately under a shared service account. Treat access to the MCP server and its client configuration as write access to the blog.
- The web app's state-changing forms use CSRF protection. Do not assume that this provides CSRF protection for the separate JSON API.
- Review and sanitize any content submitted through every publishing path before exposing the app publicly; the web form has different content handling from the MCP publishing tool.
- `npm run format` modifies files. Review the resulting diff before committing.

## Newsletter prompt

`NEWSLETTER_PROMPT.md` is an example agent prompt for producing and publishing a recurring AI newsletter. It expects additional `brave-search`, `github`, and `arxiv` tools supplied by the MCP client or another integration. This repository implements only the Open Pages `create_post` tool; it does not provide those research tools.
