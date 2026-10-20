import { SetPasswordForm } from "@/components/set-password-form";

export const instant = false;

export const metadata = {
  title: "Set your password | Peoplewise",
};

type SetPasswordPageProps = {
  searchParams: Promise<{ token?: string }>;
};

export default async function SetPasswordPage({ searchParams }: SetPasswordPageProps) {
  const { token } = await searchParams;

  return (
    <main className="auth-page">
      <section className="auth-card" aria-labelledby="set-password-heading">
        <div className="auth-brand">
          <span className="auth-brand-mark" aria-hidden="true">
            P
          </span>
          <span>Peoplewise</span>
        </div>
        <div className="auth-heading">
          <p className="auth-eyebrow">Account setup</p>
          <h1 id="set-password-heading">Set your password</h1>
          <p>Create a password of at least 12 characters.</p>
        </div>
        <SetPasswordForm token={token ?? ""} />
      </section>
    </main>
  );
}
