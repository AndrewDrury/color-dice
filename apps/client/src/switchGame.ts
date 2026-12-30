/**
 * Move a whole table to another game of the site. The proposer opens a room there first; the
 * rematch offer carries its invite, and once everyone has accepted every client follows it.
 * All games share one origin, so the proposer's new seat is saved straight into the other game's
 * sessions, and the name and avatar come along through the shared player record (remembered.ts).
 */
import {
  type ClientMessage,
  CreateGameResSchema,
  type SwitchTo,
  type ViewMessage,
} from "@cd/protocol";
import { getSession } from "./session";

export interface OtherGame {
  id: string;
  name: string;
  /** Path of the game on this site, e.g. "/double-trouble/". */
  url: string;
  /** Its API origin. */
  server: string;
  /** Its localStorage key for seats. */
  sessions: string;
  min: number;
  max: number;
}

/** sessionStorage: the room to enter without asking, set just before following an accepted offer. */
export const AUTO_JOIN_KEY = "games:autojoin";

function parseGames(raw: string | undefined): OtherGame[] {
  try {
    return raw ? (JSON.parse(raw) as OtherGame[]) : [];
  } catch {
    return [];
  }
}

/** The site's other games, from the build (`VITE_OTHER_GAMES`, written by the lobby repo). */
let games = parseGames(import.meta.env.VITE_OTHER_GAMES);
export const otherGames = (): OtherGame[] => games;
export const otherGame = (id: string): OtherGame | undefined => games.find((g) => g.id === id);

const seated = (view: ViewMessage) => view.seats.filter((s) => !s.left);

/** People at this table; CPU players only fill what is left. */
export function fits(game: OtherGame, view: ViewMessage): boolean {
  return seated(view).filter((s) => s.kind !== "cpu").length <= game.max;
}

/** Opens a room in `game` and proposes it to the table. False when the offer was not sent. */
export async function proposeSwitch(
  game: OtherGame,
  view: ViewMessage,
  send: (m: ClientMessage) => boolean,
): Promise<boolean> {
  const mine = view.seats.find((s) => s.seatId === view.you.seatId);
  if (!mine) return false;
  const people = seated(view).filter((s) => s.kind !== "cpu").length;
  const maxPlayers = Math.min(game.max, Math.max(game.min, seated(view).length));
  const cpuCount = Math.min(seated(view).length - people, maxPlayers - people);
  const res = await fetch(`${game.server}/api/games`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      roomName: view.room.name,
      name: mine.name,
      // Nobody types it: the others come in through the invite.
      password: crypto.randomUUID().slice(0, 18),
      maxPlayers,
      listed: false,
      cpuCount,
      ...(mine.profile ? { profile: mine.profile } : {}),
    }),
  });
  const room = CreateGameResSchema.safeParse(await res.json());
  if (!res.ok || !room.success) return false;
  const { code, token, seatId, inviteKey } = room.data;
  const seats = JSON.parse(localStorage.getItem(game.sessions) ?? "{}") as object;
  const seat = { token, seatId, name: mine.name, roomName: view.room.name };
  localStorage.setItem(game.sessions, JSON.stringify({ ...seats, [code]: seat }));
  return send({ type: "rematchRequest", to: { game: game.id, code, invite: inviteKey } });
}

/** Everyone accepted: go to the new room. Unknown games are ignored. */
export function followSwitch(to: SwitchTo, go = (url: string) => location.assign(url)): void {
  const game = otherGame(to.game);
  if (!game) return;
  try {
    sessionStorage.setItem(AUTO_JOIN_KEY, to.code);
  } catch {
    // No storage: the invite screen asks for one more tap.
  }
  go(`${game.url}#/join/${to.code}/${to.invite}`);
}

/** True once for the room this tab was just sent to. */
export function takeAutoJoin(code: string): boolean {
  try {
    if (sessionStorage.getItem(AUTO_JOIN_KEY) !== code) return false;
    sessionStorage.removeItem(AUTO_JOIN_KEY);
    return !getSession(code);
  } catch {
    return false;
  }
}

/** Tests: replace the list of other games. */
export function _setOtherGamesForTests(list: OtherGame[]): void {
  games = list;
}
