# RouteWise Commute

## Project Overview

RouteWise Commute is a shared-transit guide for Accra. Commuters can look up tro-tro, shared taxi, and bus routes, compare typical fares and travel times, and read peak-hour notes. They can also save routes, contribute route information, post delay updates, and read a safety and etiquette guide. Administrators verify contributed routes, moderate reports, and manage guide content.

The frontend uses HTML, CSS, and vanilla JavaScript. The backend uses Node.js and Express with PostgreSQL.

## Deployment

- **Live app** — [RouteWise Commute on Render](https://routewise-commute.onrender.com/)
- **Backend health check** — [Render API health endpoint](https://routewise-commute.onrender.com/api/health)
- **Public frontend on GitHub Pages** — [RouteWise Commute](https://noellebukari.github.io/routewise-frontend/)

The frontend and Node.js API are served by the same Render web service. The source code is maintained in separate frontend and backend repositories.

## Login Details

| Demo account | Email | Access |
| --- | --- | --- |
| Commuter | `routewise.demo@example.com` | Profile, saved routes, route contributions, and delay reporting |
| Admin | `routewise.admin@example.com` | Admin Dashboard, route approval, report moderation, and safety guide management |

Both demo passwords are provided privately to the assessor.

## Feature Checklist

- [x] **Commuter accounts and saved routes** — Register, sign in, edit profile details including home and work or campus areas, and save favourite routes.
- [x] **Route and fare directory** — Browse and contribute routes with an origin, destination, transit mode, typical fare, approximate travel time, and peak-hour note. Search by origin or destination and filter by transit mode or fare range.
- [x] **Live delay reports and commuter education** — Signed-in commuters can post traffic, queue, and delay reports. Visitors can see recent updates and filter safety and etiquette tips by category.
- [x] **Admin route verification and analytics** — Admins can approve, edit, or remove route and fare entries, flag inaccurate reports, manage safety guide entries, and view totals for routes and delay reports as well as active commuter counts.
- [x] **Live deployment verification** — Confirmed database connectivity, commuter registration and sign-in, saved-route persistence, public visibility after route approval, delay reporting and moderation, and publication of a new safety tip. Temporary test content was removed.

## Installation Instructions

1. Install Node.js, npm, and PostgreSQL. You can use pgAdmin to run the database scripts.
2. Put the frontend and backend repositories side by side as `routewise_frontend` and `routewise_backend`.
3. Create a local PostgreSQL database. In `routewise_backend`, create `.env` from `.env.example`. Set `DB_HOST` to `localhost`, `DB_PORT` to `5432`, and `DB_NAME`, `DB_USER`, and `DB_PASSWORD` to your local PostgreSQL values. Set a private `SESSION_SECRET` for local use. Keep `.env` out of Git.
4. In pgAdmin, open the Query Tool for that database and run the SQL files from `routewise_backend/database` in this order.
   1. `setup.sql`
   2. `routes.sql`
   3. `saved_routes.sql`
   4. `delay_reports.sql`
   5. `safety_guides.sql`
   6. `seed_routes.sql`
   7. `seed_more_routes.sql`
   8. `seed_safety_guides.sql`
5. Open a terminal in `routewise_backend` and run the following commands.

   ```powershell
   npm ci
   npm start
   ```

6. Open `http://localhost:3000` in your browser. Visit `http://localhost:3000/api/health` to check the database connection. Register a local commuter account to try the signed-in features.

## AI Accountability & Attribution Log

| AI tool | What I used it for | What I changed or verified myself |
| --- | --- | --- |
| ChatGPT | Broke the requirements into stages, explored interface ideas, and helped me interpret Git, PostgreSQL, and Render deployment errors. | I chose the visual direction, asked for a redesign when the first version followed my reference too closely, checked the pages in Chrome and Edge, and verified the hosted workflows after deploying on Render. |
| Codex in VS Code | Helped scaffold and implement features, diagnose the login issue, and run automated API and browser checks. | I ran the login checks in PowerShell, checked database records in pgAdmin, and reviewed the test results before moving to the next stage. |

### Personal Reflection

When `/api/auth/login` returned `404`, I initially thought the endpoint was missing, but the debugging report showed that an older Node.js process was still running on port 3000. After restarting the server, I verified the login flow in PowerShell without changing the authentication code. I now check that I’ve restarted the server after a backend change before assuming an endpoint is broken.
