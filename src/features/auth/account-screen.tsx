"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

import {
  disconnectDevices,
  listDevices,
  type DevicesFailure,
} from "@/lib/auth/client";
import { deviceName } from "@/lib/auth/device-name";
import type { Device, DisconnectRequest } from "@/lib/auth/protocol";
import { getLocalDb } from "@/lib/local-db/db";
import { applyRefusal, signOutDevice } from "@/lib/local-db/device";
import { useDeviceState } from "@/lib/local-db/use-device-state";
import { sendPendingChanges } from "@/lib/sync/instance";

import { ConfirmButton } from "./confirm-button";
import { BUTTON, PAGE } from "./styles";

/**
 * The account: its address, its connected devices, signing out. Behind the
 * gate, which leaves for the sign-in page as soon as the device locks. Plain
 * on purpose: its design comes with the mockups of ticket #4.
 */
export function AccountScreen() {
  const state = useDeviceState();
  const [isSigningOut, setIsSigningOut] = useState(false);
  if (state?.lock !== "open") return null;
  return (
    <main className={PAGE}>
      <Link href="/">Retour</Link>
      <h1 className="text-2xl font-semibold">Compte</h1>
      <p className="wrap-anywhere">Vous êtes connecté avec {state.email}.</p>
      <ConnectedDevices signInId={state.signInId} />
      <ConfirmButton
        label="Se déconnecter"
        question="Se déconnecter efface les todos de cet appareil. Ils restent sur le serveur, sauf les modifications pas encore synchronisées, qui seront perdues."
        confirmLabel="Se déconnecter et effacer"
        disabled={isSigningOut}
        onConfirm={() => {
          setIsSigningOut(true);
          void sendPendingChanges().then(() => signOutDevice(getLocalDb()));
        }}
      />
      <p role="status">
        {isSigningOut ? "Envoi des dernières modifications…" : null}
      </p>
    </main>
  );
}

/**
 * The list comes from the server and is never kept on the device: an old copy
 * could show as connected a device that no longer is.
 */
function ConnectedDevices({ signInId }: { signInId: string }) {
  const [devices, setDevices] = useState<Device[] | "loading" | "unavailable">(
    "loading",
  );
  const [isBusy, setIsBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  /** A session that is over locks or empties this device, and the page goes. */
  const handleRefusal = useCallback(
    async (failure: DevicesFailure) => {
      if (failure.reason === "refused") {
        await applyRefusal(getLocalDb(), signInId, failure);
      }
    },
    [signInId],
  );

  const load = useCallback(async () => {
    const result = await listDevices();
    if (!result.ok) await handleRefusal(result);
    setDevices(result.ok ? result.devices : "unavailable");
  }, [handleRefusal]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- set once the server has answered
    void load();
    window.addEventListener("online", load);
    return () => window.removeEventListener("online", load);
  }, [load]);

  async function disconnect(request: DisconnectRequest) {
    setIsBusy(true);
    setMessage(null);
    const result = await disconnectDevices(request);
    if (result.ok) {
      setMessage(
        "Déconnexion faite. Les todos seront effacés à la prochaine ouverture en ligne.",
      );
      await load();
    } else {
      await handleRefusal(result);
      setMessage(
        "Déconnexion impossible pour le moment. Vérifiez votre connexion, puis réessayez.",
      );
    }
    setIsBusy(false);
  }

  return (
    <section
      aria-labelledby="connected-devices"
      className="flex flex-col gap-3"
    >
      <h2 id="connected-devices" className="text-lg font-semibold">
        Appareils connectés
      </h2>
      <p role="status">
        {devices === "loading" ? "Chargement de vos appareils…" : message}
      </p>
      {devices === "unavailable" ? (
        <>
          <p role="alert">
            Liste indisponible pour le moment. Vérifiez votre connexion, puis
            réessayez.
          </p>
          <button type="button" className={BUTTON} onClick={() => void load()}>
            Réessayer
          </button>
        </>
      ) : null}
      {Array.isArray(devices) ? (
        <>
          <ul
            aria-labelledby="connected-devices"
            className="flex flex-col gap-3"
          >
            {devices.map((device) => (
              <li key={device.id} className="flex flex-col gap-1">
                <strong>{deviceName(device)}</strong>
                <span>
                  Connecté le {DAY.format(new Date(device.connectedAt))},{" "}
                  {device.isCurrent
                    ? "cet appareil"
                    : `utilisé le ${MOMENT.format(new Date(device.lastSeenAt))}`}
                </span>
                {device.isCurrent ? null : (
                  <ConfirmButton
                    label={`Déconnecter ${deviceName(device)}`}
                    question={`Déconnecter ${deviceName(device)} ? ${WIPED}`}
                    confirmLabel="Déconnecter"
                    disabled={isBusy}
                    onConfirm={() => void disconnect({ id: device.id })}
                  />
                )}
              </li>
            ))}
          </ul>
          {devices.length > 2 ? (
            <ConfirmButton
              label="Déconnecter tous les autres appareils"
              question={`Déconnecter tous les autres appareils ? Leurs todos seront effacés à leur prochaine ouverture en ligne, avec leurs modifications pas encore synchronisées.`}
              confirmLabel="Tout déconnecter"
              disabled={isBusy}
              onConfirm={() => void disconnect({ others: true })}
            />
          ) : null}
        </>
      ) : null}
    </section>
  );
}

const WIPED =
  "Ses todos seront effacés à sa prochaine ouverture en ligne, avec ses modifications pas encore synchronisées.";

const DAY = new Intl.DateTimeFormat("fr-FR", { dateStyle: "long" });
const MOMENT = new Intl.DateTimeFormat("fr-FR", {
  dateStyle: "long",
  timeStyle: "short",
});
