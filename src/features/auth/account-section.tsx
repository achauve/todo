"use client";

import { Laptop, Smartphone, Tablet } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

import { ConfirmDialog } from "@/components/panel";
import { SettingsSection, SETTING } from "@/components/settings-section";
import { Button } from "@/components/ui/button";
import { useUndo } from "@/components/undo";
import {
  disconnectDevices,
  listDevices,
  type DevicesFailure,
} from "@/lib/auth/client";
import { deviceName } from "@/lib/auth/device-name";
import type { Device, DisconnectRequest } from "@/lib/auth/protocol";
import { addDays } from "@/lib/dates/civil-date";
import { formatDay } from "@/lib/dates/format";
import { localToday, useToday } from "@/lib/dates/use-today";
import { getLocalDb } from "@/lib/local-db/db";
import { applyRefusal, signOutDevice } from "@/lib/local-db/device";
import { countPendingGestures } from "@/lib/local-db/mutations";
import { useDeviceState } from "@/lib/local-db/use-device-state";
import type { CivilDate } from "@/lib/model/civil-date";
import { sendPendingChanges } from "@/lib/sync/instance";

import { ConfirmButton } from "./confirm-button";

const NOTE = "text-sm text-muted-foreground";

/**
 * The account: its address, signing out, its connected devices. Behind the
 * gate, which leaves for the sign-in page as soon as the device locks.
 */
export function AccountSection() {
  const state = useDeviceState();
  if (state?.lock !== "open") return null;
  return (
    <>
      <SettingsSection title="Compte">
        <div className={SETTING}>
          <div className="min-w-0 flex-1 wrap-anywhere">
            <p className="font-medium">{state.email}</p>
            <p className={NOTE}>Connecté sur cet appareil</p>
          </div>
          <SignOut />
        </div>
      </SettingsSection>
      <ConnectedDevices signInId={state.signInId} />
    </>
  );
}

/**
 * Signing out empties the device: what still waits is sent first. When it
 * cannot leave, the question says how much would be lost.
 */
function SignOut() {
  const [isSending, setIsSending] = useState(false);
  /** The changes that the question speaks of; null when it is not asked. */
  const [unsent, setUnsent] = useState<number | null>(null);
  const opener = useRef<HTMLButtonElement>(null);

  async function ask() {
    const db = getLocalDb();
    if ((await countPendingGestures(db)) > 0) {
      setIsSending(true);
      await sendPendingChanges();
      setIsSending(false);
    }
    setUnsent(await countPendingGestures(db));
  }

  async function confirm(accepted: number) {
    setUnsent(null);
    const db = getLocalDb();
    // Made since, in another tab: nobody has agreed to lose it.
    if ((await countPendingGestures(db)) > accepted) await ask();
    else await signOutDevice(db);
  }

  const many = unsent !== null && unsent > 1;
  return (
    <>
      <Button
        ref={opener}
        variant="outline"
        aria-haspopup="dialog"
        aria-disabled={isSending}
        onClick={() => {
          if (!isSending) void ask();
        }}
      >
        {isSending ? "Envoi…" : "Se déconnecter"}
      </Button>
      {unsent === null ? null : (
        <ConfirmDialog
          title={
            unsent === 0
              ? "Se déconnecter ?"
              : `Se déconnecter et perdre ${unsent} ${many ? "modifications" : "modification"} ?`
          }
          text={
            unsent === 0
              ? "Les todos seront effacés de cet appareil. Ils restent sur le serveur et reviendront à la prochaine connexion."
              : `${many ? "Elles n’ont" : "Elle n’a"} pas encore été ${many ? "envoyées" : "envoyée"}${navigator.onLine ? "" : ", car cet appareil est hors ligne"}. Pour ${many ? "les" : "la"} garder, ${navigator.onLine ? "réessayez dans un moment" : "attendez le retour du réseau"}.`
          }
          action="Se déconnecter"
          isDestructive
          opener={opener}
          onClose={() => setUnsent(null)}
          onConfirm={() => void confirm(unsent)}
        />
      )}
    </>
  );
}

/**
 * The list comes from the server and is never kept on the device: an old copy
 * could show as connected a device that no longer is.
 */
function ConnectedDevices({ signInId }: { signInId: string }) {
  const { showUndo } = useUndo();
  const today = useToday();
  const [devices, setDevices] = useState<Device[] | "loading" | "unavailable">(
    "loading",
  );
  const [isBusy, setIsBusy] = useState(false);
  const [hasFailed, setHasFailed] = useState(false);
  const list = useRef<HTMLUListElement>(null);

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

  async function disconnect(request: DisconnectRequest, done: string) {
    setIsBusy(true);
    setHasFailed(false);
    const result = await disconnectDevices(request);
    if (result.ok) {
      showUndo({ text: done });
      // The button goes with its device: the focus stays in the list.
      list.current?.focus();
      await load();
    } else {
      await handleRefusal(result);
      setHasFailed(true);
    }
    setIsBusy(false);
  }

  return (
    <SettingsSection
      title="Appareils connectés"
      className="wide:col-start-2 wide:row-span-4 wide:row-start-1"
    >
      {devices === "loading" ? (
        <p role="status" className={NOTE}>
          Chargement de vos appareils…
        </p>
      ) : devices === "unavailable" ? (
        <>
          <p role="alert" className={NOTE}>
            Liste indisponible pour le moment. Vérifiez votre connexion, puis
            réessayez.
          </p>
          <Button
            variant="outline"
            className="mt-2"
            onClick={() => void load()}
          >
            Réessayer
          </Button>
        </>
      ) : (
        <>
          <ul
            ref={list}
            tabIndex={-1}
            aria-label="Appareils connectés"
            className="outline-none"
          >
            {devices.map((device) => {
              const name = deviceName(device);
              return (
                <li key={device.id} className={SETTING}>
                  <DeviceIcon system={device.system} />
                  <div className="min-w-0 flex-1 wrap-anywhere">
                    <p className="font-medium">{name}</p>
                    <p className={NOTE}>
                      {device.isCurrent
                        ? "Cet appareil"
                        : `Utilisé ${writeMoment(device.lastSeenAt, today)}`}
                      . Connecté le{" "}
                      {formatDay(dayOf(device.connectedAt), today, "date")}
                    </p>
                  </div>
                  {device.isCurrent ? null : (
                    <ConfirmButton
                      aria-label={`Déconnecter ${name}`}
                      title={`Déconnecter ${name} ?`}
                      text="Ses todos seront effacés à sa prochaine ouverture en ligne, avec ses modifications pas encore synchronisées."
                      action="Déconnecter"
                      disabled={isBusy}
                      onConfirm={() =>
                        void disconnect(
                          { id: device.id },
                          `${name} est déconnecté`,
                        )
                      }
                    >
                      Déconnecter
                    </ConfirmButton>
                  )}
                </li>
              );
            })}
          </ul>
          {hasFailed ? (
            <p role="alert" className="mt-2 text-sm text-destructive">
              Déconnexion impossible pour le moment. Vérifiez votre connexion,
              puis réessayez.
            </p>
          ) : null}
          {devices.length === 1 ? (
            <p className={`${NOTE} mt-2`}>
              Aucun autre appareil n’est connecté.
            </p>
          ) : null}
          {devices.length > 2 ? (
            <ConfirmButton
              variant="ghost"
              className="mt-2 -ml-3.5"
              title={`Déconnecter les ${devices.length - 1} autres appareils ?`}
              text="Leurs todos seront effacés à leur prochaine ouverture en ligne, avec leurs modifications pas encore synchronisées."
              action="Tout déconnecter"
              disabled={isBusy}
              onConfirm={() =>
                void disconnect(
                  { others: true },
                  "Les autres appareils sont déconnectés",
                )
              }
            >
              Déconnecter tous les autres appareils
            </ConfirmButton>
          ) : null}
        </>
      )}
    </SettingsSection>
  );
}

function DeviceIcon({ system }: Pick<Device, "system">) {
  const Icon =
    system === "iphone" || system === "android"
      ? Smartphone
      : system === "ipad"
        ? Tablet
        : Laptop;
  return (
    <Icon
      aria-hidden="true"
      className="size-5 flex-none stroke-[1.75] text-muted-foreground"
    />
  );
}

const dayOf = (moment: string): CivilDate => localToday(new Date(moment));

const TIME = new Intl.DateTimeFormat("fr-FR", {
  hour: "numeric",
  minute: "2-digit",
});

/** « aujourd’hui à 9:12 », « le 18 décembre à 17:40 ». */
function writeMoment(moment: string, today: CivilDate): string {
  const day = dayOf(moment);
  const words =
    day === today
      ? "aujourd’hui"
      : day === addDays(today, -1)
        ? "hier"
        : `le ${formatDay(day, today, "date")}`;
  return `${words} à ${TIME.format(new Date(moment)).replace(/^0(?=\d)/, "")}`;
}
