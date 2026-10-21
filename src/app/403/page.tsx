import Link from "next/link";

export const metadata = {
  title: "Not authorized | Peoplewise",
};

export default function NotAuthorizedPage() {
  return (
    <main className="auth-page">
      <section className="auth-card" aria-labelledby="forbidden-heading">
        <p className="auth-eyebrow">Access denied</p>
        <h1 id="forbidden-heading">Not authorized</h1>
        <p>You do not have permission to access this page.</p>
        <Link className="auth-submit" href="/dashboard">
          Return to your dashboard
        </Link>
      </section>
    </main>
  );
}
