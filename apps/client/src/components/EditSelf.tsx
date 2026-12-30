/**
 * Change your own name and avatar between games: in the waiting room, on the results and in the
 * rematch popup. Changes are sent as they are made and remembered for the next game.
 */
import {
  type ClientMessage,
  PLAYER_NAME_MAX,
  PlayerNameSchema,
  type Profile,
  type ViewMessage,
} from "@cd/protocol";
import { useEffect, useRef, useState } from "preact/hooks";
import { t, useT } from "../i18n";
import { rememberName, rememberProfile } from "../remembered";
import { getSession, saveSession } from "../session";
import { Field } from "./Field";
import { ProfileField } from "./ProfileField";

type Props = { view: ViewMessage; send: (m: ClientMessage) => boolean };

/** Typing pause before a new name is sent. */
export const NAME_SEND_MS = 350;

export function EditSelfFields({ view, send }: Props) {
  useT();
  const mine = view.seats.find((s) => s.seatId === view.you.seatId);
  const [name, setName] = useState(mine?.name ?? "");
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  if (!mine?.profile) return null;
  const others = view.seats.filter((s) => s !== mine && !s.left);
  const problem = (raw: string): string | undefined => {
    const parsed = PlayerNameSchema.safeParse(raw);
    if (!parsed.success) return t("field.name", { max: PLAYER_NAME_MAX });
    const lower = parsed.data.toLowerCase();
    // The server compares with every seat, including ones that left.
    if (view.seats.some((s) => s !== mine && s.name.toLowerCase() === lower))
      return t("err.E_NAME_TAKEN");
    return undefined;
  };
  const commit = (raw: string) => {
    clearTimeout(timer.current);
    if (problem(raw)) return;
    const next = PlayerNameSchema.parse(raw);
    if (next === mine.name) return;
    if (!send({ type: "profile", profile: mine.profile as Profile, name: next })) return;
    rememberName(next);
    const session = getSession(view.code);
    if (session) saveSession(view.code, { ...session, name: next });
  };
  return (
    <ProfileField
      value={mine.profile}
      taken={others.map((s) => s.profile?.color ?? "")}
      onChange={(profile) => {
        if (send({ type: "profile", profile })) rememberProfile(profile);
      }}
    >
      {/* biome-ignore lint/a11y/noStaticElementInteractions: only listens for focus leaving the field */}
      <div onFocusOut={() => commit(name)}>
        <Field
          label={t("field.yourName")}
          name="name"
          value={name}
          onValue={(v) => {
            setName(v);
            clearTimeout(timer.current);
            timer.current = setTimeout(() => commit(v), NAME_SEND_MS);
          }}
          error={problem(name)}
          maxLength={PLAYER_NAME_MAX}
          autocomplete="nickname"
          enterkeyhint="done"
        />
      </div>
    </ProfileField>
  );
}

/** A button that unfolds the fields in place. */
export function EditSelf(props: Props) {
  useT();
  const [open, setOpen] = useState(false);
  return (
    <div class="edit-self">
      <button type="button" class="btn" aria-expanded={open} onClick={() => setOpen(!open)}>
        {t(open ? "profile.editDone" : "profile.edit")}
      </button>
      {open ? <EditSelfFields {...props} /> : null}
    </div>
  );
}
