"use client";

import { useRouter } from "next/navigation";
import {
  useEffect,
  useId,
  useLayoutEffect,
  useState,
  type FormEvent,
} from "react";

import { requestSignIn, signOut, verifySignIn } from "@/lib/auth/client";
import { CODE_LENGTH } from "@/lib/auth/protocol";
import { getLocalDb } from "@/lib/local-db/db";
import {
  confirmRevocation,
  openDevice,
  signOutDevice,
  type DeviceState,
} from "@/lib/local-db/device";
import { useDeviceState } from "@/lib/local-db/use-device-state";

import { ConfirmButton } from "./confirm-button";
import {
  CODE_EXPIRED,
  DEVICE_UNAVAILABLE,
  INVALID_EMAIL,
  REQUEST_UNAVAILABLE,
  VERIFY_UNAVAILABLE,
  codeSent,
  invalidCode,
  tooManyRequests,
} from "./sign-in-text";
import { BUTTON, FIELD, PAGE } from "./styles";

/** The email that left: where the code goes with it. */
interface Challenge {
  id: string;
  email: string;
  /** When another one may be asked for. */
  resendAt: number;
}

/**
 * Sign-in: the address, then the code of the email. The only page of a locked
 * device; an open one goes to the application. Plain on purpose: its design
 * comes with the mockups of ticket #4.
 */
export function SignInScreen() {
  const state = useDeviceState();
  const router = useRouter();
  const [email, setEmail] = useState<string | null>(null);
  const [challenge, setChallenge] = useState<Challenge | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  // Signed in here, in another tab, or already.
  const isOpen = state?.lock === "open";
  useEffect(() => {
    if (!isOpen) return;
    router.replace("/");
    // Next.js keeps the state of a page left: it is forgotten on the way out.
    // No earlier: until the device is known to be open, `useRevocation` would
    // end the session that has just begun.
    return () => {
      setChallenge(null);
      setEmail(null);
    };
  }, [isOpen, router]);

  useRevocation(state, challenge !== null);

  if (state === undefined || state.lock === "open") return null;

  // Refused, the device still knows the address: it only has to be confirmed.
  const address = email ?? (state.lock === "sessionRefused" ? state.email : "");

  async function askForCode(target: string) {
    setIsBusy(true);
    const result = await requestSignIn(target);
    setIsBusy(false);
    if (result.ok) {
      setError(null);
      setChallenge({
        id: result.challengeId,
        email: target.trim(),
        resendAt: Date.now() + result.resendAfter * 1000,
      });
      return;
    }
    setError(
      result.reason === "invalidEmail"
        ? INVALID_EMAIL
        : result.reason === "tooManyRequests"
          ? tooManyRequests(result.retryAfter)
          : REQUEST_UNAVAILABLE,
    );
  }

  /** Gives whether the code opened the device. */
  async function submitCode(challengeId: string, code: string) {
    setIsBusy(true);
    const result = await verifySignIn({ challengeId, code });
    if (result.ok) {
      try {
        await openDevice(getLocalDb(), result.email);
      } catch {
        setIsBusy(false);
        setError(DEVICE_UNAVAILABLE);
        return;
      }
    }
    setIsBusy(false);
    setError(
      result.ok
        ? null
        : result.reason === "invalidCode"
          ? invalidCode(result.attemptsLeft)
          : result.reason === "expired"
            ? CODE_EXPIRED
            : result.reason === "tooManyRequests"
              ? tooManyRequests(result.retryAfter)
              : VERIFY_UNAVAILABLE,
    );
  }

  if (challenge !== null) {
    return (
      <CodeStep
        // Another email: the code typed for the one before goes.
        key={challenge.id}
        challenge={challenge}
        error={error}
        isBusy={isBusy}
        onSubmit={(code) => void submitCode(challenge.id, code)}
        onResend={() => void askForCode(challenge.email)}
        onChangeAddress={() => {
          setChallenge(null);
          setError(null);
        }}
      />
    );
  }

  return (
    <main className={PAGE}>
      <h1 className="text-2xl font-semibold">Connexion</h1>
      <DeviceNotice state={state} />
      <EmailForm
        address={address}
        error={error}
        isBusy={isBusy}
        onChange={setEmail}
        onSubmit={() => void askForCode(address)}
      />
      {state.lock === "sessionRefused" ? (
        <ConfirmButton
          label="Effacer cet appareil"
          question="Effacer les todos de cet appareil ? Les modifications pas encore synchronisées seront perdues."
          confirmLabel="Effacer"
          onConfirm={() => void signOutDevice(getLocalDb())}
        />
      ) : null}
    </main>
  );
}

/**
 * Signed out without the server knowing yet (offline, server down, page
 * closed too soon): the session is ended as soon as it can be, so that the
 * cookie left on this device no longer opens it. Not while a code is being
 * typed: the session it opens would be the one ended.
 */
function useRevocation(state: DeviceState | undefined, isSigningIn: boolean) {
  const isPending =
    state?.lock === "signedOut" && state.revocationPending && !isSigningIn;
  // A layout effect: the sign-out has stopped by the time the field for the code
  // shows. After it, a sign-out could still leave for a moment.
  useLayoutEffect(() => {
    if (!isPending) return;
    const givenUp = new AbortController();
    const revoke = async () => {
      if (await signOut(givenUp.signal)) await confirmRevocation(getLocalDb());
    };
    void revoke();
    window.addEventListener("online", revoke);
    return () => {
      givenUp.abort();
      window.removeEventListener("online", revoke);
    };
  }, [isPending]);
}

function DeviceNotice({ state }: { state: DeviceState }) {
  if (state.lock === "sessionRefused") {
    return (
      <p role="status">
        Votre session a expiré. Rien n&apos;est perdu&nbsp;: reconnectez-vous
        pour retrouver vos todos.
      </p>
    );
  }
  if (state.lock === "signedOut") {
    return (
      <p role="status">
        {state.fromElsewhere
          ? "Cet appareil a été déconnecté depuis un autre."
          : "Vous êtes déconnecté."}{" "}
        Les todos ont été effacés de cet appareil. Ils reviendront à la
        prochaine connexion.
      </p>
    );
  }
  return null;
}

function EmailForm({
  address,
  error,
  isBusy,
  onChange,
  onSubmit,
}: {
  address: string;
  error: string | null;
  isBusy: boolean;
  onChange: (value: string) => void;
  onSubmit: () => void;
}) {
  const id = useId();
  return (
    <form
      noValidate
      className="flex flex-col gap-3"
      onSubmit={(event: FormEvent) => {
        event.preventDefault();
        if (!isBusy) onSubmit();
      }}
    >
      <label htmlFor={id}>Adresse e-mail</label>
      <input
        id={id}
        type="email"
        value={address}
        onChange={(event) => onChange(event.target.value)}
        autoComplete="email"
        autoCapitalize="none"
        spellCheck={false}
        aria-invalid={error !== null}
        aria-describedby={error === null ? undefined : `${id}-error`}
        className={FIELD}
      />
      <FormError id={`${id}-error`} error={error} />
      <button type="submit" className={BUTTON} disabled={isBusy}>
        Recevoir mon code
      </button>
    </form>
  );
}

function CodeStep({
  challenge,
  error,
  isBusy,
  onSubmit,
  onResend,
  onChangeAddress,
}: {
  challenge: Challenge;
  error: string | null;
  isBusy: boolean;
  onSubmit: (code: string) => void;
  onResend: () => void;
  onChangeAddress: () => void;
}) {
  const id = useId();
  const [code, setCode] = useState("");
  const wait = useSecondsUntil(challenge.resendAt);
  return (
    <main className={PAGE}>
      <h1 className="text-2xl font-semibold">Consultez votre messagerie</h1>
      <p role="status" className="wrap-anywhere">
        {codeSent(challenge.email)}
      </p>
      <form
        noValidate
        className="flex flex-col gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          if (!isBusy && code.length === CODE_LENGTH) onSubmit(code);
        }}
      >
        <label htmlFor={id}>Code de connexion</label>
        <input
          id={id}
          // The only thing to do here, once the email is read.
          autoFocus
          inputMode="numeric"
          // iOS and macOS offer the code of the email they received.
          autoComplete="one-time-code"
          value={code}
          onChange={(event) => {
            const digits = event.target.value
              .replace(/\D/g, "")
              .slice(0, CODE_LENGTH);
            setCode(digits);
            if (digits.length === CODE_LENGTH && digits !== code && !isBusy) {
              onSubmit(digits);
            }
          }}
          aria-invalid={error !== null}
          aria-describedby={error === null ? undefined : `${id}-error`}
          className={FIELD}
        />
        <FormError id={`${id}-error`} error={error} />
        <button
          type="submit"
          className={BUTTON}
          disabled={isBusy || code.length !== CODE_LENGTH}
        >
          Se connecter
        </button>
      </form>
      <p>
        Rien reçu&nbsp;? Vérifiez l&apos;adresse et vos courriers indésirables.
      </p>
      <button
        type="button"
        className={BUTTON}
        disabled={isBusy || wait > 0}
        onClick={onResend}
      >
        {wait > 0 ? `Renvoyer un code (dans ${wait} s)` : "Renvoyer un code"}
      </button>
      <button
        type="button"
        className={BUTTON}
        // The session that the code is opening would be taken for the old one.
        disabled={isBusy}
        onClick={onChangeAddress}
      >
        Changer d&apos;adresse
      </button>
    </main>
  );
}

function FormError({ id, error }: { id: string; error: string | null }) {
  return error === null ? null : (
    <p id={id} role="alert" className="text-destructive">
      {error}
    </p>
  );
}

/** Whole seconds left before `time`; 0 once it is past. */
function useSecondsUntil(time: number): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  return Math.max(0, Math.ceil((time - now) / 1000));
}
