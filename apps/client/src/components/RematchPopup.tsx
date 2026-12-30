import type { ClientMessage, RematchOffer, ViewMessage } from "@cd/protocol";
import { useEffect, useRef } from "preact/hooks";
import { useModalTrap } from "../fx/modal";
import { t } from "../i18n";
import { otherGame } from "../switchGame";
import { Avatar } from "./Avatar";
import { Button } from "./Button";
import { EditSelf } from "./EditSelf";
import { SwitchGame } from "./SwitchGame";

export function RematchPopup({
  view,
  offer,
  send,
}: {
  view: ViewMessage;
  offer: RematchOffer;
  send: (msg: ClientMessage) => boolean;
}) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const requester = view.seats.find((s) => s.seatId === offer.fromSeatId);
  const game = offer.to && otherGame(offer.to.game);
  const mine = offer.fromSeatId === view.you.seatId;
  const waiting = view.seats
    .filter((s) => s.kind === "human" && s.left !== true)
    .filter((s) => s.seatId !== offer.fromSeatId && !offer.accepted.includes(s.seatId))
    .map((s) => s.name);
  useModalTrap(
    dialogRef,
    () =>
      document.querySelector<HTMLElement>(".rematch-popup-actions button, .rematch-popup button") ??
      document.querySelector<HTMLElement>(".rv-actions .btn, .rv-actions button") ??
      document.querySelector<HTMLElement>(
        ".g-over-actions:not([hidden]) .btn, .g-over-actions:not([hidden]) button",
      ),
  );
  useEffect(() => {
    dialogRef.current?.focus();
  }, [offer.fromSeatId]);
  return (
    <div class="rematch-popup-backdrop" role="presentation">
      <div
        ref={dialogRef}
        class="rematch-popup"
        role="dialog"
        aria-modal="true"
        aria-label={t("over.rematch")}
        tabIndex={-1}
      >
        <Avatar
          profile={requester?.profile ?? offer.fromProfile}
          size={72}
          class="rematch-avatar"
        />
        <h2>{game?.name ?? t("over.rematch")}</h2>
        <p>
          {mine
            ? t("rematch.waiting", { names: waiting.join(", ") })
            : t(offer.to ? "switch.request" : "rematch.request", {
                name: requester?.name ?? offer.fromName,
                game: game?.name ?? offer.to?.game ?? "",
              })}
        </p>
        <EditSelf view={view} send={send} />
        <SwitchGame view={view} offer={offer} send={send} />
        <div class="rematch-popup-foot">
          {mine ? (
            <Button variant="default" onClick={() => send({ type: "rematchDecline" })}>
              {t("common.cancel")}
            </Button>
          ) : (
            <div class="rematch-popup-actions">
              <Button
                variant="primary"
                disabled={!!offer.to && !game}
                onClick={() => send({ type: "rematchAccept" })}
              >
                {t(offer.to ? "switch.accept" : "rematch.accept")}
              </Button>
              <Button onClick={() => send({ type: "rematchDecline" })}>
                {t("rematch.decline")}
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
