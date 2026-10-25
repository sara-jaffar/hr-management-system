"use client";

import { useEffect } from "react";

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error("Application error:", error);
  }, [error]);

  return (
    <main className="auth-page">
      <section className="auth-card" role="alert">
        <p className="auth-eyebrow">Something went wrong</p>
        <h1>We couldn&apos;t load this page</h1>
        <p className="admin-description">Your data is safe. Try again, or return to your dashboard.</p>
        <button className="auth-submit" onClick={reset} type="button">Try again</button>
      </section>
    </main>
  );
}
