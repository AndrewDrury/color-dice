/** Game-socket lifecycle for the game screen: connect, feed the store, expose `send`. */
import type { ClientMessage, ErrorMessage } from "@cd/protocol";
import { useEffect, useRef } from "preact/hooks";
import { resetChat, routeChat, routeChatError } from "../chat/store";
import { t } from "../i18n";
import { forgetRoom, toastSessionEnded } from "../roomEnd";
import { navigate } from "../router";
import { getSession } from "../session";
import { applyRematch, applyView, clearView, getState, setStatus, showToast } from "../store";
import { checkForUpdateNow } from "../update";
import { type EndReason, GameSocket } from "../ws";

export interface GameConnection {
  send: (msg: ClientMessage) => boolean;
  /** True until the next view has been consumed: first load or after a reconnect. */
  resyncNext: { current: boolean };
}

export function useGameSocket(code: string, onError: (e: ErrorMessage) => void): GameConnection {
  const socket = useRef<GameSocket | null>(null);
  const resyncNext = useRef(true);
  const errRef = useRef(onError);
  errRef.current = onError;
  const conn = useRef<GameConnection>({
    send: (msg) => socket.current?.send(msg) ?? false,
    resyncNext,
  });

  useEffect(() => {
    const session = getSession(code);
    let done = false;
    const exitHome = (toast: string | null) => {
      if (done) return;
      done = true;
      forgetRoom(code);
      clearView();
      navigate("home");
      if (toast) showToast(toast);
    };
    const exitEnded = () => {
      if (done) return;
      exitHome(null);
      if (session) void toastSessionEnded(code, session.token);
    };
    if (!session) {
      exitHome(null);
      return;
    }
    if (getState().view?.code !== code) clearView();
    const s = new GameSocket();
    socket.current = s;
    const offMsg = s.onMessage((msg) => {
      if (msg.type === "view") applyView(msg);
      else if (msg.type === "rematchOffer") {
        applyRematch(msg.offer);
        const { to } = msg;
        if (to) void import("../switchGame").then((m) => m.followSwitch(to));
      } else if (routeChat(msg) || routeChatError(msg)) return;
      else if (msg.type === "error") {
        // Unknown/invalid command can mean this tab is running an older build.
        if (msg.code === "E_INVALID_COMMAND" || msg.code === "E_NOT_IMPLEMENTED")
          checkForUpdateNow();
        errRef.current(msg);
      } else if (msg.type === "kicked") exitHome(t("toast.kicked"));
      else if (msg.type === "sessionEnded") exitEnded();
    });
    const offStatus = s.onStatus((status, reason?: EndReason) => {
      if (done) return;
      setStatus(status);
      if (status === "reconnecting" || status === "connecting") resyncNext.current = true;
      if (reason === "kicked") exitHome(t("toast.kicked"));
      else if (reason === "sessionEnded" || reason === "notAuthed") exitEnded();
    });
    s.connect(code, session.token);
    return () => {
      done = true;
      resetChat();
      offMsg();
      offStatus();
      s.close();
      socket.current = null;
    };
  }, [code]);

  return conn.current;
}
