# Peoplewise HR Workspace

Peoplewise is a role-aware HR management workspace for employee operations and recruitment. It brings employee records, attendance, leave approvals, recruitment workflows, CV analysis, candidate search, interviews, and audit history into one Next.js application.

The application is designed for internal HR teams and managers. Access to pages and data is controlled by the signed-in user's role.

## What it includes

### Employee management

- Employee directory with search and filtering
- Departments, positions, managers, and employee assignments
- Employee profiles with contact details, skills, education, and CVs
- Invitations, password setup, password changes, and account recovery
- Deactivation and reactivation workflows

### Attendance

- Employee self-service attendance
- HR attendance management for the organization
- Present, late, and absent statuses
- Check-in and check-out times
- Attendance corrections with audit history

### Leave management

- Annual, sick, personal, and unpaid leave requests
- Manager and HR approval stages
- Role-specific views for employees, managers, and HR administrators
- Leave calendars, status tracking, cancellation, and approval history

### Recruitment

- Job request and approval workflow
- CV upload and document storage
- Structured CV extraction for contact details, skills, experience, projects, and education
- Candidate matching against open jobs
- Candidate search using semantic similarity, skills, experience, and job stage filters
- Candidate pipeline stages from suggested through hired or rejected
- Manager reviews, interview scheduling, interview feedback, and hiring
- Recruitment email drafts and lifecycle tracking

### HR assistant

- Role-aware assistant responses based on permitted HR data
- Leave, attendance, headcount, open-job, and candidate-search questions
- Conversation history for the current chat
- Copyable answers with readable paragraphs, lists, emphasis, and inline code
- Assistant questions recorded in the audit log

### Administration and auditing

- Role-based permissions for employees, managers, HR administrators, and super administrators
- Audit logs for authentication, employee changes, leave, attendance, recruitment, profile access, and assistant queries
- Search and profile-view audit records
- Dark and light themes

## Screenshots

### Overview

![Dashboard](docs/screenshots/dashboard.png)

![Employee directory](docs/screenshots/employees.png)

### Recruitment

![Job request and approval](docs/screenshots/job-requests.png)

![CV upload and extracted data](docs/screenshots/cv-analysis.png)

![Interview scheduling and feedback](docs/screenshots/interviews.png)

![Recruitment pipeline](docs/screenshots/recruitment.png)

![HR assistant](docs/screenshots/assistant.png)

![Smart Search](docs/screenshots/search.png)

## Technology

- Next.js 16 App Router
- React 19
- TypeScript
- Prisma 7 with PostgreSQL
- Better Auth
- Google Gemini for CV extraction, embeddings, and assistant responses
- Tailwind CSS 4 and project-specific design tokens
- Lucide React icons
- Vitest
- ESLint

## Requirements

- Node.js 20.9 or newer
- npm
- PostgreSQL database
- Gemini API key for CV analysis, semantic search, and the HR assistant

## Local setup

1. Install dependencies:

   ```bash
   npm install
   ```

2. Create a local environment file:

   ```bash
   cp .env.example .env
   ```

3. Set the required values in `.env`:

   ```env
   DATABASE_URL="postgresql://user:password@host/database?sslmode=require"
   BETTER_AUTH_SECRET="replace-with-a-long-random-secret"
   BETTER_AUTH_URL="http://localhost:3000"
   GEMINI_API_KEY="your-gemini-api-key"
   GEMINI_MODEL="gemini-2.5-flash"
   ```

   Optional email settings are documented in `.env.example`. Without an email provider, the application uses the configured console email adapter.

4. Apply migrations and generate the Prisma client:

   ```bash
   npx prisma migrate deploy
   npx prisma generate
   ```

5. Start the development server:

   ```bash
   npm run dev
   ```

6. Open [http://localhost:3000](http://localhost:3000).

For local development data, run `npm run db:seed`. Do not use seed credentials or sample data in production.

## Commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Generate Prisma client and start Next.js in development |
| `npm run build` | Generate Prisma client and create a production build |
| `npm run start` | Start the production server |
| `npm run lint` | Run ESLint |
| `npm test` | Run the Vitest test suite |
| `npm run db:seed` | Seed development data |
| `npm run create-admin` | Create an administrator using the script prompts |

## Application structure

```text
src/
  app/          Next.js routes, pages, server actions, and API routes
  components/   Reusable client-side UI components
  lib/          Authentication, permissions, queries, scoring, CV parsing, and integrations
prisma/
  schema.prisma
  migrations/
```

Server actions enforce permissions before changing or returning protected data. Prisma is the data access layer, and the audit service records sensitive operations.

## Roles

| Role | Scope |
| --- | --- |
| Employee | Own profile, attendance, leave, and account settings |
| Manager | Own data plus assigned team workflows and recruitment reviews |
| HR administrator | Organization-wide employee, attendance, leave, and recruitment operations |
| Super administrator | Administrative access and account management |

The exact permissions are defined in `src/lib/permissions.ts`; a user's role does not automatically grant access to every route.

## Security and privacy

- Permissions are enforced on the server in every action, not only in the UI.
- Sensitive operations (sign-ins, profile views, searches, assistant queries, record changes) are written to the audit log.
- The HR assistant only answers from data the signed-in user is permitted to see.
- CVs and candidate data are sent to Google Gemini for extraction and embeddings. Review your data-protection obligations before using real candidate data.
- Never commit `.env` or real credentials, and never use seed data in production.

## Testing

```bash
npm test
```

Unit tests cover permissions, organization rules, candidate search, CV schema validation, skills, and theming. Run `npm run lint` before opening a pull request.

