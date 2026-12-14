import {
  evaluateCompliance,
  extractIssueKeywords,
  normalizeFramework,
} from '../core/complianceEngine';
import { buildConfluenceAuditPacketHtml } from '../core/auditPacketBuilder';
import {
  fetchJiraIssue,
  getCurrentUserDisplayName,
  listConfluenceSpaces,
  postJiraAuditComment,
  publishConfluenceAuditPage,
  searchActiveJiraIssues,
  searchConfluenceSops,
} from './atlassianClient';
import {
  addIssueSignoff,
  getAuditIndex,
  getIssueAuditHistory,
  getIssuePacketRecord,
  getIssueSignoffs,
  getWorkspacePolicy,
  recordAuditSnapshot,
  saveIssuePacketRecord,
} from './storageService';

export async function runFullIssueAudit(issueKey, { framework, triggerSource = 'interactive' } = {}) {
  const [policy, issue, signoffs, latestPacket] = await Promise.all([
    getWorkspacePolicy(),
    fetchJiraIssue(issueKey),
    getIssueSignoffs(issueKey),
    getIssuePacketRecord(issueKey),
  ]);

  const effectiveFramework = framework
    ? normalizeFramework(framework, policy.defaultFramework)
    : undefined;
  const keywords = extractIssueKeywords(issue, effectiveFramework || policy.defaultFramework);
  const sops = await searchConfluenceSops(keywords, 6);

  const audit = evaluateCompliance({
    issue,
    sops,
    signoffs,
    policy,
    framework: effectiveFramework,
  });

  const snapshot = await recordAuditSnapshot(audit, {
    triggerSource,
    packetUrl: latestPacket?.url || null,
  });
  const history = await getIssueAuditHistory(issueKey);

  return {
    audit,
    policy,
    latestPacket,
    history,
    scoreDelta: snapshot.scoreDelta,
  };
}

export async function recordSignoffAndReaudit({
  issueKey,
  role,
  rationale,
  approver,
  framework,
  postComment = true,
}) {
  const validRoles = ['Security', 'Compliance', 'QA', 'CAB'];
  const matchedRole =
    validRoles.find((r) => r.toLowerCase() === String(role || '').trim().toLowerCase()) ||
    'Compliance';

  const resolvedApprover = approver || (await getCurrentUserDisplayName());
  const { entry } = await addIssueSignoff(issueKey, {
    role: matchedRole,
    approver: resolvedApprover,
    rationale,
  });

  const result = await runFullIssueAudit(issueKey, {
    framework,
    triggerSource: `signoff:${matchedRole}`,
  });

  if (postComment) {
    await postJiraAuditComment(
      issueKey,
      `ChangeGuard AI — ${matchedRole} Sign-Off Recorded`,
      [
        `Reviewer: ${entry.approver}`,
        `Rationale: ${entry.rationale}`,
        `Updated Readiness Score: ${result.audit.score}/100 (${result.audit.verdictLabel} · ${result.audit.framework})`,
        `Attestation Digest: ${result.audit.attestationDigest}`,
      ]
    );
  }

  return {
    signoff: entry,
    ...result,
  };
}

export async function publishAuditPacketForIssue({
  issueKey,
  framework,
  spaceKey,
  generatedBy,
}) {
  const result = await runFullIssueAudit(issueKey, {
    framework,
    triggerSource: 'publish-packet',
  });
  const { audit, policy } = result;
  const author = generatedBy || (await getCurrentUserDisplayName());

  const dateStamp = audit.evaluatedAt.slice(0, 10);
  const shortHash = audit.attestationDigest.slice(0, 6);
  const title = `Release Audit Packet — ${audit.issueKey} (${audit.framework} · ${dateStamp} · ${shortHash})`;
  const storageHtml = buildConfluenceAuditPacketHtml(audit, {
    generatedBy: author,
  });

  const targetSpace = spaceKey || policy.defaultConfluenceSpaceKey || '';
  const page = await publishConfluenceAuditPage({
    spaceKey: targetSpace,
    title,
    storageHtml,
  });

  const packetRecord = {
    ...page,
    issueKey: audit.issueKey,
    framework: audit.framework,
    score: audit.score,
    verdict: audit.verdict,
    verdictLabel: audit.verdictLabel,
    attestationDigest: audit.attestationDigest,
  };

  await saveIssuePacketRecord(issueKey, packetRecord);
  await recordAuditSnapshot(audit, {
    triggerSource: 'publish-packet',
    packetUrl: packetRecord.url,
  });

  await postJiraAuditComment(
    issueKey,
    `ChangeGuard AI — Confluence Release Audit Packet Published`,
    [
      `Framework: ${audit.frameworkLabel}`,
      `Verdict: ${audit.verdictLabel} (${audit.score}/100 · Risk: ${audit.riskTier})`,
      `Attestation Digest: ${audit.attestationDigest}`,
    ],
    packetRecord.url,
    `Confluence Page (${packetRecord.spaceName})`
  );

  return {
    packet: packetRecord,
    audit,
  };
}

export async function runPortfolioAudit({ framework, limit = 12 } = {}) {
  const [policy, issues, spaces] = await Promise.all([
    getWorkspacePolicy(),
    searchActiveJiraIssues(limit),
    listConfluenceSpaces(15),
  ]);

  const effectiveFramework = framework
    ? normalizeFramework(framework, policy.defaultFramework)
    : undefined;

  const audited = [];
  for (const issue of issues) {
    const signoffs = await getIssueSignoffs(issue.key);
    const keywords = extractIssueKeywords(issue, effectiveFramework || policy.defaultFramework);
    const sops = await searchConfluenceSops(keywords, 3);
    const packet = await getIssuePacketRecord(issue.key);

    const audit = evaluateCompliance({
      issue,
      sops,
      signoffs,
      policy,
      framework: effectiveFramework,
    });

    await recordAuditSnapshot(audit, {
      triggerSource: 'portfolio-scan',
      packetUrl: packet?.url || null,
    });

    audited.push({
      issueKey: audit.issueKey,
      summary: audit.summary,
      statusName: audit.statusName,
      assigneeName: audit.assigneeName,
      framework: audit.framework,
      riskTier: audit.riskTier,
      score: audit.score,
      verdict: audit.verdict,
      verdictLabel: audit.verdictLabel,
      hardBlockersCount: audit.hardBlockers.length,
      topBlocker: audit.hardBlockers[0]?.name || audit.remediations[0] || 'Ready to ship',
      attestationDigest: audit.attestationDigest,
      packetUrl: packet?.url || null,
    });
  }

  const riskRank = { CRITICAL: 4, HIGH: 3, MODERATE: 2, LOW: 1 };
  audited.sort((a, b) => {
    if (a.verdict !== b.verdict) {
      const vRank = { BLOCKED_DO_NOT_SHIP: 3, NEEDS_REMEDIATION: 2, APPROVED_TO_SHIP: 1 };
      return (vRank[b.verdict] || 0) - (vRank[a.verdict] || 0);
    }
    if (riskRank[b.riskTier] !== riskRank[a.riskTier]) {
      return (riskRank[b.riskTier] || 0) - (riskRank[a.riskTier] || 0);
    }
    return a.score - b.score;
  });

  const total = audited.length;
  const approvedCount = audited.filter((x) => x.verdict === 'APPROVED_TO_SHIP').length;
  const blockedCount = audited.filter((x) => x.verdict === 'BLOCKED_DO_NOT_SHIP').length;
  const remediationCount = audited.filter((x) => x.verdict === 'NEEDS_REMEDIATION').length;
  const averageScore =
    total > 0 ? Math.round(audited.reduce((sum, x) => sum + x.score, 0) / total) : 0;

  return {
    policy,
    spaces,
    summary: {
      total,
      approvedCount,
      blockedCount,
      remediationCount,
      averageScore,
    },
    issues: audited,
    recentIndex: await getAuditIndex(),
  };
}
