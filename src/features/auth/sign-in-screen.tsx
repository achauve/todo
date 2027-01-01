"use client";

import { TriangleAlert } from "lucide-react";
import { useRouter } from "next/navigation";
import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";

import { SpaceShape } from "@/components/app-shell/space-shape";
import { Button } from "@/components/ui/button";
import { APP_NAME } from "@/lib/app";
import { requestSignIn, signOut, verifySignIn } from "@/lib/auth/client";
import { CODE_LENGTH, CODE_VALIDITY_MINUTES } from "@/lib/auth/protocol";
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
  invalidCode,
  tooManyRequests,
} from "./sign-in-text";
import { cn } from "@/lib/utils";

import { PAGE, PAGE_TITLE } from "./styles";

const LABEL = "mb-1.5 block text-sm font-semibold";
const FIELD =
  "block min-h-11 w-full rounded-md border border-input bg-background px-3 text-base aria-invalid:border-destructive aria-invalid:outline-1 aria-invalid:outline-destructive";
const NOTICE = "rounded-md bg-muted p-3 text-[0.9375rem] wrap-anywhere";

/** The email that left: where the code goes with it. */
interface Challenge {
  id: string;
  email: string;
  /** When another one may be asked for. */
  resendAt: number;
}

/**
 * Sign-in: the address, then the code of the email. The only page of a locked
 * device; an open one goes to the application.
 */
export function SignInScreen() {
  const state = useDeviceState();
  const router = useRouter();
  const [email, setEmail] = useState<string | null>(null);
  const [challenge, setChallenge] = useState<Challenge | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  /** The code the server will not take: sending it again is of no use. */
  const [refusedCode, setRefusedCode] = useState<string | null>(null);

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
      setRefusedCode(null);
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
    if (
      !result.ok &&
      (result.reason === "invalidCode" || result.reason === "expired")
    ) {
      setRefusedCode(code);
    }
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
        refusedCode={refusedCode}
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
    <SignInPage title="Connexion">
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
          variant="ghost"
          title="Effacer les todos de cet appareil ?"
          text="Les modifications pas encore synchronisées seront perdues. Le reste reviendra à la prochaine connexion."
          action="Effacer"
          onConfirm={() => void signOutDevice(getLocalDb())}
        >
          Effacer cet appareil
        </ConfirmButton>
      ) : null}
    </SignInPage>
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
      <p role="status" className={NOTICE}>
        Votre session a expiré. Rien n&apos;est perdu&nbsp;: reconnectez-vous
        pour retrouver vos todos.
      </p>
    );
  }
  if (state.lock === "signedOut") {
    return (
      <p role="status" className={NOTICE}>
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

function SignInPage({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <main className={PAGE}>
      <p className="mb-6 flex items-center gap-2 font-bold">
        <span className="flex gap-0.5">
          <SpaceShape space="pro" />
          <SpaceShape space="perso" isFilled />
        </span>
        {APP_NAME}
      </p>
      <h1 className={PAGE_TITLE}>{title}</h1>
      {children}
    </main>
  );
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
      className="flex flex-col gap-4"
      onSubmit={(event: FormEvent) => {
        event.preventDefault();
        if (!isBusy) onSubmit();
      }}
    >
      <div>
        <label htmlFor={id} className={LABEL}>
          Adresse e-mail
        </label>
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
          className={cn(FIELD, "lg:min-h-9 lg:text-[0.9375rem]")}
        />
      </div>
      <FormError id={`${id}-error`} error={error} />
      <Button type="submit" disabled={isBusy}>
        Recevoir mon code
      </Button>
    </form>
  );
}

function CodeStep({
  challenge,
  error,
  isBusy,
  refusedCode,
  onSubmit,
  onResend,
  onChangeAddress,
}: {
  challenge: Challenge;
  error: string | null;
  isBusy: boolean;
  refusedCode: string | null;
  onSubmit: (code: string) => void;
  onResend: () => void;
  onChangeAddress: () => void;
}) {
  const id = useId();
  const [code, setCode] = useState("");
  const field = useRef<HTMLInputElement>(null);
  const wait = useSecondsUntil(challenge.resendAt);
  /** Whether the last thing asked was to check the code. */
  const isChecked = useRef(false);
  // Refused, the code stays, and the next key replaces it: a layout effect, so
  // that no key comes between the message and the selection.
  useLayoutEffect(() => {
    if (error === null || isBusy || !isChecked.current) return;
    field.current?.focus();
    field.current?.select();
  }, [error, isBusy]);
  const canSubmit =
    !isBusy && code.length === CODE_LENGTH && code !== refusedCode;
  const check = (typed: string) => {
    isChecked.current = true;
    onSubmit(typed);
  };
  return (
    <SignInPage title="Consultez votre messagerie">
      <p role="status" className="wrap-anywhere">
        Si un compte existe pour{" "}
        <strong className="font-semibold">{challenge.email}</strong>, un code à
        six chiffres vient de lui être envoyé. Il est valable{" "}
        {CODE_VALIDITY_MINUTES}&nbsp;minutes.
      </p>
      <form
        noValidate
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (canSubmit) check(code);
        }}
      >
        <div>
          <label htmlFor={id} className={LABEL}>
            Code de connexion
          </label>
          <input
            ref={field}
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
              if (
                digits.length === CODE_LENGTH &&
                digits !== code &&
                digits !== refusedCode &&
                !isBusy
              ) {
                check(digits);
              }
            }}
            aria-invalid={error !== null}
            aria-describedby={error === null ? undefined : `${id}-error`}
            className={cn(
              FIELD,
              "text-2xl font-semibold tracking-[0.35em] tabular-nums",
            )}
          />
        </div>
        <FormError id={`${id}-error`} error={error} />
        <Button type="submit" disabled={!canSubmit}>
          Se connecter
        </Button>
      </form>
      <p className="text-sm text-muted-foreground">
        Rien reçu&nbsp;? Vérifiez l&apos;adresse et vos courriers indésirables.
      </p>
      <div className="grid gap-2">
        <Button
          variant="outline"
          disabled={isBusy || wait > 0}
          onClick={() => {
            isChecked.current = false;
            onResend();
          }}
        >
          {wait > 0 ? `Renvoyer un code (dans ${wait} s)` : "Renvoyer un code"}
        </Button>
        <Button
          variant="ghost"
          // The session that the code is opening would be taken for the old one.
          disabled={isBusy}
          onClick={onChangeAddress}
        >
          Changer d&apos;adresse
        </Button>
      </div>
    </SignInPage>
  );
}

function FormError({ id, error }: { id: string; error: string | null }) {
  return error === null ? null : (
    <p id={id} role="alert" className="flex gap-1.5 text-sm text-destructive">
      <TriangleAlert aria-hidden="true" className="mt-0.5 size-4 flex-none" />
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
