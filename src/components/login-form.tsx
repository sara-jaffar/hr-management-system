"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { authClient } from "@/lib/auth-client";

const loginSchema = z.object({
  email: z.string().trim().email("Enter a valid email address."),
  password: z.string().min(1, "Enter your password."),
});

type LoginValues = z.infer<typeof loginSchema>;

export function LoginForm() {
  const router = useRouter();
  const [serverError, setServerError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
  });

  const onSubmit = async (values: LoginValues) => {
    setServerError(null);

    const result = await authClient.signIn.email({
      email: values.email,
      password: values.password,
    });

    if (result.error) {
      setServerError("Unable to sign in with those credentials.");
      return;
    }

    router.replace("/dashboard");
    router.refresh();
  };

  return (
    <form className="auth-form" onSubmit={handleSubmit(onSubmit)} noValidate>
      <div className="auth-field">
        <label htmlFor="email">Work email</label>
        <input
          autoComplete="email"
          id="email"
          inputMode="email"
          type="email"
          {...register("email")}
        />
        {errors.email ? <p className="auth-field-error">{errors.email.message}</p> : null}
      </div>
      <div className="auth-field">
        <label htmlFor="password">Password</label>
        <input
          autoComplete="current-password"
          id="password"
          type="password"
          {...register("password")}
        />
        {errors.password ? <p className="auth-field-error">{errors.password.message}</p> : null}
      </div>
      {serverError ? (
        <p className="auth-form-error" role="alert">
          {serverError}
        </p>
      ) : null}
      <button className="auth-submit" disabled={isSubmitting} type="submit">
        {isSubmitting ? "Signing in..." : "Sign in"}
      </button>
    </form>
  );
}
