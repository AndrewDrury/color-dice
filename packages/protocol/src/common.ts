import { COLORS, type Color } from "@cd/engine";
import { z } from "zod";
import {
  CODE_ALPHABET,
  CODE_LENGTH,
  INVITE_KEY_LENGTH,
  NAME_RAW_MAX,
  PASSWORD_MAX,
  PASSWORD_MIN,
  PLAYER_NAME_MAX,
  PLAYER_NAME_MIN,
  ROOM_NAME_MAX,
  ROOM_NAME_MIN,
  SEAT_ID_LENGTH,
  TOKEN_LENGTH,
} from "./limits";
import { cleanName } from "./names";

/** Shared field schemas used by both HTTP and WebSocket messages. */

export const ColorSchema = z.enum(COLORS as [Color, ...Color[]]);

export const GameCodeSchema = z
  .string()
  .regex(new RegExp(`^[${CODE_ALPHABET}]{${CODE_LENGTH}}$`), "invalid game code");

export const SeatIdSchema = z
  .string()
  .regex(new RegExp(`^[A-Za-z0-9_-]{${SEAT_ID_LENGTH}}$`), "invalid seat id");

export const TokenSchema = z
  .string()
  .regex(new RegExp(`^[A-Za-z0-9_-]{${TOKEN_LENGTH}}$`), "invalid token");

/** Passwords are compared byte-for-byte, so they are never cleaned or trimmed. */
export const PasswordSchema = z.string().min(PASSWORD_MIN).max(PASSWORD_MAX);

function cleanedName(min: number, max: number) {
  return z.string().max(NAME_RAW_MAX).transform(cleanName).pipe(z.string().min(min).max(max));
}

/** Player name: cleaned with `cleanName`, then 1–30 chars. Output is the cleaned value. */
export const PlayerNameSchema = cleanedName(PLAYER_NAME_MIN, PLAYER_NAME_MAX);
/** Invite key (K2.1): base64url, 43 chars. Travels only in the URL fragment and message bodies. */
export const InviteKeySchema = z
  .string()
  .regex(new RegExp(`^[A-Za-z0-9_-]{${INVITE_KEY_LENGTH}}$`), "invalid invite");

/** Another game of the site and the room opened there, for a rematch that changes games. */
export const SwitchToSchema = z
  .object({
    game: z.string().regex(/^[a-z0-9-]{1,40}$/),
    code: GameCodeSchema,
    invite: InviteKeySchema,
  })
  .strict();
export type SwitchTo = z.infer<typeof SwitchToSchema>;

/** Room name: cleaned with `cleanName`, then 3–50 chars. Output is the cleaned value. */
export const RoomNameSchema = cleanedName(ROOM_NAME_MIN, ROOM_NAME_MAX);

export const MaxPlayersSchema = z.literal([2, 3, 4, 5]);
export type MaxPlayers = z.infer<typeof MaxPlayersSchema>;

export const CpuCountSchema = z.number().int().min(0).max(4);
export type CpuCount = z.infer<typeof CpuCountSchema>;

export const CpuPolicySchema = z.literal("balanced");
export type CpuPolicy = z.infer<typeof CpuPolicySchema>;

export const RoomStatusSchema = z.enum(["lobby", "playing", "finished"]);
export type RoomStatus = z.infer<typeof RoomStatusSchema>;
