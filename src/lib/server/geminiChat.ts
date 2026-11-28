import { GoogleGenAI, type Content } from '@google/genai';
import { getCoachRoleConfig, type CoachRoleId } from '../chat/chatRoles';

export interface ChatTurnInput {
  role: 'user' | 'model';
  text: string;
}

export interface SendCoachChatParams {
  roleId: CoachRoleId;
  language: 'bn' | 'en';
  history: ChatTurnInput[];
  message: string;
  playerName?: string;
}

export interface SendCoachChatResult {
  reply: string;
  model: string;
  roleId: CoachRoleId;
}

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    const err = new Error('GEMINI_API_KEY_MISSING');
    err.name = 'GeminiConfigError';
    throw err;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function normalizeHistory(rawHistory: ChatTurnInput[]): Content[] {
  const normalized: Content[] = [];
  for (const turn of rawHistory.slice(-16)) {
    const trimmed = turn.text.trim();
    if (!trimmed) continue;
    const prev = normalized[normalized.length - 1];
    if (prev && prev.role === turn.role) {
      // Merge consecutive same-role entries so history strictly alternates user/model
      prev.parts = [{ text: `${prev.parts?.[0]?.text ?? ''}\n${trimmed}` }];
    } else {
      normalized.push({
        role: turn.role,
        parts: [{ text: trimmed }],
      });
    }
  }
  // Gemini chat history should start with 'user' and end with 'model' before sendMessage
  while (normalized.length > 0 && normalized[0].role !== 'user') {
    normalized.shift();
  }
  while (normalized.length > 0 && normalized[normalized.length - 1].role !== 'model') {
    normalized.pop();
  }
  return normalized;
}

function isRetryableError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  if (
    msg.includes('GEMINI_API_KEY_MISSING') ||
    msg.includes('API_KEY_INVALID') ||
    msg.includes('PERMISSION_DENIED') ||
    msg.includes('NOT_FOUND') ||
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('400') ||
    msg.includes('403') ||
    msg.includes('404') ||
    msg.includes('429')
  ) {
    return false;
  }
  return true;
}

export async function sendCoachChatMessage(
  params: SendCoachChatParams
): Promise<SendCoachChatResult> {
  const ai = getAiClient();
  const roleCfg = getCoachRoleConfig(params.roleId);

  const cleanName = params.playerName?.trim().slice(0, 60);
  const playerContext = cleanName
    ? `\nThe player you are coaching is named "${cleanName}". Greet or address them warmly when appropriate.`
    : '';
  const systemInstruction = `${roleCfg.systemInstruction}\nPreferred UI language context: ${
    params.language === 'bn' ? 'Bengali (বাংলা) unless user writes in English' : 'English'
  }.${playerContext}`;

  const formattedHistory = normalizeHistory(params.history);

  let lastErr: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const chat = ai.chats.create({
        model: roleCfg.model,
        history: formattedHistory,
        config: {
          systemInstruction,
        },
      });

      const response = await chat.sendMessage({
        message: params.message,
      });

      const replyText = (response.text ?? '').trim();
      if (!replyText) {
        throw new Error('EMPTY_MODEL_RESPONSE');
      }

      return {
        reply: replyText,
        model: roleCfg.model,
        roleId: roleCfg.id,
      };
    } catch (err) {
      lastErr = err;
      if (!isRetryableError(err) || attempt === 2) {
        throw err;
      }
      await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
    }
  }

  throw lastErr instanceof Error ? lastErr : new Error('UPSTREAM_ERROR');
}
