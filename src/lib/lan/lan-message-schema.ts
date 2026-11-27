import { z } from 'zod';

export const LAN_PROTOCOL_VERSION = 1;
export const MAX_LAN_MESSAGE_BYTES = 16 * 1024;

const squareSchema = z.string().regex(/^[a-h][1-8]$/);
const colorSchema = z.enum(['w', 'b']);
const timeControlSchema = z.enum(['10m', '5m', '3m', '15_10', 'unlimited']);

export const lanPlayerNameSchema = z
  .string()
  .trim()
  .min(1)
  .max(20)
  .regex(/^[\p{L}\p{M}\p{N}\s._-]+$/u);

const baseEnvelope = z.object({
  v: z.literal(LAN_PROTOCOL_VERSION),
  seq: z.number().int().nonnegative(),
  ts: z.number().int().nonnegative(),
});

export const lanMessageSchema = z.discriminatedUnion('type', [
  baseEnvelope.extend({
    type: z.literal('handshake'),
    playerName: lanPlayerNameSchema,
    role: z.enum(['host', 'guest']),
  }),
  baseEnvelope.extend({
    type: z.literal('game_start'),
    hostName: lanPlayerNameSchema,
    guestName: lanPlayerNameSchema,
    hostColor: colorSchema,
    timeControlId: timeControlSchema,
    initialFen: z.string().max(120),
    whiteMs: z.number().int().nonnegative().nullable(),
    blackMs: z.number().int().nonnegative().nullable(),
  }),
  baseEnvelope.extend({
    type: z.literal('move'),
    ply: z.number().int().positive(),
    from: squareSchema,
    to: squareSchema,
    promotion: z.enum(['q', 'r', 'b', 'n']).optional(),
    san: z.string().max(16),
    fenAfter: z.string().max(120),
    whiteMs: z.number().int().nonnegative().nullable(),
    blackMs: z.number().int().nonnegative().nullable(),
  }),
  baseEnvelope.extend({
    type: z.literal('clock_sync'),
    whiteMs: z.number().int().nonnegative().nullable(),
    blackMs: z.number().int().nonnegative().nullable(),
    activeColor: colorSchema,
    paused: z.boolean(),
  }),
  baseEnvelope.extend({
    type: z.literal('draw_offer'),
    fromColor: colorSchema,
  }),
  baseEnvelope.extend({
    type: z.literal('draw_response'),
    accepted: z.boolean(),
  }),
  baseEnvelope.extend({
    type: z.literal('resign'),
    fromColor: colorSchema,
  }),
  baseEnvelope.extend({
    type: z.literal('rematch_request'),
    fromColor: colorSchema,
  }),
  baseEnvelope.extend({
    type: z.literal('rematch_response'),
    accepted: z.boolean(),
  }),
  baseEnvelope.extend({
    type: z.literal('game_end'),
    result: z.enum(['1-0', '0-1', '1/2-1/2']),
    reason: z.enum([
      'checkmate',
      'stalemate',
      'resignation',
      'timeout',
      'draw_agreement',
      'insufficient_material',
      'threefold_repetition',
      'fifty_move_rule',
      'aborted',
      'disconnect',
    ]),
  }),
  baseEnvelope.extend({
    type: z.literal('heartbeat'),
    pingId: z.string().max(32),
  }),
  baseEnvelope.extend({
    type: z.literal('reconnect_state'),
    fen: z.string().max(120),
    moves: z
      .array(
        z.object({
          ply: z.number().int().positive(),
          san: z.string().max(16),
          from: squareSchema,
          to: squareSchema,
          color: colorSchema,
          piece: z.string().max(2),
          captured: z.string().max(2).optional(),
          promotion: z.string().max(2).optional(),
          fenAfter: z.string().max(120),
          timestamp: z.number().nonnegative(),
        })
      )
      .max(600),
    whiteMs: z.number().int().nonnegative().nullable(),
    blackMs: z.number().int().nonnegative().nullable(),
  }),
  baseEnvelope.extend({
    type: z.literal('chat_message'),
    id: z.string().min(1).max(64),
    senderName: lanPlayerNameSchema,
    senderColor: colorSchema,
    text: z.string().trim().min(1).max(240),
  }),
  baseEnvelope.extend({
    type: z.literal('emoji_reaction'),
    id: z.string().min(1).max(64),
    senderName: lanPlayerNameSchema,
    senderColor: colorSchema,
    reactionId: z.string().min(1).max(32),
    emoji: z.string().min(1).max(16),
    text: z.string().trim().min(1).max(64),
  }),
  baseEnvelope.extend({
    type: z.literal('error'),
    code: z.string().max(48),
    message: z.string().max(160),
  }),
]);

export type LanMessage = z.infer<typeof lanMessageSchema>;

export function parseLanMessage(raw: string):
  | { ok: true; message: LanMessage }
  | { ok: false; reason: string } {
  if (typeof raw !== 'string') {
    return { ok: false, reason: 'Non-string payload' };
  }
  if (raw.length > MAX_LAN_MESSAGE_BYTES) {
    return { ok: false, reason: 'Payload exceeds max allowed size' };
  }
  try {
    const parsedJson: unknown = JSON.parse(raw);
    const result = lanMessageSchema.safeParse(parsedJson);
    if (!result.success) {
      return { ok: false, reason: 'Schema validation failed' };
    }
    return { ok: true, message: result.data };
  } catch {
    return { ok: false, reason: 'Invalid JSON' };
  }
}
