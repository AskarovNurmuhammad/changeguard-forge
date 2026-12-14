import { kvs } from '@forge/kvs';
import { normalizeFramework } from '../core/complianceEngine';

const POLICY_KEY = 'cg:policy:v1';
const AUDIT_INDEX_KEY = 'cg:audit-index:v1';

export const DEFAULT_POLICY = {
  defaultFramework: 'SOC2',
  minPassingScore: 80,
  maxSopAgeDays: 180,
  requireDualSignoffOnCritical: true,
  defaultConfluenceSpaceKey: '',
};

export async function getWorkspacePolicy() {
  const stored = await kvs.get(POLICY_KEY);
  if (!stored || typeof stored !== 'object') {
    return { ...DEFAULT_POLICY };
  }
  return {
    ...DEFAULT_POLICY,
    ...stored,
    defaultFramework: normalizeFramework(stored.defaultFramework, DEFAULT_POLICY.defaultFramework),
  };
}

export async function saveWorkspacePolicy(nextPolicy) {
  const current = await getWorkspacePolicy();
  const minScore = Number(nextPolicy.minPassingScore);
  const maxAge = Number(nextPolicy.maxSopAgeDays);

  const merged = {
    defaultFramework: normalizeFramework(nextPolicy.defaultFramework, current.defaultFramework),
    minPassingScore:
      Number.isFinite(minScore) && minScore >= 50 && minScore <= 100
        ? Math.round(minScore)
        : current.minPassingScore,
    maxSopAgeDays:
      Number.isFinite(maxAge) && maxAge >= 30 && maxAge <= 730
        ? Math.round(maxAge)
        : current.maxSopAgeDays,
    requireDualSignoffOnCritical:
      typeof nextPolicy.requireDualSignoffOnCritical === 'boolean'
        ? nextPolicy.requireDualSignoffOnCritical
        : current.requireDualSignoffOnCritical,
    defaultConfluenceSpaceKey:
      typeof nextPolicy.defaultConfluenceSpaceKey === 'string'
        ? nextPolicy.defaultConfluenceSpaceKey.trim()
        : current.defaultConfluenceSpaceKey,
    updatedAt: new Date().toISOString(),
  };

  await kvs.set(POLICY_KEY, merged);
  return merged;
}

export async function getIssueSignoffs(issueKey) {
  const list = await kvs.get(`cg:signoffs:${issueKey}`);
  return Array.isArray(list) ? list : [];
}

export async function addIssueSignoff(issueKey, { role, approver, rationale }) {
  const existing = await getIssueSignoffs(issueKey);
  const entry = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    role: String(role || 'Compliance').trim(),
    approver: String(approver || 'Jira Reviewer').trim(),
    rationale: String(rationale || 'Verified compliance controls').trim(),
    recordedAt: new Date().toISOString(),
  };
  const updated = [entry, ...existing].slice(0, 25);
  await kvs.set(`cg:signoffs:${issueKey}`, updated);
  return { entry, signoffs: updated };
}

export async function getIssueAuditHistory(issueKey) {
  const history = await kvs.get(`cg:history:${issueKey}`);
  return Array.isArray(history) ? history : [];
}

export async function recordAuditSnapshot(audit, extra = {}) {
  const summaryItem = {
    issueKey: audit.issueKey,
    summary: audit.summary,
    framework: audit.framework,
    score: audit.score,
    riskTier: audit.riskTier,
    verdict: audit.verdict,
    verdictLabel: audit.verdictLabel,
    hardBlockersCount: audit.hardBlockers.length,
    attestationDigest: audit.attestationDigest,
    evaluatedAt: audit.evaluatedAt,
    triggerSource: extra.triggerSource || 'interactive',
    packetUrl: extra.packetUrl || null,
  };

  const prevHistory = await getIssueAuditHistory(audit.issueKey);
  const previousScore = prevHistory[0]?.score ?? null;
  const scoreDelta = previousScore !== null ? audit.score - previousScore : 0;
  const snapshotWithDelta = { ...summaryItem, scoreDelta };

  await kvs.set(`cg:history:${audit.issueKey}`, [snapshotWithDelta, ...prevHistory].slice(0, 20));

  const index = (await kvs.get(AUDIT_INDEX_KEY)) || [];
  const filtered = Array.isArray(index)
    ? index.filter((item) => item.issueKey !== audit.issueKey)
    : [];
  const nextIndex = [snapshotWithDelta, ...filtered].slice(0, 50);
  await kvs.set(AUDIT_INDEX_KEY, nextIndex);

  return snapshotWithDelta;
}

export async function getAuditIndex() {
  const index = await kvs.get(AUDIT_INDEX_KEY);
  return Array.isArray(index) ? index : [];
}

export async function getIssuePacketRecord(issueKey) {
  return (await kvs.get(`cg:packet:${issueKey}`)) || null;
}

export async function saveIssuePacketRecord(issueKey, packetRecord) {
  await kvs.set(`cg:packet:${issueKey}`, packetRecord);
  return packetRecord;
}
