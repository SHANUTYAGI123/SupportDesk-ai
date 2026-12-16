# SupportDesk AI — AI-Powered Ticket Management System

A full-stack, event-driven support ticket management and routing system built with **React**, **Node.js / Express**, **MongoDB**, **Inngest**, **Groq Cloud**, and **Google Gemini**.

---

## Features

- **AI-Powered Ticket Triage**
  - Summarizes issues, estimates priority (`low`, `medium`, `high`), extracts required technical skills (`relatedSkills`), and generates markdown troubleshooting notes (`helpfulNotes`) for moderators.
  - Uses **Groq Cloud** (`openai/gpt-oss-120b`) as the primary AI provider with automatic fallback to **Google Gemini** (`gemini-3.5-flash-lite` / `gemini-3.8-flash`).
- **Least-Loaded Skill-Based Routing**
  - Matches AI-extracted skills against moderator skills (with keyword fallback if AI is unavailable).
  - Balances workload across matching moderators using a single indexed MongoDB aggregation on open tickets (`status !== "RESOLVED"`), falling back to an Admin if no moderator matches.
- **Role-Based Dashboards & Access Control**
  - **User:** Submit tickets, view ticket status/details, and receive email updates.
  - **Moderator:** View assigned tickets, review AI-generated notes, and submit ticket resolutions.
  - **Admin:** View all tickets, manage user roles (`user`, `moderator`, `admin`), update moderator skills, and delete users.
- **Event-Driven Background Workflows (Inngest)**
  - Asynchronous `user/signup` and `ticket/created` workflows with retries.
  - Automated HTML email notifications (ticket received, assigned to moderator/user, and resolved) via Nodemailer (supports Gmail SMTP or Mailtrap).
- **Security Hardening**
  - `helmet` security headers, `express-rate-limit` on API and auth routes, `16kb` JSON payload limit, JWT expiration (`1d`), password stripping on auth responses, ObjectId validation, and HTML escaping in email templates.

---

## Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Frontend** | React 19, Vite, Tailwind CSS, DaisyUI, Lucide Icons, React Router DOM |
| **Backend** | Node.js, Express 5, Mongoose (MongoDB) |
| **Background Jobs** | Inngest (`inngest` v4) |
| **AI Providers** | Groq Cloud SDK (`openai/gpt-oss-120b`) + Google Gemini REST fallback |
| **Email** | Nodemailer (Gmail SMTP / Mailtrap) |
| **Security** | Helmet, `express-rate-limit`, bcrypt, JWT |

---

## Local Setup

### Prerequisites
- Node.js (v18+)
- MongoDB (local `mongod` or MongoDB Atlas)
- Groq API key (`GROQ_API_KEY`) and/or Gemini API key (`GEMINI_API_KEY`)
- SMTP credentials (Gmail App Password or Mailtrap)

### 1. Backend (`ai-ticket-assistant`)
```bash
cd ai-ticket-assistant
npm install
```

Create `ai-ticket-assistant/.env`:
```env
MONGO_URI=mongodb://127.0.0.1:27017/ai-ticket-assistant
JWT_SECRET=your_jwt_secret
PORT=3000

GROQ_API_KEY=your_groq_api_key
GEMINI_API_KEY=your_gemini_api_key   # optional fallback

SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=your_email@gmail.com
SMTP_PASS=your_16_char_app_password
SMTP_FROM=your_email@gmail.com

INNGEST_DEV=1
FRONTEND_URL=http://localhost:5173
```

### 2. Frontend (`ai-ticket-frontend`)
```bash
cd ai-ticket-frontend
npm install
```

Create `ai-ticket-frontend/.env`:
```env
VITE_SERVER_URL=http://localhost:3000
```

### 3. Seed Demo Accounts (Optional)
```bash
cd ai-ticket-assistant
node seed.js
```
Creates three demo accounts (password: `password123` for all):
- **Admin:** `admin@ticketai.com`
- **Moderator:** `mod@ticketai.com` (skills: `technical`, `database`)
- **User:** `user@ticketai.com`

---

## Running Locally

Open three terminals:

1. **Backend API:**
   ```bash
   cd ai-ticket-assistant
   npm run dev
   ```
2. **Inngest Dev Server:**
   ```bash
   cd ai-ticket-assistant
   npx inngest-cli@latest dev
   ```
   Dashboard: `http://localhost:8288`
3. **Frontend:**
   ```bash
   cd ai-ticket-frontend
   npm run dev
   ```
   App: `http://localhost:5173`

---

## API Endpoints

### Auth (`/api/auth`)
- `POST /api/auth/signup` — Register a new user
- `POST /api/auth/login` — Authenticate and receive JWT
- `POST /api/auth/logout` — Verify token and log out
- `GET /api/auth/users` — List all users (Admin only)
- `POST /api/auth/update-user` — Update user role & skills (Admin only)
- `DELETE /api/auth/users/:id` — Delete a user (Admin only)

### Tickets (`/api/tickets`)
- `POST /api/tickets` — Create a ticket (User / Admin)
- `GET /api/tickets` — List tickets (Admin: all, Moderator: assigned, User: own)
- `GET /api/tickets/:id` — Get ticket details
- `PUT /api/tickets/:id/resolve` — Resolve a ticket (Assigned Moderator / Admin)

### Health & Inngest
- `GET /health` — Server health check
- `ALL /api/inngest` — Inngest webhook/serve endpoint

---

## Deployment

- **Render Blueprint:** [render.yaml](render.yaml) configures both `supportdesk-backend` (`npm start`) and `supportdesk-frontend` (`dist` static site with SPA rewrite `/* -> /index.html`).
- **Vercel Frontend:** [ai-ticket-frontend/vercel.json](ai-ticket-frontend/vercel.json) includes SPA rewrite rules for client-side routing.
- **Production Environment Notes:**
  - Use **MongoDB Atlas** for `MONGO_URI`.
  - Use **Inngest Cloud** (`INNGEST_EVENT_KEY` and `INNGEST_SIGNING_KEY`; do **not** set `INNGEST_DEV=1` in production) and sync `https://<your-backend-url>/api/inngest`.
  - Set `FRONTEND_URL=https://<your-frontend-url>` on the backend for CORS, and `VITE_SERVER_URL=https://<your-backend-url>` on the frontend.
