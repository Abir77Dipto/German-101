import { useState } from 'react';
import { GoogleSignInButton } from './GoogleSignInButton';

interface SignedOutLandingProps {
  onSignIn: (keepSignedIn: boolean) => void;
  isSigningIn: boolean;
  notice: string | null;
}

export function SignedOutLanding({ onSignIn, isSigningIn, notice }: SignedOutLandingProps) {
  const [keepSignedIn, setKeepSignedIn] = useState(true);

  return (
    <div className="flex min-h-screen flex-col bg-[#F6F4EF] text-[#18181B]">
      <header className="border-b border-[#E6E2D8] bg-[#F6F4EF]/95 backdrop-blur-sm">
        <div className="mx-auto flex h-[68px] max-w-[1320px] items-center justify-between px-4 sm:px-8">
          <span className="font-display text-xl font-semibold tracking-tight text-[#18181B]">
            Verbenheft
          </span>
          <button
            type="button"
            disabled={isSigningIn}
            onClick={() => onSignIn(keepSignedIn)}
            className="whitespace-nowrap shrink-0 rounded-lg bg-[#18181B] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#27272A] disabled:opacity-60"
          >
            {isSigningIn ? 'Signing in…' : 'Log in'}
          </button>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center px-4 py-14 sm:px-6">
        <div className="paper-card animate-view-in px-7 py-10 sm:px-12 sm:py-14">
          <h1 className="font-display text-3xl font-semibold leading-tight tracking-tight text-[#18181B] sm:text-4xl [text-wrap:balance]">
            Log in to your German study notebook.
          </h1>
          <p className="mt-4 text-base leading-relaxed text-[#52525B]">
            Sign in with your Google account to save verbs, translations, phrases, locational
            sentences, non-concrete words, draft checks, and practice progress privately inside the
            app across devices.
          </p>

          <dl className="mt-8 grid gap-5 border-y border-[#F1EFE9] py-5 text-sm sm:grid-cols-2">
            <div>
              <dt className="font-medium text-[#18181B]">Organized by timeline</dt>
              <dd className="mt-0.5 text-[#71717A]">
                Every search and generated sheet is sorted newest to oldest inside monthly dropdowns.
              </dd>
            </div>
            <div>
              <dt className="font-medium text-[#18181B]">Private cloud storage</dt>
              <dd className="mt-0.5 text-[#71717A]">
                All study data stays tied to your account right in the live app.
              </dd>
            </div>
          </dl>

          <div className="mt-7 flex flex-col items-start gap-4">
            <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-[#3F3F46]">
              <input
                type="checkbox"
                checked={keepSignedIn}
                onChange={(e) => setKeepSignedIn(e.target.checked)}
                className="h-4 w-4 rounded border-[#D4D4D8] text-[#1D4ED8] focus:ring-[#1D4ED8]"
              />
              Keep me signed in on this device
            </label>

            <GoogleSignInButton
              onClick={() => onSignIn(keepSignedIn)}
              disabled={isSigningIn}
              label={isSigningIn ? 'Signing in…' : 'Sign in with Google'}
            />
            {notice && (
              <p className="text-sm text-[#B91C1C]" role="alert">
                {notice}
              </p>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
