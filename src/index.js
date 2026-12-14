import Resolver from '@forge/resolver';
import {
  publishAuditPacketForIssue,
  recordSignoffAndReaudit,
  runFullIssueAudit,
  runPortfolioAudit,
} from './services/auditOrchestrator';
import {
  listConfluenceSpaces,
  postJiraAuditComment,
  searchConfluenceSops,
} from './services/atlassianClient';
import {
  getAuditIndex,
  getWorkspacePolicy,
  saveWorkspacePolicy,
} from './services/storageService';

const resolver = new Resolver();

resolver.define('getIssueAudit', async ({ payload, context }) => {
  const issueKey = payload?.issueKey || context?.extension?.issue?.key;
  if (!issueKey) {
    throw new Error('Jira issue key not available in resolver context.');
  }
  const [result, spaces] = await Promise.all([
    runFullIssueAudit(issueKey, {
      framework: payload?.framework,
      triggerSource: 'issue-panel',
    }),
    listConfluenceSpaces(15),
  ]);
  return { ...result, spaces };
});

resolver.define('submitSignoff', async ({ payload, context }) => {
  const issueKey = payload?.issueKey || context?.extension?.issue?.key;
  if (!issueKey) {
    throw new Error('Jira issue key is required to record sign-off.');
  }
  return recordSignoffAndReaudit({
    issueKey,
    role: payload?.role,
    rationale: payload?.rationale,
    framework: payload?.framework,
    postComment: true,
  });
});

resolver.define('publishAuditPacket', async ({ payload, context }) => {
  const issueKey = payload?.issueKey || context?.extension?.issue?.key;
  if (!issueKey) {
    throw new Error('Jira issue key is required to publish an audit packet.');
  }
  return publishAuditPacketForIssue({
    issueKey,
    framework: payload?.framework,
    spaceKey: payload?.spaceKey,
  });
});

resolver.define('getPortfolioDashboard', async ({ payload }) => {
  return runPortfolioAudit({
    framework: payload?.framework,
    limit: payload?.limit || 12,
  });
});

resolver.define('getPolicyAndHistory', async () => {
  const [policy, spaces, auditIndex] = await Promise.all([
    getWorkspacePolicy(),
    listConfluenceSpaces(15),
    getAuditIndex(),
  ]);
  return { policy, spaces, auditIndex };
});

resolver.define('updateWorkspacePolicy', async ({ payload }) => {
  const updated = await saveWorkspacePolicy(payload || {});
  return { policy: updated };
});

export const resolverHandler = resolver.getDefinitions();

/**
 * Automatic Jira Issue Trigger Watchdog:
 * Re-evaluates compliance whenever an issue is created or updated,
 * stores an audit trail entry in KVS, and flags critical score regressions.
 */
export async function issueWatchdogHandler(event) {
  const issueKey = event?.issue?.key;
  if (!issueKey) return;

  try {
    const { audit, scoreDelta } = await runFullIssueAudit(issueKey, {
      triggerSource: event.eventType || 'jira-trigger',
    });

    if (scoreDelta <= -10 && audit.verdict === 'BLOCKED_DO_NOT_SHIP') {
      await postJiraAuditComment(
        issueKey,
        'ChangeGuard AI Watchdog — Compliance Regression Detected',
        [
          `Readiness Score dropped by ${Math.abs(scoreDelta)} pts to ${audit.score}/100 (${audit.verdictLabel}).`,
          `Risk Tier: ${audit.riskTier} (${audit.framework})`,
          `Hard Blockers: ${
            audit.hardBlockers.map((b) => `${b.controlId} ${b.name}`).join('; ') || 'Score below gate'
          }`,
        ]
      );
    }
  } catch (error) {
    console.error('ChangeGuard watchdog error:', issueKey, error?.message || error);
  }
}

/**
 * Rovo Agent & Atlassian MCP Action Handlers
 */
export async function evaluateChangeAction(payload) {
  const issueKey = String(payload?.issueKey || '').trim().toUpperCase();
  if (!issueKey) {
    return { error: 'Please provide a valid Jira issueKey (for example PROJ-12).' };
  }
  const { audit, latestPacket } = await runFullIssueAudit(issueKey, {
    framework: payload?.framework,
    triggerSource: 'rovo-or-mcp',
  });
  return {
    issueKey: audit.issueKey,
    summary: audit.summary,
    framework: audit.framework,
    frameworkLabel: audit.frameworkLabel,
    riskTier: audit.riskTier,
    score: audit.score,
    minPassingScore: audit.minPassingScore,
    verdict: audit.verdict,
    verdictLabel: audit.verdictLabel,
    regulatedDomains: audit.regulatedDomains.map((d) => d.label),
    hardBlockers: audit.hardBlockers,
    controls: audit.controls.map((c) => ({
      id: c.id,
      name: c.name,
      status: c.status,
      points: `${c.earnedPoints}/${c.maxPoints}`,
      isHardBlocker: c.isHardBlocker,
      evidence: c.evidence,
    })),
    remediations: audit.remediations,
    matchedSops: audit.sops.map((s) => ({
      title: s.title,
      spaceName: s.spaceName,
      ageDays: s.ageDays,
      isStale: s.isStale,
      url: s.url,
    })),
    signoffs: audit.signoffs,
    latestAuditPacketUrl: latestPacket?.url || null,
    attestationDigest: audit.attestationDigest,
  };
}

export async function searchSopsAction(payload) {
  const rawQuery = String(payload?.query || '').trim();
  if (!rawQuery) {
    return { error: 'Please provide a query string to search Confluence SOPs.' };
  }
  const tokens = rawQuery.split(/\s+/).filter((t) => t.length >= 2);
  const pages = await searchConfluenceSops(tokens, 8);
  return {
    query: rawQuery,
    count: pages.length,
    pages,
  };
}

export async function recordSignoffAction(payload) {
  const issueKey = String(payload?.issueKey || '').trim().toUpperCase();
  if (!issueKey) {
    return { error: 'issueKey is required.' };
  }
  const role = String(payload?.role || 'Compliance').trim();
  const rationale = String(payload?.rationale || '').trim();
  if (!rationale) {
    return { error: 'A concise rationale is required for audit traceability.' };
  }

  const result = await recordSignoffAndReaudit({
    issueKey,
    role,
    rationale,
    approver: 'Rovo / MCP Authorized Reviewer',
    postComment: true,
  });

  return {
    recorded: true,
    issueKey,
    signoff: result.signoff,
    updatedScore: result.audit.score,
    updatedVerdict: result.audit.verdictLabel,
    remainingBlockers: result.audit.hardBlockers,
    attestationDigest: result.audit.attestationDigest,
  };
}

export async function publishPacketAction(payload) {
  const issueKey = String(payload?.issueKey || '').trim().toUpperCase();
  if (!issueKey) {
    return { error: 'issueKey is required.' };
  }
  const { packet, audit } = await publishAuditPacketForIssue({
    issueKey,
    framework: payload?.framework,
    spaceKey: payload?.spaceKey,
    generatedBy: 'ChangeGuard Rovo / MCP Agent',
  });
  return {
    published: true,
    issueKey,
    pageId: packet.id,
    pageTitle: packet.title,
    spaceName: packet.spaceName,
    url: packet.url,
    score: audit.score,
    verdict: audit.verdictLabel,
    attestationDigest: audit.attestationDigest,
  };
}

export async function listBlockedAction(payload) {
  const dashboard = await runPortfolioAudit({
    framework: payload?.framework,
    limit: 15,
  });
  return {
    summary: dashboard.summary,
    blockedOrAtRisk: dashboard.issues.filter((i) => i.verdict !== 'APPROVED_TO_SHIP'),
    approved: dashboard.issues.filter((i) => i.verdict === 'APPROVED_TO_SHIP'),
  };
}
