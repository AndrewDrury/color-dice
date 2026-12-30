import type { ClientMessage, RematchOffer, ViewMessage } from "@cd/protocol";
import { useState } from "preact/hooks";
import { t, useT } from "../i18n";
import { showToast } from "../store";
import { fits, otherGames, proposeSwitch } from "../switchGame";
import { Button } from "./Button";

/** "Play <other game> instead": proposes it to the table, replacing the offer that is up. */
export function SwitchGame({
  view,
  offer = null,
  send,
}: {
  view: ViewMessage;
  offer?: RematchOffer | null;
  send: (m: ClientMessage) => boolean;
}) {
  useT();
  const [busy, setBusy] = useState(false);
  const games = otherGames().filter((g) => g.id !== offer?.to?.game);
  if (games.length === 0 && !offer?.to) return null;
  /** Withdraws the offer that is up only once the new one is ready to go out. */
  const replace = (msg: ClientMessage) => {
    if (offer) send({ type: "rematchDecline" });
    return send(msg);
  };
  const propose = async (make: () => boolean | Promise<boolean>) => {
    setBusy(true);
    const ok = await Promise.resolve()
      .then(make)
      .catch(() => false);
    if (!ok) showToast(t("switch.failed"), "error");
    setBusy(false);
  };
  return (
    <div class="switch-game">
      {offer?.to ? (
        <Button busy={busy} onClick={() => propose(() => replace({ type: "rematchRequest" }))}>
          {t("switch.stay")}
        </Button>
      ) : null}
      {games.map((g) => (
        <Button
          key={g.id}
          busy={busy}
          disabled={!fits(g, view)}
          onClick={() => propose(() => proposeSwitch(g, view, replace))}
        >
          {fits(g, view)
            ? t("switch.to", { game: g.name })
            : t("switch.tooMany", { game: g.name, max: g.max })}
        </Button>
      ))}
    </div>
  );
}
