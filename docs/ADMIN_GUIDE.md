# Admin Guide — Chess বাংলা

## Accessing `/admin`
- Accounts listed in `ADMIN_EMAILS` (or the initial bootstrap user in local preview mode) receive `role: 'admin'`.
- Navigate to `/admin` after signing in to manage platform content and moderation.

## Admin Tabs
1. **Overview**: Registered user count, active paid plans, online room count, lesson count, and puzzle count.
2. **Lessons**: Create bilingual lessons (`new_to_chess`, `beginner`, `intermediate`, `advanced`) and toggle published visibility.
3. **Puzzles**: Create puzzles with live server-side `chess.js` verification of both FEN legality and the full SAN solution sequence.
4. **Achievements**: Inspect achievement catalog codes and XP rewards.
5. **Users**: Suspend or unsuspend non-admin accounts (with self-suspension guard).
6. **Games**: Inspect active and completed online rooms.
7. **Billing**: View subscription summary; plan changes remain strictly driven by verified Stripe webhooks.
8. **Audit & Reports**: Review/dismiss user or game reports and audit security/moderation actions.
