"use client";

import { inputClass, labelClass } from "../lib/constants";

type AdminLoginScreenProps = {
  authEmail: string;
  authPassword: string;
  authMessage: string;
  busy: boolean;
  setAuthEmail: (value: string) => void;
  setAuthPassword: (value: string) => void;
  signIn: () => Promise<void>;
};

export default function AdminLoginScreen({
  authEmail,
  authPassword,
  authMessage,
  busy,
  setAuthEmail,
  setAuthPassword,
  signIn,
}: AdminLoginScreenProps) {
  return (
    <div className="pw-card mx-auto max-w-md">
      <header className="pw-head">
        <div>
          <p className="pw-kicker">Content studio</p>
          <h1 className="pw-title">Sign in</h1>
        </div>
      </header>
      <form
        className="space-y-5"
        onSubmit={(event) => {
          event.preventDefault();
          void signIn();
        }}
      >
        <label className={labelClass}>
          Email
          <input
            className={inputClass}
            type="email"
            autoComplete="username"
            required
            value={authEmail}
            onChange={(event) => setAuthEmail(event.target.value)}
          />
        </label>
        <label className={labelClass}>
          Password
          <input
            className={inputClass}
            type="password"
            autoComplete="current-password"
            required
            value={authPassword}
            onChange={(event) => setAuthPassword(event.target.value)}
          />
        </label>
        <button
          type="submit"
          className="pw-btn pw-btn-primary w-full disabled:opacity-60"
          disabled={busy}
        >
          {busy ? "Signing in..." : "Sign in"}
        </button>
        {authMessage && (
          <p role="status" className="pw-status">
            {authMessage}
          </p>
        )}
      </form>
    </div>
  );
}
