import { LoginForm } from "@/components/login-form";

export const metadata = {
  title: "Sign in | Peoplewise",
};

export default function LoginPage() {
  return (
    <main className="auth-page">
      <section className="auth-card" aria-labelledby="login-heading">
        <div className="auth-brand">
          <span className="auth-brand-mark" aria-hidden="true">
            P
          </span>
          <span>Peoplewise</span>
        </div>
        <div className="auth-heading">
          <p className="auth-eyebrow">HR workspace</p>
          <h1 id="login-heading">Welcome back</h1>
          <p>Sign in with your work account to continue.</p>
        </div>
        <LoginForm />
      </section>
    </main>
  );
}
