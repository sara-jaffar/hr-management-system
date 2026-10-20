import { ResetPasswordForm } from "@/components/reset-password-form";

export const instant = false;

type ResetPasswordPageProps = {
  searchParams: Promise<{ token?: string }>;
};

export default async function ResetPasswordPage({ searchParams }: ResetPasswordPageProps) {
  const { token } = await searchParams;

  return (
    <main className="auth-page">
      <section className="auth-card" aria-labelledby="reset-password-heading">
        <div className="auth-brand">
          <span className="auth-brand-mark" aria-hidden="true">P</span>
          <span>Peoplewise</span>
        </div>
        <div className="auth-heading">
          <p className="auth-eyebrow">Password reset</p>
          <h1 id="reset-password-heading">Choose a new password</h1>
          <p>Create a password of at least 12 characters.</p>
        </div>
        <ResetPasswordForm token={token ?? ""} />
      </section>
    </main>
  );
}
