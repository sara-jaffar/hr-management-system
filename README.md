# Peoplewise HR workspace

A responsive HR dashboard built with Next.js App Router, React, TypeScript, Tailwind CSS, and Lucide icons.

## Getting started

Install dependencies and start the development server:

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Available scripts

- `npm run dev` — start the development server
- `npm run build` — create a production build
- `npm run start` — serve the production build
- `npm run lint` — run ESLint

## Employee directory

Open **Employees** from the sidebar or choose **View all** in the dashboard's People panel to manage the employee directory. You can add, view, edit, and delete employee records; search by name, email, title, or department; and filter by department or status. The dashboard preview and employee counts use the same directory data.

Employee records are saved in this browser's local storage and are not sent to a server. The initial directory contains sample records. This is suitable for a local prototype, not real employee data; production use needs authenticated access control and a secure server-side database.
