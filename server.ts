import crypto from 'crypto';
import http from 'http';
import express, { type Request, type Response, type NextFunction } from 'express';
import { createServer as createViteServer } from 'vite';
import { Chess } from 'chess.js';
import Stripe from 'stripe';
import { z } from 'zod';
import { WebSocketServer, WebSocket } from 'ws';
import { getServerConfig, isStripeConfigured, isSupabaseServerConfigured } from './src/lib/server/env';
import { getCoachRoleConfig } from './src/lib/chat/chatRoles';
import { sendCoachChatMessage } from './src/lib/server/geminiChat';
import { verifyFirebaseIdToken } from './src/lib/server/firebaseTokenVerifier';
import { buildGoogleUsername } from './src/lib/auth/userProfileHelpers';
import firebaseConfig from './firebase-applet-config.json';
import type { PlayerColor } from './src/types/chess';
import {
  appendAudit,
  auditLogs,
  broadcastGameUpdate,
  broadcastInviteAccepted,
  broadcastLobbyUpdate,
  createOnlineGameRoom,
  finalizeOnlineGame,
  gameSubscribers,
  getPublicLobbySnapshot,
  hashPassword,
  inviteSubscribers,
  lobbySubscribers,
  matchmakingQueue,
  onlineGames,
  privateInvites,
  processedStripeEvents,
  reportsList,
  sanitizeUserForClient,
  sweepExpiredOnlineClocks,
  usersByEmail,
  usersById,
  usersByUsername,
  verifyPassword,
  type OnlineGameRoom,
  type ServerUser,
} from './src/lib/server/onlineStore';
import {
  applyLanMatchMove,
  cancelLanHostSession,
  createLanHostSession,
  getDiscoverableLanHostsSnapshot,
  getLanHostSessionSnapshot,
  handleLanMatchAction,
  lanHosts,
  lanMatches,
  relayLanWebRtcSignal,
  requestJoinLanHost,
  respondToLanJoinRequest,
  subscribeLanHostList,
  subscribeLanHostRoom,
  subscribeLanMatch,
  sweepExpiredLanMatchClocks,
  toDiscoverableLanHost,
  type LanSocketEvent,
} from './src/lib/server/lanStore';
import { normalizeGuestPlayerId } from './src/lib/online/onlineMatchHelpers';
import { TIME_CONTROLS } from './src/lib/chess/clock';
import { INITIAL_ELO_RATING } from './src/config/analysis';
import {
  appendChatMessageIdempotent,
  createSystemChatMessage,
  resolveReactionById,
  sanitizeMatchChatText,
  type MatchChatMessage,
} from './src/lib/chat/matchChat';
import { LESSONS_DATA } from './src/data/lessons';
import { PUZZLES_DATA } from './src/data/puzzles';
import { ACHIEVEMENTS_DATA } from './src/data/achievements';

const COOKIE_NAME = 'cb_session';
const rateBucket = new Map<string, { count: number; resetAt: number }>();

function checkRateLimit(key: string, maxRequests: number, windowMs: number): boolean {
  const now = Date.now();
  const entry = rateBucket.get(key);
  if (!entry || now > entry.resetAt) {
    rateBucket.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (entry.count >= maxRequests) return false;
  entry.count += 1;
  return true;
}

function signToken(payload: object, secret: string): string {
  const data = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(data).digest('base64url');
  return `${data}.${sig}`;
}

function verifyToken(token: string, secret: string): { userId: string; exp: number } | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [data, sig] = parts;
  const expected = crypto.createHmac('sha256', secret).update(data).digest('base64url');
  if (sig.length !== expected.length) return null;
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  try {
    const parsed = JSON.parse(Buffer.from(data, 'base64url').toString('utf8')) as {
      userId: string;
      exp: number;
    };
    if (!parsed.userId || Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

function parseCookiesFromHeader(header?: string): Record<string, string> {
  if (!header) return {};
  const result: Record<string, string> = {};
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    const v = decodeURIComponent(part.slice(idx + 1).trim());
    result[k] = v;
  }
  return result;
}

function parseCookies(req: Request): Record<string, string> {
  return parseCookiesFromHeader(req.headers.cookie);
}

function setSessionCookie(req: Request, res: Response, token: string): void {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  const parts = [
    `${COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${60 * 60 * 24 * 7}`,
  ];
  if (isHttps) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function clearSessionCookie(req: Request, res: Response): void {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  const parts = [`${COOKIE_NAME}=`, 'Path=/', 'HttpOnly', 'Max-Age=0'];
  if (isHttps) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function getAuthenticatedUser(req: Request): ServerUser | null {
  const cfg = getServerConfig();
  const cookies = parseCookies(req);
  const raw = cookies[COOKIE_NAME];
  if (!raw) return null;
  const decoded = verifyToken(raw, cfg.sessionSecret);
  if (!decoded) return null;
  const user = usersById.get(decoded.userId);
  if (!user || user.isSuspended) return null;
  return user;
}

function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const user = getAuthenticatedUser(req);
  if (!user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  (req as Request & { currentUser: ServerUser }).currentUser = user;
  next();
}

function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  const user = getAuthenticatedUser(req);
  if (!user || user.role !== 'admin') {
    res.status(403).json({ error: 'Admin authorization required' });
    return;
  }
  (req as Request & { currentUser: ServerUser }).currentUser = user;
  next();
}

// Mutable in-memory admin content mirror initialized from original datasets
const serverLessons = [...LESSONS_DATA];
const serverPuzzles = [...PUZZLES_DATA];

async function startServer() {
  const app = express();
  const cfg = getServerConfig();

  // Stripe webhook requires raw body BEFORE express.json()
  app.post(
    '/api/billing/webhook',
    express.raw({ type: 'application/json' }),
    async (req: Request, res: Response) => {
      if (!cfg.stripeSecretKey || !cfg.stripeWebhookSecret) {
        res.status(503).json({ error: 'Stripe webhook is not configured' });
        return;
      }
      const sig = req.headers['stripe-signature'];
      if (typeof sig !== 'string') {
        res.status(400).json({ error: 'Missing signature' });
        return;
      }

      try {
        const stripe = new Stripe(cfg.stripeSecretKey);
        const event = stripe.webhooks.constructEvent(req.body as Buffer, sig, cfg.stripeWebhookSecret);

        // Idempotency guard
        if (processedStripeEvents.has(event.id)) {
          res.json({ received: true, duplicate: true });
          return;
        }
        processedStripeEvents.add(event.id);

        if (event.type === 'checkout.session.completed') {
          const session = event.data.object as Stripe.Checkout.Session;
          const userId = session.metadata?.userId;
          const tier = session.metadata?.tier as 'pro' | 'master' | undefined;
          if (userId && tier) {
            const u = usersById.get(userId);
            if (u) {
              u.plan = tier;
              u.subscriptionStatus = 'active';
              if (typeof session.customer === 'string') u.stripeCustomerId = session.customer;
              appendAudit(userId, 'subscription_activated', 'subscription', userId, {
                eventId: event.id,
                tier,
              });
            }
          }
        } else if (event.type === 'customer.subscription.deleted') {
          const sub = event.data.object as Stripe.Subscription;
          for (const u of usersById.values()) {
            if (u.stripeCustomerId === sub.customer) {
              u.plan = 'free';
              u.subscriptionStatus = 'canceled';
              appendAudit(u.id, 'subscription_canceled', 'subscription', u.id, { eventId: event.id });
            }
          }
        }

        res.json({ received: true });
      } catch {
        res.status(400).json({ error: 'Invalid Stripe webhook signature' });
      }
    }
  );

  app.use(express.json({ limit: '100kb' }));

  // Health & config status (safe — never reveals secret values)
  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'Chess বাংলা',
      supabaseConfigured: isSupabaseServerConfigured(),
      stripeConfigured: isStripeConfigured(),
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
      timestamp: new Date().toISOString(),
    });
  });

  // Gemini multi-turn Chess Coach chat (server-side proxy; GEMINI_API_KEY never leaves server)
  const chatSchema = z.object({
    roleId: z.enum(['general', 'fast', 'interactive', 'reasoning']).default('general'),
    language: z.enum(['bn', 'en']).default('bn'),
    history: z
      .array(
        z.object({
          role: z.enum(['user', 'model']),
          text: z.string().trim().min(1).max(3000),
        })
      )
      .max(24)
      .default([]),
    message: z.string().trim().min(1).max(2000),
    playerName: z.string().trim().max(60).optional(),
  });

  app.post('/api/chat', async (req, res) => {
    const ip = req.ip || 'local';
    if (!checkRateLimit(`gemini_chat:${ip}`, 30, 60_000)) {
      res.status(429).json({
        code: 'RATE_LIMITED',
        error: 'Too many chat requests. Please wait a moment and try again.',
      });
      return;
    }

    const parsed = chatSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        code: 'INVALID_REQUEST',
        error: 'Please enter a valid message (up to 2000 characters).',
      });
      return;
    }

    try {
      const authUser = getAuthenticatedUser(req);
      const effectivePlayerName = authUser?.displayName || parsed.data.playerName || undefined;
      const result = await sendCoachChatMessage({
        ...parsed.data,
        playerName: effectivePlayerName,
      });
      res.json(result);
    } catch (err: unknown) {
      const rawMsg = err instanceof Error ? err.message : String(err);
      const roleCfg = getCoachRoleConfig(parsed.data.roleId);
      console.error('[api/chat]', roleCfg.model, rawMsg.slice(0, 240));

      if (rawMsg.includes('GEMINI_API_KEY_MISSING')) {
        res.status(503).json({
          code: 'GEMINI_API_KEY_MISSING',
          error:
            'GEMINI_API_KEY is not configured yet. Please set it in the Settings > Secrets panel.',
        });
        return;
      }

      if (rawMsg.includes('RESOURCE_EXHAUSTED') || rawMsg.includes('429')) {
        res.status(429).json({
          code: 'RESOURCE_EXHAUSTED',
          suggestFreeFallback: roleCfg.requiresPaidKey,
          error: roleCfg.requiresPaidKey
            ? `${roleCfg.model} requires a billing-enabled API key in Settings > Secrets, or switch to General (gemini-4-hydrogen) / Quick (gemini-3.1-flash-lite).`
            : 'Rate limit or quota reached for Gemini API. Please check Settings > Secrets or retry shortly.',
        });
        return;
      }

      if (
        rawMsg.includes('PERMISSION_DENIED') ||
        rawMsg.includes('API_KEY_INVALID') ||
        rawMsg.includes('403')
      ) {
        res.status(403).json({
          code: 'API_KEY_ERROR',
          suggestFreeFallback: roleCfg.requiresPaidKey,
          error:
            'The Gemini API key was rejected or lacks permission for this model. Check Settings > Secrets.',
        });
        return;
      }

      if (rawMsg.includes('NOT_FOUND') || rawMsg.includes('404')) {
        res.status(404).json({
          code: 'MODEL_NOT_FOUND',
          suggestFreeFallback: roleCfg.requiresPaidKey,
          error: `Selected model (${roleCfg.model}) is unavailable for this API key.`,
        });
        return;
      }

      res.status(502).json({
        code: 'UPSTREAM_ERROR',
        suggestFreeFallback: roleCfg.requiresPaidKey,
        error: 'Could not get a response from the Chess Coach right now. Please try again.',
      });
    }
  });

  // Auth routes
  const signupSchema = z.object({
    email: z.string().email().max(120),
    username: z.string().regex(/^[a-zA-Z0-9_]{3,20}$/),
    displayName: z.string().trim().min(1).max(40),
    password: z.string().min(8).max(128),
  });

  app.post('/api/auth/signup', (req, res) => {
    const ip = req.ip || 'local';
    if (!checkRateLimit(`signup:${ip}`, 15, 60_000)) {
      res.status(429).json({ error: 'Too many signup attempts. Please wait a minute.' });
      return;
    }
    const parsed = signupSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid signup details. Username must be 3-20 alphanumeric/underscore chars and password at least 8 chars.' });
      return;
    }
    const emailLower = parsed.data.email.toLowerCase();
    const usernameLower = parsed.data.username.toLowerCase();

    if (usersByEmail.has(emailLower)) {
      res.status(409).json({ error: 'Email already registered' });
      return;
    }
    if (usersByUsername.has(usernameLower)) {
      res.status(409).json({ error: 'Username already taken' });
      return;
    }

    const isAdmin = cfg.adminEmails.includes(emailLower) || usersById.size === 0;
    const newUser: ServerUser = {
      id: crypto.randomUUID(),
      email: emailLower,
      username: parsed.data.username,
      displayName: parsed.data.displayName,
      passwordHash: hashPassword(parsed.data.password),
      role: isAdmin ? 'admin' : 'user',
      isSuspended: false,
      isPublic: true,
      bio: '',
      plan: 'free',
      subscriptionStatus: 'free',
      ratings: {
        rapid: INITIAL_ELO_RATING,
        blitz: INITIAL_ELO_RATING,
        bullet: INITIAL_ELO_RATING,
        daily: INITIAL_ELO_RATING,
      },
      gamesPlayedByType: { rapid: 0, blitz: 0, bullet: 0, daily: 0 },
      createdAt: new Date().toISOString(),
    };
    usersById.set(newUser.id, newUser);
    usersByEmail.set(emailLower, newUser);
    usersByUsername.set(usernameLower, newUser);

    const token = signToken(
      { userId: newUser.id, exp: Date.now() + 7 * 24 * 60 * 60 * 1000 },
      cfg.sessionSecret
    );
    setSessionCookie(req, res, token);
    appendAudit(newUser.id, 'user_signup', 'user', newUser.id, { role: newUser.role });
    res.status(201).json({ user: sanitizeUserForClient(newUser) });
  });

  const loginSchema = z.object({
    email: z.string().email(),
    password: z.string().min(1),
  });

  app.post('/api/auth/login', (req, res) => {
    const ip = req.ip || 'local';
    if (!checkRateLimit(`login:${ip}`, 20, 60_000)) {
      res.status(429).json({ error: 'Too many login attempts. Please wait a minute.' });
      return;
    }
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid credentials format' });
      return;
    }
    const user = usersByEmail.get(parsed.data.email.toLowerCase());
    if (!user || !verifyPassword(parsed.data.password, user.passwordHash)) {
      res.status(401).json({ error: 'Invalid email or password' });
      return;
    }
    if (user.isSuspended) {
      res.status(403).json({ error: 'This account is currently suspended' });
      return;
    }
    const token = signToken(
      { userId: user.id, exp: Date.now() + 7 * 24 * 60 * 60 * 1000 },
      cfg.sessionSecret
    );
    setSessionCookie(req, res, token);
    res.json({ user: sanitizeUserForClient(user) });
  });

  app.post('/api/auth/firebase', async (req, res) => {
    const ip = req.ip || 'local';
    if (!checkRateLimit(`firebase_auth:${ip}`, 30, 60_000)) {
      res.status(429).json({ error: 'Too many sign-in attempts. Please wait a moment.' });
      return;
    }

    const schema = z.object({
      idToken: z.string().min(20).max(8000),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid Firebase ID token payload' });
      return;
    }

    try {
      const verified = await verifyFirebaseIdToken(parsed.data.idToken, [
        process.env.VITE_FIREBASE_PROJECT_ID || 'chessbangla-77a0c',
        firebaseConfig.projectId,
      ]);
      let user = usersById.get(verified.uid) ?? usersByEmail.get(verified.email);

      if (user) {
        if (user.isSuspended) {
          res.status(403).json({ error: 'This account is currently suspended' });
          return;
        }
        user.displayName = verified.displayName || user.displayName;
        user.photoURL = verified.photoURL || user.photoURL;
        user.authProvider = 'google';
      } else {
        let username = buildGoogleUsername(verified.email, verified.uid);
        let counter = 1;
        while (usersByUsername.has(username.toLowerCase())) {
          username = `${buildGoogleUsername(verified.email, verified.uid).slice(0, 17)}_${counter++}`;
        }

        const isAdmin =
          cfg.adminEmails.includes(verified.email) ||
          verified.email === 'amranul653@gmail.com' ||
          usersById.size === 0;

        user = {
          id: verified.uid,
          email: verified.email,
          username,
          displayName: verified.displayName,
          photoURL: verified.photoURL,
          authProvider: 'google',
          passwordHash: hashPassword(crypto.randomBytes(32).toString('hex')),
          role: isAdmin ? 'admin' : 'user',
          isSuspended: false,
          isPublic: true,
          bio: '',
          plan: 'free',
          subscriptionStatus: 'free',
          ratings: {
            rapid: INITIAL_ELO_RATING,
            blitz: INITIAL_ELO_RATING,
            bullet: INITIAL_ELO_RATING,
            daily: INITIAL_ELO_RATING,
          },
          gamesPlayedByType: { rapid: 0, blitz: 0, bullet: 0, daily: 0 },
          createdAt: new Date().toISOString(),
        };
        usersById.set(user.id, user);
        usersByEmail.set(verified.email, user);
        usersByUsername.set(username.toLowerCase(), user);
        appendAudit(user.id, 'user_google_signup', 'user', user.id, { role: user.role });
      }

      const token = signToken(
        { userId: user.id, exp: Date.now() + 7 * 24 * 60 * 60 * 1000 },
        cfg.sessionSecret
      );
      setSessionCookie(req, res, token);
      res.json({ user: sanitizeUserForClient(user) });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Firebase token verification failed';
      res.status(401).json({ error: msg });
    }
  });

  app.post('/api/auth/logout', (req, res) => {
    clearSessionCookie(req, res);
    res.json({ ok: true });
  });

  app.get('/api/auth/me', (req, res) => {
    const user = getAuthenticatedUser(req);
    if (!user) {
      res.json({ user: null });
      return;
    }
    res.json({ user: sanitizeUserForClient(user) });
  });

  app.patch('/api/account/profile', requireAuth, (req, res) => {
    const current = (req as Request & { currentUser: ServerUser }).currentUser;
    const schema = z.object({
      displayName: z.string().trim().min(1).max(40).optional(),
      bio: z.string().trim().max(280).optional(),
      isPublic: z.boolean().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid profile update' });
      return;
    }
    if (parsed.data.displayName !== undefined) current.displayName = parsed.data.displayName;
    if (parsed.data.bio !== undefined) current.bio = parsed.data.bio;
    if (parsed.data.isPublic !== undefined) current.isPublic = parsed.data.isPublic;
    res.json({ user: sanitizeUserForClient(current) });
  });

  app.post('/api/account/import-guest', requireAuth, (req, res) => {
    const current = (req as Request & { currentUser: ServerUser }).currentUser;
    const schema = z.object({
      xp: z.number().nonnegative().max(100000),
      completedLessonIds: z.array(z.string().max(64)).max(100),
      solvedPuzzleIds: z.array(z.string().max(64)).max(500),
      gamesCount: z.number().int().nonnegative().max(100),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid guest progress payload' });
      return;
    }
    appendAudit(current.id, 'guest_progress_imported', 'user', current.id, {
      lessons: parsed.data.completedLessonIds.length,
      puzzles: parsed.data.solvedPuzzleIds.length,
      games: parsed.data.gamesCount,
      xp: parsed.data.xp,
    });
    res.json({
      ok: true,
      imported: {
        lessons: parsed.data.completedLessonIds.length,
        puzzles: parsed.data.solvedPuzzleIds.length,
        games: parsed.data.gamesCount,
      },
    });
  });

  // Safe Public Profile endpoint (omits email, subscription, private info)
  app.get('/api/profiles/:username', (req, res) => {
    const u = usersByUsername.get(req.params.username.toLowerCase());
    if (!u || !u.isPublic) {
      res.status(404).json({ error: 'Public profile not found' });
      return;
    }
    res.json({
      profile: {
        username: u.username,
        displayName: u.displayName,
        bio: u.bio,
        ratings: u.ratings,
        createdAt: u.createdAt,
      },
    });
  });

  // Online 1v1 Matchmaking & Friend Invites (supports authenticated users or normalized guest session ID)
  function resolveOnlineActorFromParts(params: {
    cookieHeader?: string;
    guestHeader?: string | string[];
    guestNameHeader?: string | string[];
  }): { id: string; displayName: string; rating: number } | null {
    const cfg = getServerConfig();
    const cookies = parseCookiesFromHeader(params.cookieHeader);
    const rawCookie = cookies[COOKIE_NAME];
    if (rawCookie) {
      const decoded = verifyToken(rawCookie, cfg.sessionSecret);
      if (decoded) {
        const user = usersById.get(decoded.userId);
        if (user && !user.isSuspended) {
          return { id: user.id, displayName: user.displayName, rating: user.ratings.rapid };
        }
      }
    }

    const rawGuestId = Array.isArray(params.guestHeader)
      ? params.guestHeader[0]
      : params.guestHeader;
    const rawGuestName = Array.isArray(params.guestNameHeader)
      ? params.guestNameHeader[0]
      : params.guestNameHeader;

    if (
      typeof rawGuestId === 'string' &&
      /^[a-zA-Z0-9:_-]{6,64}$/.test(rawGuestId.trim())
    ) {
      const normalizedId = normalizeGuestPlayerId(rawGuestId);
      if (!normalizedId) return null;
      let decodedName = '';
      if (typeof rawGuestName === 'string' && rawGuestName.trim()) {
        try {
          decodedName = decodeURIComponent(rawGuestName.trim());
        } catch {
          decodedName = rawGuestName.trim();
        }
      }
      return {
        id: normalizedId,
        displayName: decodedName ? decodedName.slice(0, 24) : 'Guest Player',
        rating: INITIAL_ELO_RATING,
      };
    }
    return null;
  }

  function resolveOnlineActor(req: Request): { id: string; displayName: string; rating: number } | null {
    return resolveOnlineActorFromParts({
      cookieHeader: req.headers.cookie,
      guestHeader: req.headers['x-cb-player-id'],
      guestNameHeader: req.headers['x-cb-player-name'],
    });
  }

  app.get('/api/online/lobby', (_req, res) => {
    sweepExpiredOnlineClocks();
    res.json(getPublicLobbySnapshot());
  });

  app.get('/api/online/active', (req, res) => {
    sweepExpiredOnlineClocks();
    const actor = resolveOnlineActor(req);
    if (!actor) {
      res.json({ game: null, pendingInvite: null, inQueue: false });
      return;
    }

    let activeGame: OnlineGameRoom | null = null;
    for (const g of onlineGames.values()) {
      if (g.status === 'active' && (g.whiteUserId === actor.id || g.blackUserId === actor.id)) {
        activeGame = g;
        break;
      }
    }

    let pendingInvite = null;
    for (const inv of privateInvites.values()) {
      if (
        inv.status === 'pending' &&
        inv.expiresAt > Date.now() &&
        inv.creatorUserId === actor.id
      ) {
        pendingInvite = inv;
        break;
      }
    }

    res.json({
      game: activeGame,
      pendingInvite,
      inQueue: matchmakingQueue.has(actor.id),
    });
  });

  app.post('/api/online/queue/join', (req, res) => {
    const actor = resolveOnlineActor(req);
    if (!actor) {
      res.status(401).json({ error: 'Player identity required' });
      return;
    }
    if (!checkRateLimit(`queue:${actor.id}`, 20, 60_000)) {
      res.status(429).json({ error: 'Too many matchmaking requests' });
      return;
    }
    const schema = z.object({
      timeControlId: z.enum(['10m', '5m', '3m', '15_10', 'unlimited']).default('10m'),
      rated: z.boolean().default(false),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid queue parameters' });
      return;
    }

    // If actor already has an active online match, reconnect to it cleanly
    for (const g of onlineGames.values()) {
      if (g.status === 'active' && (g.whiteUserId === actor.id || g.blackUserId === actor.id)) {
        matchmakingQueue.delete(actor.id);
        broadcastLobbyUpdate();
        res.json({ matched: true, game: g });
        return;
      }
    }

    // Rated mode requires signed-in account
    const isAuthUser = !actor.id.startsWith('guest:');
    const rated = parsed.data.rated && isAuthUser;

    // Look for compatible waiting player
    for (const [otherId, entry] of matchmakingQueue.entries()) {
      if (otherId === actor.id) continue;
      if (entry.timeControlId === parsed.data.timeControlId && entry.rated === rated) {
        matchmakingQueue.delete(otherId);
        matchmakingQueue.delete(actor.id);
        const whiteFirst = Math.random() < 0.5;
        const otherPlayer = {
          id: entry.userId,
          displayName: entry.displayName,
          rating: entry.rating,
        };
        const game = createOnlineGameRoom({
          whiteUser: whiteFirst ? otherPlayer : actor,
          blackUser: whiteFirst ? actor : otherPlayer,
          timeControlId: parsed.data.timeControlId,
          rated,
        });
        broadcastLobbyUpdate();
        res.json({ matched: true, game });
        return;
      }
    }

    matchmakingQueue.set(actor.id, {
      userId: actor.id,
      displayName: actor.displayName,
      rating: actor.rating,
      timeControlId: parsed.data.timeControlId,
      rated,
      joinedAt: Date.now(),
    });
    broadcastLobbyUpdate();
    res.json({ matched: false, queued: true });
  });

  app.post('/api/online/queue/accept/:targetUserId', (req, res) => {
    const actor = resolveOnlineActor(req);
    if (!actor) {
      res.status(401).json({ error: 'Player identity required' });
      return;
    }
    const targetId = decodeURIComponent(req.params.targetUserId);
    if (targetId === actor.id) {
      res.status(400).json({ error: 'Cannot match against yourself' });
      return;
    }
    const waiting = matchmakingQueue.get(targetId);
    if (!waiting) {
      res.status(404).json({ error: 'Challenge is no longer available' });
      return;
    }
    const isAuthUser = !actor.id.startsWith('guest:');
    if (waiting.rated && !isAuthUser) {
      res.status(403).json({ error: 'Sign in required for rated matches' });
      return;
    }

    matchmakingQueue.delete(targetId);
    matchmakingQueue.delete(actor.id);

    const whiteFirst = Math.random() < 0.5;
    const otherPlayer = {
      id: waiting.userId,
      displayName: waiting.displayName,
      rating: waiting.rating,
    };
    const game = createOnlineGameRoom({
      whiteUser: whiteFirst ? otherPlayer : actor,
      blackUser: whiteFirst ? actor : otherPlayer,
      timeControlId: waiting.timeControlId,
      rated: waiting.rated,
    });
    broadcastLobbyUpdate();
    res.json({ matched: true, game });
  });

  app.post('/api/online/queue/cancel', (req, res) => {
    const actor = resolveOnlineActor(req);
    if (actor) {
      matchmakingQueue.delete(actor.id);
      broadcastLobbyUpdate();
    }
    res.json({ ok: true });
  });

  app.get('/api/online/queue/status', (req, res) => {
    const actor = resolveOnlineActor(req);
    if (!actor) {
      res.status(401).json({ error: 'Player identity required' });
      return;
    }
    // Check if an active game already exists for this player
    for (const g of onlineGames.values()) {
      if (g.status === 'active' && (g.whiteUserId === actor.id || g.blackUserId === actor.id)) {
        res.json({ matched: true, game: g });
        return;
      }
    }
    res.json({ matched: false, queued: matchmakingQueue.has(actor.id) });
  });

  app.post('/api/online/invites', (req, res) => {
    const actor = resolveOnlineActor(req);
    if (!actor) {
      res.status(401).json({ error: 'Player identity required' });
      return;
    }
    const schema = z.object({
      timeControlId: z.enum(['10m', '5m', '3m', '15_10', 'unlimited']).default('10m'),
      color: z.enum(['w', 'b', 'random']).default('random'),
      rated: z.boolean().default(false),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid invite options' });
      return;
    }
    const code = crypto.randomBytes(3).toString('hex').toUpperCase();
    const invite = {
      code,
      creatorUserId: actor.id,
      creatorName: actor.displayName,
      creatorColorPref: parsed.data.color,
      timeControlId: parsed.data.timeControlId,
      rated: parsed.data.rated && !actor.id.startsWith('guest:'),
      status: 'pending' as const,
      expiresAt: Date.now() + 30 * 60 * 1000,
    };
    privateInvites.set(code, invite);
    res.status(201).json({ invite });
  });

  app.post('/api/online/invites/:code/cancel', (req, res) => {
    const actor = resolveOnlineActor(req);
    const code = req.params.code.toUpperCase();
    const invite = privateInvites.get(code);
    if (!actor || !invite || invite.creatorUserId !== actor.id) {
      res.status(404).json({ error: 'Invite not found' });
      return;
    }
    if (invite.status === 'pending') {
      invite.status = 'expired';
    }
    res.json({ ok: true });
  });

  app.get('/api/online/invites/:code', (req, res) => {
    const invite = privateInvites.get(req.params.code.toUpperCase());
    if (!invite) {
      res.status(404).json({ error: 'Invite not found' });
      return;
    }
    if (Date.now() > invite.expiresAt && invite.status === 'pending') {
      invite.status = 'expired';
    }
    const linkedGame = invite.gameId ? onlineGames.get(invite.gameId) : undefined;
    res.json({ invite, game: linkedGame ?? null });
  });

  app.post('/api/online/invites/:code/accept', (req, res) => {
    const actor = resolveOnlineActor(req);
    if (!actor) {
      res.status(401).json({ error: 'Player identity required' });
      return;
    }
    const code = req.params.code.toUpperCase();
    const invite = privateInvites.get(code);
    if (!invite) {
      res.status(404).json({ error: 'Invite code not found' });
      return;
    }
    if (Date.now() > invite.expiresAt || invite.status !== 'pending') {
      res.status(400).json({ error: 'Invite is no longer active' });
      return;
    }
    if (invite.creatorUserId === actor.id) {
      res.status(400).json({ error: 'Cannot accept your own invite from the same player identity' });
      return;
    }

    const creatorUser = usersById.get(invite.creatorUserId);
    const creatorObj = {
      id: invite.creatorUserId,
      displayName: invite.creatorName,
      rating: creatorUser?.ratings.rapid ?? INITIAL_ELO_RATING,
    };
    const creatorPlaysWhite =
      invite.creatorColorPref === 'w' ||
      (invite.creatorColorPref === 'random' && Math.random() < 0.5);

    const game = createOnlineGameRoom({
      whiteUser: creatorPlaysWhite ? creatorObj : actor,
      blackUser: creatorPlaysWhite ? actor : creatorObj,
      timeControlId: invite.timeControlId,
      rated: invite.rated,
    });
    invite.status = 'accepted';
    invite.gameId = game.id;
    matchmakingQueue.delete(invite.creatorUserId);
    matchmakingQueue.delete(actor.id);
    broadcastInviteAccepted(code, game);
    broadcastLobbyUpdate();
    res.json({ game });
  });

  app.get('/api/online/games/:id', (req, res) => {
    sweepExpiredOnlineClocks();
    const game = onlineGames.get(req.params.id);
    if (!game) {
      res.status(404).json({ error: 'Game not found' });
      return;
    }
    res.json({ game });
  });

  app.get('/api/online/games/:id/stream', (req, res) => {
    const game = onlineGames.get(req.params.id);
    if (!game) {
      res.status(404).end();
      return;
    }
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const sendState = (g: typeof game) => {
      res.write(`data: ${JSON.stringify(g)}\n\n`);
    };
    sendState(game);

    let set = gameSubscribers.get(game.id);
    if (!set) {
      set = new Set();
      gameSubscribers.set(game.id, set);
    }
    set.add(sendState);

    req.on('close', () => {
      set?.delete(sendState);
    });
  });

  app.post('/api/online/games/:id/move', (req, res) => {
    const actor = resolveOnlineActor(req);
    if (!actor) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const game = onlineGames.get(req.params.id);
    if (!game) {
      res.status(404).json({ error: 'Game not found' });
      return;
    }
    if (game.status !== 'active') {
      res.status(400).json({ error: 'Game has already ended' });
      return;
    }

    const chess = new Chess(game.fen);
    const expectedTurn = chess.turn();
    const isWhite = game.whiteUserId === actor.id;
    const isBlack = game.blackUserId === actor.id;
    if (!isWhite && !isBlack) {
      res.status(403).json({ error: 'You are not a participant in this game' });
      return;
    }
    if ((expectedTurn === 'w' && !isWhite) || (expectedTurn === 'b' && !isBlack)) {
      res.status(409).json({ error: 'Not your turn' });
      return;
    }

    const moveSchema = z.object({
      from: z.string().regex(/^[a-h][1-8]$/),
      to: z.string().regex(/^[a-h][1-8]$/),
      promotion: z.enum(['q', 'r', 'b', 'n']).optional(),
    });
    const parsed = moveSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid move format' });
      return;
    }

    // Server-side clock deduction
    const now = Date.now();
    const tc = TIME_CONTROLS[game.timeControlId];
    if (game.moves.length >= 1 && game.timeControlId !== 'unlimited') {
      const elapsed = Math.max(0, now - game.lastMoveAt);
      if (expectedTurn === 'w' && game.whiteMs !== null) {
        game.whiteMs = Math.max(0, game.whiteMs - elapsed);
        if (game.whiteMs === 0) {
          finalizeOnlineGame(game, '0-1', 'timeout');
          res.json({ game });
          return;
        }
        game.whiteMs += tc.incrementMs;
      } else if (expectedTurn === 'b' && game.blackMs !== null) {
        game.blackMs = Math.max(0, game.blackMs - elapsed);
        if (game.blackMs === 0) {
          finalizeOnlineGame(game, '1-0', 'timeout');
          res.json({ game });
          return;
        }
        game.blackMs += tc.incrementMs;
      }
    }

    let move;
    try {
      move = chess.move(parsed.data);
    } catch {
      res.status(400).json({ error: 'Illegal chess move' });
      return;
    }
    if (!move) {
      res.status(400).json({ error: 'Illegal chess move' });
      return;
    }

    game.fen = chess.fen();
    game.lastMoveAt = now;
    game.drawOfferFrom = null;
    game.moves.push({
      ply: game.moves.length + 1,
      san: move.san,
      from: move.from,
      to: move.to,
      color: move.color,
      piece: move.piece,
      captured: move.captured,
      promotion: move.promotion,
      fenAfter: game.fen,
      timestamp: now,
    });

    if (chess.isGameOver()) {
      if (chess.isCheckmate()) {
        finalizeOnlineGame(game, chess.turn() === 'w' ? '0-1' : '1-0', 'checkmate');
      } else if (chess.isStalemate()) {
        finalizeOnlineGame(game, '1/2-1/2', 'stalemate');
      } else {
        finalizeOnlineGame(game, '1/2-1/2', 'insufficient_material');
      }
    } else {
      if (chess.inCheck()) {
        game.chatMessages = appendChatMessageIdempotent(
          game.chatMessages,
          createSystemChatMessage('check', { checkTurn: chess.turn() })
        );
      }
      broadcastGameUpdate(game);
    }

    res.json({ game });
  });

  app.post('/api/online/games/:id/chat', (req, res) => {
    const actor = resolveOnlineActor(req);
    if (!actor) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const game = onlineGames.get(req.params.id);
    if (!game) {
      res.status(404).json({ error: 'Game not found' });
      return;
    }
    const color: PlayerColor | null =
      game.whiteUserId === actor.id ? 'w' : game.blackUserId === actor.id ? 'b' : null;
    if (!color) {
      res.status(403).json({ error: 'You are not a participant in this game' });
      return;
    }
    if (!checkRateLimit(`online_chat:${actor.id}:${game.id}`, 24, 15_000)) {
      res.status(429).json({ error: 'Too many chat messages. Please slow down.' });
      return;
    }

    const bodySchema = z.object({
      kind: z.enum(['chat', 'emoji']),
      clientMsgId: z.string().min(4).max(64).optional(),
      text: z.string().max(260).optional(),
      reactionId: z.string().max(32).optional(),
    });
    const parsed = bodySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid chat message payload' });
      return;
    }

    const msgId = parsed.data.clientMsgId ?? crypto.randomUUID();

    if (parsed.data.kind === 'emoji') {
      const reaction = resolveReactionById(parsed.data.reactionId);
      if (!reaction) {
        res.status(400).json({ error: 'Unknown quick reaction' });
        return;
      }
      const chatEntry: MatchChatMessage = {
        id: msgId,
        kind: 'emoji',
        senderId: actor.id,
        senderName: actor.displayName,
        senderColor: color,
        text: reaction.labelEn,
        emoji: reaction.emoji,
        reactionId: reaction.id,
        createdAt: Date.now(),
      };
      game.chatMessages = appendChatMessageIdempotent(game.chatMessages, chatEntry);
      broadcastGameUpdate(game);
      res.json({ game, message: chatEntry });
      return;
    }

    const cleanText = sanitizeMatchChatText(parsed.data.text ?? '');
    if (!cleanText) {
      res.status(400).json({ error: 'Message text cannot be empty' });
      return;
    }

    const chatEntry: MatchChatMessage = {
      id: msgId,
      kind: 'chat',
      senderId: actor.id,
      senderName: actor.displayName,
      senderColor: color,
      text: cleanText,
      createdAt: Date.now(),
    };
    game.chatMessages = appendChatMessageIdempotent(game.chatMessages, chatEntry);
    broadcastGameUpdate(game);
    res.json({ game, message: chatEntry });
  });

  app.post('/api/online/games/:id/resign', (req, res) => {
    const actor = resolveOnlineActor(req);
    const game = onlineGames.get(req.params.id);
    if (!actor || !game || game.status !== 'active') {
      res.status(400).json({ error: 'Cannot resign' });
      return;
    }
    if (game.whiteUserId !== actor.id && game.blackUserId !== actor.id) {
      res.status(403).json({ error: 'Not a participant' });
      return;
    }
    const result = game.whiteUserId === actor.id ? '0-1' : '1-0';
    finalizeOnlineGame(game, result, 'resignation');
    broadcastLobbyUpdate();
    res.json({ game });
  });

  app.post('/api/online/games/:id/abort', (req, res) => {
    const actor = resolveOnlineActor(req);
    const game = onlineGames.get(req.params.id);
    if (!actor || !game || game.status !== 'active') {
      res.status(400).json({ error: 'Cannot abort' });
      return;
    }
    if (game.whiteUserId !== actor.id && game.blackUserId !== actor.id) {
      res.status(403).json({ error: 'Not a participant' });
      return;
    }
    if (game.moves.length > 2) {
      res.status(400).json({ error: 'Game can only be aborted in the first two moves' });
      return;
    }
    finalizeOnlineGame(game, '1/2-1/2', 'aborted');
    broadcastLobbyUpdate();
    res.json({ game });
  });

  app.post('/api/online/games/:id/draw', (req, res) => {
    const actor = resolveOnlineActor(req);
    const game = onlineGames.get(req.params.id);
    if (!actor || !game || game.status !== 'active') {
      res.status(400).json({ error: 'Cannot handle draw' });
      return;
    }
    const color: PlayerColor | null =
      game.whiteUserId === actor.id ? 'w' : game.blackUserId === actor.id ? 'b' : null;
    if (!color) {
      res.status(403).json({ error: 'Not a participant' });
      return;
    }

    const action = z.enum(['offer', 'accept', 'decline']).safeParse(req.body?.action);
    if (!action.success) {
      res.status(400).json({ error: 'Invalid draw action' });
      return;
    }

    if (action.data === 'offer') {
      game.drawOfferFrom = color;
      broadcastGameUpdate(game);
    } else if (action.data === 'decline') {
      game.drawOfferFrom = null;
      broadcastGameUpdate(game);
    } else if (action.data === 'accept' && game.drawOfferFrom && game.drawOfferFrom !== color) {
      finalizeOnlineGame(game, '1/2-1/2', 'draw_agreement');
      broadcastLobbyUpdate();
    }
    res.json({ game });
  });

  app.post('/api/online/games/:id/rematch', (req, res) => {
    const actor = resolveOnlineActor(req);
    const game = onlineGames.get(req.params.id);
    if (!actor || !game || game.status === 'active') {
      res.status(400).json({ error: 'Rematch unavailable while game is active' });
      return;
    }
    const color: PlayerColor | null =
      game.whiteUserId === actor.id ? 'w' : game.blackUserId === actor.id ? 'b' : null;
    if (!color) {
      res.status(403).json({ error: 'Not a participant' });
      return;
    }

    if (game.rematchFrom && game.rematchFrom !== color && !game.nextRematchGameId) {
      const nextGame = createOnlineGameRoom({
        whiteUser: { id: game.blackUserId, displayName: game.blackName, rating: game.blackRating },
        blackUser: { id: game.whiteUserId, displayName: game.whiteName, rating: game.whiteRating },
        timeControlId: game.timeControlId,
        rated: game.rated,
      });
      game.nextRematchGameId = nextGame.id;
      broadcastGameUpdate(game);
      broadcastLobbyUpdate();
      res.json({ game, rematchGame: nextGame });
      return;
    }

    game.rematchFrom = color;
    broadcastGameUpdate(game);
    res.json({ game });
  });

  // ---------------------------------------------------------------------------
  // Seamless Host & Join Local Multiplayer (Hotspot / Wi-Fi LAN)
  // ---------------------------------------------------------------------------
  app.use('/api/lan', (req, res, next) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader(
      'Access-Control-Allow-Headers',
      'Content-Type, x-cb-player-id, x-cb-player-name, x-cb-lan-peer-id'
    );
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  function resolveLanActor(req: Request): { id: string; name: string } | null {
    const peerHeader = req.headers['x-cb-lan-peer-id'];
    const rawNameHeader = req.headers['x-cb-player-name'];
    let decodedName = '';
    if (typeof rawNameHeader === 'string' && rawNameHeader.trim()) {
      try {
        decodedName = decodeURIComponent(rawNameHeader.trim());
      } catch {
        decodedName = rawNameHeader.trim();
      }
    }
    if (typeof peerHeader === 'string' && /^[a-zA-Z0-9:_-]{6,64}$/.test(peerHeader.trim())) {
      return {
        id: peerHeader.trim(),
        name: decodedName.slice(0, 20) || 'Player',
      };
    }
    const actor = resolveOnlineActor(req);
    if (!actor) return null;
    return { id: actor.id, name: decodedName.slice(0, 20) || actor.displayName };
  }

  app.get('/api/lan/hosts', (_req, res) => {
    sweepExpiredLanMatchClocks();
    res.json(getDiscoverableLanHostsSnapshot(PORT));
  });

  app.post('/api/lan/hosts', (req, res) => {
    const actor = resolveLanActor(req);
    if (!actor) {
      res.status(401).json({ error: 'LAN peer identity required' });
      return;
    }
    const schema = z.object({
      playerName: z.string().trim().min(1).max(20).optional(),
      timeControlId: z.enum(['10m', '5m', '3m', '15_10', 'unlimited']).default('10m'),
      requestedCode: z.string().regex(/^\d{4}$/).optional(),
    });
    const parsed = schema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid host configuration' });
      return;
    }
    const session = createLanHostSession({
      hostPlayerId: actor.id,
      hostName: parsed.data.playerName || actor.name,
      timeControlId: parsed.data.timeControlId,
      requestedCode: parsed.data.requestedCode,
    });
    res.status(201).json({
      host: toDiscoverableLanHost(session, PORT),
      session,
      serverNow: Date.now(),
      ...getDiscoverableLanHostsSnapshot(PORT),
    });
  });

  app.get('/api/lan/hosts/:code', (req, res) => {
    sweepExpiredLanMatchClocks();
    const snapshot = getLanHostSessionSnapshot(req.params.code, PORT);
    if (!snapshot) {
      res.status(404).json({ error: 'Host match not found' });
      return;
    }
    res.json({
      ok: true,
      host: snapshot.host,
      status: snapshot.status,
      pendingJoiner: snapshot.pendingJoiner,
      match: snapshot.match,
      serverNow: Date.now(),
    });
  });

  app.post('/api/lan/hosts/:code/join-request', (req, res) => {
    const actor = resolveLanActor(req);
    if (!actor) {
      res.status(401).json({ error: 'LAN peer identity required' });
      return;
    }
    const schema = z.object({
      playerName: z.string().trim().min(1).max(20).optional(),
      instant: z.boolean().optional(),
    });
    const parsed = schema.safeParse(req.body ?? {});
    const joinerName =
      (parsed.success ? parsed.data.playerName : undefined) || actor.name || 'Player 2';
    const instant = parsed.success ? Boolean(parsed.data.instant) : false;
    const outcome = requestJoinLanHost({
      rawCode: req.params.code,
      joinerPlayerId: actor.id,
      joinerName,
      instant,
    });
    if (!outcome.ok) {
      res.status(outcome.statusCode).json({ error: outcome.error });
      return;
    }
    res.json({
      ok: true,
      instant: Boolean(outcome.instant),
      host: toDiscoverableLanHost(outcome.session, PORT),
      match: outcome.match ?? null,
      serverNow: Date.now(),
    });
  });

  app.post('/api/lan/hosts/:code/signal', (req, res) => {
    const actor = resolveLanActor(req);
    if (!actor) {
      res.status(401).json({ error: 'LAN peer identity required' });
      return;
    }
    const schema = z.object({
      kind: z.enum(['offer', 'answer', 'ice']),
      payload: z.unknown(),
    });
    const parsed = schema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid signal payload' });
      return;
    }
    const outcome = relayLanWebRtcSignal({
      rawCode: req.params.code,
      senderId: actor.id,
      kind: parsed.data.kind,
      payload: parsed.data.payload,
    });
    if (!outcome.ok) {
      res.status(outcome.statusCode).json({ error: outcome.error });
      return;
    }
    res.json({ ok: true });
  });

  app.post('/api/lan/hosts/:code/respond', (req, res) => {
    const actor = resolveLanActor(req);
    if (!actor) {
      res.status(401).json({ error: 'LAN peer identity required' });
      return;
    }
    const schema = z.object({ accepted: z.boolean() });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Missing accepted boolean' });
      return;
    }
    const outcome = respondToLanJoinRequest({
      rawCode: req.params.code,
      hostPlayerId: actor.id,
      accepted: parsed.data.accepted,
    });
    if (!outcome.ok) {
      res.status(outcome.statusCode).json({ error: outcome.error });
      return;
    }
    if (outcome.accepted) {
      res.json({ ok: true, accepted: true, match: outcome.match });
    } else {
      res.json({ ok: true, accepted: false, host: toDiscoverableLanHost(outcome.session, PORT) });
    }
  });

  app.delete('/api/lan/hosts/:code', (req, res) => {
    const actor = resolveLanActor(req);
    if (!actor) {
      res.status(401).json({ error: 'LAN peer identity required' });
      return;
    }
    const removed = cancelLanHostSession(req.params.code, actor.id);
    res.json({ ok: removed });
  });

  app.get('/api/lan/matches/:id', (req, res) => {
    sweepExpiredLanMatchClocks();
    const match = lanMatches.get(req.params.id);
    if (!match) {
      res.status(404).json({ error: 'LAN match not found' });
      return;
    }
    res.json({ match, serverNow: Date.now() });
  });

  app.post('/api/lan/matches/:id/move', (req, res) => {
    const actor = resolveLanActor(req);
    if (!actor) {
      res.status(401).json({ error: 'LAN peer identity required' });
      return;
    }
    const schema = z.object({
      from: z.string().regex(/^[a-h][1-8]$/),
      to: z.string().regex(/^[a-h][1-8]$/),
      promotion: z.enum(['q', 'r', 'b', 'n']).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid move payload' });
      return;
    }
    const outcome = applyLanMatchMove({
      matchId: req.params.id,
      playerId: actor.id,
      from: parsed.data.from as any,
      to: parsed.data.to as any,
      promotion: parsed.data.promotion,
    });
    if (!outcome.ok) {
      res.status(outcome.statusCode).json({ error: outcome.error });
      return;
    }
    res.json({ match: outcome.match, serverNow: Date.now() });
  });

  app.post('/api/lan/matches/:id/action', (req, res) => {
    const actor = resolveLanActor(req);
    if (!actor) {
      res.status(401).json({ error: 'LAN peer identity required' });
      return;
    }
    const schema = z.discriminatedUnion('type', [
      z.object({ type: z.literal('resign') }),
      z.object({ type: z.literal('abort') }),
      z.object({ type: z.literal('draw_offer') }),
      z.object({ type: z.literal('draw_response'), accepted: z.boolean() }),
      z.object({ type: z.literal('rematch_request') }),
      z.object({ type: z.literal('rematch_response'), accepted: z.boolean() }),
      z.object({
        type: z.literal('chat'),
        id: z.string().max(64).default(''),
        text: z.string().min(1).max(240),
      }),
      z.object({
        type: z.literal('emoji'),
        id: z.string().max(64).default(''),
        reactionId: z.string().min(1).max(32),
      }),
    ]);
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid LAN match action' });
      return;
    }
    const outcome = handleLanMatchAction({
      matchId: req.params.id,
      playerId: actor.id,
      action: parsed.data,
    });
    if (!outcome.ok) {
      res.status(outcome.statusCode).json({ error: outcome.error });
      return;
    }
    res.json({ match: outcome.match, rematchMatch: outcome.rematchMatch ?? null });
  });

  // Stripe Billing Checkout & Customer Portal
  app.post('/api/billing/checkout', requireAuth, async (req, res) => {
    const user = (req as Request & { currentUser: ServerUser }).currentUser;
    if (!isStripeConfigured()) {
      res.status(503).json({
        configured: false,
        error: 'Stripe is not configured in this environment. Set STRIPE_SECRET_KEY and Price IDs.',
      });
      return;
    }
    const schema = z.object({
      tier: z.enum(['pro', 'master']),
      interval: z.enum(['monthly', 'yearly']).default('monthly'),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid billing plan' });
      return;
    }

    const priceId =
      parsed.data.tier === 'pro'
        ? parsed.data.interval === 'yearly'
          ? cfg.stripePrices.proYearly
          : cfg.stripePrices.proMonthly
        : parsed.data.interval === 'yearly'
        ? cfg.stripePrices.masterYearly
        : cfg.stripePrices.masterMonthly;

    if (!priceId) {
      res.status(503).json({ configured: false, error: 'Selected Stripe price ID is not configured.' });
      return;
    }

    try {
      const stripe = new Stripe(cfg.stripeSecretKey);
      const session = await stripe.checkout.sessions.create({
        mode: 'subscription',
        customer_email: user.email,
        line_items: [{ price: priceId, quantity: 1 }],
        success_url: `${cfg.appUrl}/account?billing=success`,
        cancel_url: `${cfg.appUrl}/premium?billing=canceled`,
        metadata: { userId: user.id, tier: parsed.data.tier },
      });
      res.json({ configured: true, url: session.url });
    } catch {
      res.status(500).json({ error: 'Failed to initialize Stripe checkout session' });
    }
  });

  app.post('/api/billing/portal', requireAuth, async (req, res) => {
    const user = (req as Request & { currentUser: ServerUser }).currentUser;
    if (!cfg.stripeSecretKey || !user.stripeCustomerId) {
      res.status(503).json({
        configured: false,
        error: 'Customer portal requires an active Stripe subscription and configured keys.',
      });
      return;
    }
    try {
      const stripe = new Stripe(cfg.stripeSecretKey);
      const portal = await stripe.billingPortal.sessions.create({
        customer: user.stripeCustomerId,
        return_url: `${cfg.appUrl}/account`,
      });
      res.json({ url: portal.url });
    } catch {
      res.status(500).json({ error: 'Failed to open Stripe billing portal' });
    }
  });

  // Safe User/Game Reports
  app.post('/api/reports', requireAuth, (req, res) => {
    const user = (req as Request & { currentUser: ServerUser }).currentUser;
    const schema = z.object({
      targetType: z.enum(['user', 'game']),
      targetId: z.string().min(1).max(80),
      category: z.string().min(2).max(40),
      reason: z.string().trim().min(5).max(500),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please provide a valid category and reason (5-500 chars).' });
      return;
    }
    const entry = {
      id: crypto.randomUUID(),
      reporterUserId: user.id,
      ...parsed.data,
      status: 'open' as const,
      createdAt: new Date().toISOString(),
    };
    reportsList.unshift(entry);
    appendAudit(user.id, 'report_submitted', parsed.data.targetType, parsed.data.targetId);
    res.status(201).json({ ok: true, reportId: entry.id });
  });

  // Admin Content & Moderation API (strictly protected)
  app.get('/api/admin/overview', requireAdmin, (_req, res) => {
    res.json({
      stats: {
        registeredUsers: usersById.size,
        activeSubscriptions: Array.from(usersById.values()).filter((u) => u.plan !== 'free').length,
        gamesToday: onlineGames.size,
        lessonsCount: serverLessons.length,
        puzzlesCount: serverPuzzles.length,
      },
      users: Array.from(usersById.values()).map((u) => ({
        id: u.id,
        username: u.username,
        displayName: u.displayName,
        role: u.role,
        isSuspended: u.isSuspended,
        plan: u.plan,
        subscriptionStatus: u.subscriptionStatus,
        createdAt: u.createdAt,
      })),
      lessons: serverLessons,
      puzzles: serverPuzzles,
      achievements: ACHIEVEMENTS_DATA,
      games: Array.from(onlineGames.values()),
      reports: reportsList,
      auditLogs: auditLogs.slice(0, 50),
    });
  });

  app.post('/api/admin/lessons', requireAdmin, (req, res) => {
    const admin = (req as Request & { currentUser: ServerUser }).currentUser;
    const schema = z.object({
      titleBn: z.string().trim().min(2).max(120),
      titleEn: z.string().trim().min(2).max(120),
      summaryBn: z.string().trim().min(4).max(300),
      summaryEn: z.string().trim().min(4).max(300),
      level: z.enum(['new_to_chess', 'beginner', 'intermediate', 'advanced']),
      isPremium: z.boolean().default(false),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid lesson payload' });
      return;
    }
    const newLesson = {
      id: `lesson-${Date.now()}`,
      slug: `custom-lesson-${Date.now()}`,
      order: serverLessons.length + 1,
      level: parsed.data.level,
      titleBn: parsed.data.titleBn,
      titleEn: parsed.data.titleEn,
      summaryBn: parsed.data.summaryBn,
      summaryEn: parsed.data.summaryEn,
      explanationBn: parsed.data.summaryBn,
      explanationEn: parsed.data.summaryEn,
      keyIdeaBn: parsed.data.summaryBn,
      keyIdeaEn: parsed.data.summaryEn,
      practicePromptBn: 'বোর্ডে চাল দিয়ে মূল ধারণাটি চর্চা করুন।',
      practicePromptEn: 'Practice this concept directly on the board.',
      estimatedMinutes: 5,
      theme: 'custom',
      isPremium: parsed.data.isPremium,
      isPublished: true,
      quiz: [],
    };
    serverLessons.push(newLesson);
    appendAudit(admin.id, 'lesson_created', 'lesson', newLesson.id);
    res.status(201).json({ lesson: newLesson });
  });

  app.post('/api/admin/lessons/:id/toggle-publish', requireAdmin, (req, res) => {
    const admin = (req as Request & { currentUser: ServerUser }).currentUser;
    const lesson = serverLessons.find((l) => l.id === req.params.id);
    if (!lesson) {
      res.status(404).json({ error: 'Lesson not found' });
      return;
    }
    lesson.isPublished = !lesson.isPublished;
    appendAudit(admin.id, 'lesson_publish_toggled', 'lesson', lesson.id, {
      isPublished: lesson.isPublished,
    });
    res.json({ lesson });
  });

  app.post('/api/admin/reports/:id/status', requireAdmin, (req, res) => {
    const admin = (req as Request & { currentUser: ServerUser }).currentUser;
    const report = reportsList.find((r) => r.id === req.params.id);
    if (!report) {
      res.status(404).json({ error: 'Report not found' });
      return;
    }
    const parsed = z.enum(['reviewed', 'dismissed']).safeParse(req.body?.status);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid status' });
      return;
    }
    report.status = parsed.data;
    appendAudit(admin.id, 'report_status_updated', 'report', report.id, { status: parsed.data });
    res.json({ report });
  });

  app.post('/api/admin/puzzles', requireAdmin, (req, res) => {
    const admin = (req as Request & { currentUser: ServerUser }).currentUser;
    const schema = z.object({
      titleBn: z.string().trim().min(2).max(120),
      titleEn: z.string().trim().min(2).max(120),
      fen: z.string().min(10).max(120),
      solution: z.array(z.string().min(2)).min(1),
      theme: z.string().min(2),
      difficulty: z.enum(['beginner', 'intermediate', 'advanced']),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid puzzle payload' });
      return;
    }
    try {
      const c = new Chess(parsed.data.fen);
      for (const san of parsed.data.solution) {
        if (!c.move(san)) throw new Error('Invalid move');
      }
    } catch {
      res.status(400).json({ error: 'FEN or solution sequence is not legally valid in chess.js' });
      return;
    }

    const newPuzzle = {
      id: `puzzle-${Date.now()}`,
      slug: `custom-${Date.now()}`,
      fen: parsed.data.fen,
      sideToMove: new Chess(parsed.data.fen).turn(),
      solution: parsed.data.solution,
      titleBn: parsed.data.titleBn,
      titleEn: parsed.data.titleEn,
      theme: parsed.data.theme as any,
      difficulty: parsed.data.difficulty,
      rating: 1000,
      explanationBn: parsed.data.titleBn,
      explanationEn: parsed.data.titleEn,
      hintBn: 'বোর্ডের কৌশলগত হুমকি দেখুন।',
      hintEn: 'Look for tactical checks and captures.',
      isPremium: false,
      isDailyEligible: true,
      isPublished: true,
    };
    serverPuzzles.unshift(newPuzzle);
    appendAudit(admin.id, 'puzzle_created', 'puzzle', newPuzzle.id);
    res.status(201).json({ puzzle: newPuzzle });
  });

  app.post('/api/admin/users/:id/toggle-suspend', requireAdmin, (req, res) => {
    const admin = (req as Request & { currentUser: ServerUser }).currentUser;
    const target = usersById.get(req.params.id);
    if (!target) {
      res.status(404).json({ error: 'User not found' });
      return;
    }
    if (target.id === admin.id) {
      res.status(400).json({ error: 'Cannot suspend your own admin account' });
      return;
    }
    target.isSuspended = !target.isSuspended;
    appendAudit(admin.id, target.isSuspended ? 'user_suspended' : 'user_unsuspended', 'user', target.id);
    res.json({ ok: true, isSuspended: target.isSuspended });
  });

  const PORT = 3000;
  const httpServer = http.createServer(app);

  // Real-time WebSocket servers for Online 1v1 & Local LAN Host/Join Multiplayer
  const wss = new WebSocketServer({ noServer: true });
  const lanWss = new WebSocketServer({ noServer: true });

  httpServer.on('upgrade', (req, socket, head) => {
    try {
      const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
      if (url.pathname === '/ws/online') {
        wss.handleUpgrade(req, socket, head, (ws) => {
          wss.emit('connection', ws, req);
        });
        return;
      }
      if (url.pathname === '/ws/lan') {
        lanWss.handleUpgrade(req, socket, head, (ws) => {
          lanWss.emit('connection', ws, req);
        });
      }
    } catch {
      socket.destroy();
    }
  });

  lanWss.on('connection', (ws: WebSocket, req: http.IncomingMessage) => {
    const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    const peerId = url.searchParams.get('lanPeerId')?.trim() || '';
    const cleanups: Array<() => void> = [];
    const sendLanEvent = (payload: LanSocketEvent | { type: string; [k: string]: unknown }) => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify(payload));
      }
    };

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw.toString()) as {
          type?: string;
          code?: string;
          matchId?: string;
        };
        if (msg.type === 'ping') {
          sendLanEvent({ type: 'pong', ts: Date.now() });
          return;
        }
        if (msg.type === 'subscribe_lan_hosts') {
          const unsub = subscribeLanHostList((ev) => sendLanEvent(ev));
          cleanups.push(unsub);
          const snapshot = getDiscoverableLanHostsSnapshot(PORT);
          sendLanEvent({
            type: 'lan_hosts_updated',
            hosts: snapshot.hosts,
            localIps: snapshot.localIps,
          });
          return;
        }
        if (msg.type === 'subscribe_lan_host' && typeof msg.code === 'string') {
          const code = msg.code.trim().toUpperCase();
          const session = lanHosts.get(code);
          if (session?.matchId) {
            const existingMatch = lanMatches.get(session.matchId);
            if (existingMatch) {
              sendLanEvent({ type: 'lan_match_started', code, match: existingMatch });
            }
          } else if (session?.pendingJoiner && session.hostPlayerId === peerId) {
            sendLanEvent({ type: 'lan_join_request', code, joiner: session.pendingJoiner });
          } else if (session?.offerSignal && session.hostPlayerId !== peerId) {
            sendLanEvent({ type: 'lan_webrtc_signal', code, signal: session.offerSignal });
          }
          const unsub = subscribeLanHostRoom(code, (ev) => sendLanEvent(ev));
          cleanups.push(unsub);
          return;
        }
        if (msg.type === 'subscribe_lan_match' && typeof msg.matchId === 'string') {
          const match = lanMatches.get(msg.matchId);
          if (match) {
            sendLanEvent({ type: 'lan_match_state', match });
          }
          const unsub = subscribeLanMatch(msg.matchId, (ev) => sendLanEvent(ev));
          cleanups.push(unsub);
        }
      } catch {
        // ignore invalid LAN WS frame
      }
    });

    const cleanupAll = () => {
      for (const fn of cleanups) fn();
      cleanups.length = 0;
    };
    ws.on('close', cleanupAll);
    ws.on('error', cleanupAll);
  });

  wss.on('connection', (ws: WebSocket, req: http.IncomingMessage) => {
    const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    const actor = resolveOnlineActorFromParts({
      cookieHeader: req.headers.cookie,
      guestHeader: url.searchParams.get('playerId') ?? req.headers['x-cb-player-id'],
      guestNameHeader: url.searchParams.get('playerName') ?? req.headers['x-cb-player-name'],
    });

    const cleanups: Array<() => void> = [];
    const sendJson = (payload: unknown) => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify(payload));
      }
    };

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw.toString()) as {
          type?: string;
          gameId?: string;
          code?: string;
        };

        if (msg.type === 'ping') {
          sendJson({ type: 'pong', ts: Date.now() });
          return;
        }

        if (msg.type === 'subscribe_lobby') {
          const onLobby = () => sendJson({ type: 'lobby_state', ...getPublicLobbySnapshot() });
          lobbySubscribers.add(onLobby);
          cleanups.push(() => lobbySubscribers.delete(onLobby));
          onLobby();
          return;
        }

        if (msg.type === 'subscribe_invite' && typeof msg.code === 'string') {
          const code = msg.code.trim().toUpperCase();
          const invite = privateInvites.get(code);
          if (invite?.gameId) {
            const existing = onlineGames.get(invite.gameId);
            if (existing) {
              sendJson({ type: 'invite_accepted', code, game: existing });
              return;
            }
          }
          const onAccepted = (game: OnlineGameRoom) => {
            sendJson({ type: 'invite_accepted', code, game });
          };
          let set = inviteSubscribers.get(code);
          if (!set) {
            set = new Set();
            inviteSubscribers.set(code, set);
          }
          set.add(onAccepted);
          cleanups.push(() => set?.delete(onAccepted));
          return;
        }

        if (msg.type === 'subscribe_game' && typeof msg.gameId === 'string') {
          const game = onlineGames.get(msg.gameId);
          if (!game) {
            sendJson({ type: 'error', error: 'Game not found' });
            return;
          }
          const onGame = (g: OnlineGameRoom) => sendJson({ type: 'game_state', game: g });
          let set = gameSubscribers.get(game.id);
          if (!set) {
            set = new Set();
            gameSubscribers.set(game.id, set);
          }
          set.add(onGame);
          cleanups.push(() => set?.delete(onGame));
          sendJson({ type: 'game_state', game, actorId: actor?.id ?? null });
        }
      } catch {
        // ignore malformed frame
      }
    });

    ws.on('close', () => {
      for (const fn of cleanups) fn();
      cleanups.length = 0;
    });

    ws.on('error', () => {
      for (const fn of cleanups) fn();
      cleanups.length = 0;
    });
  });

  // Authoritative 1-second timeout sweeper for active timed online & LAN games
  setInterval(() => {
    sweepExpiredOnlineClocks();
    sweepExpiredLanMatchClocks();
  }, 1000).unref();

  // Vite dev middleware or production static serving
  if (process.env.NODE_ENV !== 'production') {
    const hmrDisabled = process.env.DISABLE_HMR === 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: hmrDisabled ? false : { server: httpServer },
        ws: hmrDisabled ? false : { server: httpServer },
      },
      appType: 'spa',
    });
    if (hmrDisabled) {
      app.get('/@vite/client', async (req, res, next) => {
        try {
          const result = await vite.transformRequest(req.originalUrl || '/@vite/client');
          if (!result?.code) {
            next();
            return;
          }
          // Vite 8 still initializes a WebSocket transport even when `server.hmr = false` and
          // `server.ws = false`, attempting a doomed connection to :24678. Plugins like
          // vite-plugin-pwa also call `import.meta.hot.send(...)` in dev. Replace with a no-op
          // transport when HMR is disabled so connect() and send() succeed silently.
          const patched = result.code.replace(
            /const transport = normalizeModuleRunnerTransport\(\(\(\) => \{[\s\S]*?\}\)\(\)\);/,
            'const transport = normalizeModuleRunnerTransport({ async connect() {}, async disconnect() {}, send() {} });',
          );
          res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
          res.setHeader('Cache-Control', 'no-store');
          res.send(patched);
        } catch (err) {
          next(err);
        }
      });
    }
    app.use(vite.middlewares);
  } else {
    app.use(express.static('dist'));
    app.get('*', (_req, res) => {
      res.sendFile('dist/index.html', { root: process.cwd() });
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Chess বাংলা server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Server failed to start:', err);
  process.exit(1);
});
