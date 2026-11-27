import test from 'node:test';
import assert from 'node:assert/strict';
import { COACH_ROLES, getCoachRoleConfig } from '../chat/chatRoles';

test('Gemini coach roles map to valid active models and include system instructions', () => {
  assert.equal(getCoachRoleConfig('general').model, 'gemini-4-hydrogen');
  assert.equal(getCoachRoleConfig('general').requiresPaidKey, false);

  assert.equal(getCoachRoleConfig('fast').model, 'gemini-3.1-flash-lite');
  assert.equal(getCoachRoleConfig('fast').requiresPaidKey, false);

  assert.equal(getCoachRoleConfig('interactive').model, 'gemini-4-neon');
  assert.equal(getCoachRoleConfig('interactive').requiresPaidKey, true);

  assert.equal(getCoachRoleConfig('reasoning').model, 'gemini-4-carbon');
  assert.equal(getCoachRoleConfig('reasoning').requiresPaidKey, true);

  for (const cfg of Object.values(COACH_ROLES)) {
    assert.ok(cfg.systemInstruction.length > 20);
    assert.ok(cfg.labelBn.length > 0 && cfg.labelEn.length > 0);
  }
});
