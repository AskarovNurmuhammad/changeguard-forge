import crypto from 'node:crypto';

export const SUPPORTED_FRAMEWORKS = ['SOC2', 'HIPAA', 'PCI-DSS', 'ISO27001'];

export const FRAMEWORK_META = {
  SOC2: {
    code: 'SOC2',
    label: 'SOC 2 Type II (Change Management CC8.1)',
    mandatoryHighRiskRoles: ['Security', 'QA'],
    sopKeywords: ['change management', 'rollback', 'runbook', 'security', 'soc2', 'deployment'],
  },
  HIPAA: {
    code: 'HIPAA',
    label: 'HIPAA Security Rule (164.312 ePHI Safeguards)',
    mandatoryHighRiskRoles: ['Security', 'Compliance'],
    sopKeywords: ['hipaa', 'phi', 'patient', 'clinical', 'rollback', 'privacy', 'encryption'],
  },
  'PCI-DSS': {
    code: 'PCI-DSS',
    label: 'PCI-DSS v4.0 (Req. 6.5 Change & Payment Control)',
    mandatoryHighRiskRoles: ['Security', 'Compliance', 'QA'],
    sopKeywords: ['pci', 'payment', 'cardholder', 'ledger', 'rollback', 'security', 'release'],
  },
  ISO27001: {
    code: 'ISO27001',
    label: 'ISO/IEC 27001:2022 (Annex A.8.32 Change Mgmt)',
    mandatoryHighRiskRoles: ['Security', 'CAB'],
    sopKeywords: ['iso', 'change control', 'rollback', 'risk', 'runbook', 'policy'],
  },
};

const DOMAIN_RULES = [
  {
    id: 'HIPAA_PHI',
    label: 'Healthcare / ePHI (HIPAA)',
    weight: 35,
    recommendedFramework: 'HIPAA',
    pattern: /\b(hipaa|ephi|phi|patient|clinical|medical|ehr|emr|fhir|hl7|diagnosis|prescription|telehealth)\b/i,
  },
  {
    id: 'PCI_PAYMENT',
    label: 'Payments / Cardholder Data (PCI-DSS)',
    weight: 35,
    recommendedFramework: 'PCI-DSS',
    pattern: /\b(pci|pci-dss|cardholder|pan|cvv|stripe|adyen|checkout|payment|billing|ledger|ach|wire|settlement|refund|payout|wallet)\b/i,
  },
  {
    id: 'PRIVACY_PII',
    label: 'Personal Data / Privacy (GDPR / ISO 27001)',
    weight: 25,
    recommendedFramework: 'ISO27001',
    pattern: /\b(pii|gdpr|ccpa|ssn|passport|kyc|aml|consent|retention|erasure|export|customer data|personal data)\b/i,
  },
  {
    id: 'AUTH_SECURITY',
    label: 'Identity, Auth & Cryptography (SOC 2)',
    weight: 25,
    recommendedFramework: 'SOC2',
    pattern: /\b(auth|oauth|sso|saml|jwt|rbac|iam|permission|role|encrypt|kms|secret|token|certificate|mfa|firewall|acl)\b/i,
  },
  {
    id: 'DATA_INFRA',
    label: 'Production Schema / Core Infrastructure',
    weight: 20,
    recommendedFramework: 'SOC2',
    pattern: /\b(migration|schema|database|postgres|mysql|dynamodb|terraform|kubernetes|k8s|prod|production|cutover|failover|dns|gateway)\b/i,
  },
];

export function normalizeFramework(input, fallback = 'SOC2') {
  if (!input || typeof input !== 'string') return fallback;
  const cleaned = input.trim().toUpperCase().replace(/[\s_]+/g, '-');
  if (cleaned === 'SOC-2' || cleaned === 'SOC2') return 'SOC2';
  if (cleaned === 'HIPAA') return 'HIPAA';
  if (cleaned === 'PCI' || cleaned === 'PCIDSS' || cleaned === 'PCI-DSS') return 'PCI-DSS';
  if (cleaned === 'ISO' || cleaned === 'ISO-27001' || cleaned === 'ISO27001') return 'ISO27001';
  return fallback;
}

/**
 * Extracts readable plain text from Atlassian Document Format (ADF) JSON or raw strings.
 */
export function extractPlainTextFromAdf(node) {
  if (!node) return '';
  if (typeof node === 'string') return node;
  if (Array.isArray(node)) {
    return node.map(extractPlainTextFromAdf).filter(Boolean).join('\n');
  }
  if (typeof node === 'object') {
    if (typeof node.text === 'string') {
      return node.text;
    }
    if (node.type === 'hardBreak') {
      return '\n';
    }
    if (Array.isArray(node.content)) {
      const sep = node.type === 'paragraph' || node.type === 'heading' ? '' : '\n';
      return node.content.map(extractPlainTextFromAdf).filter(Boolean).join(sep);
    }
  }
  return '';
}

export function detectRegulatedDomains(corpus) {
  const matched = [];
  for (const rule of DOMAIN_RULES) {
    const matches = corpus.match(new RegExp(rule.pattern.source, 'gi')) || [];
    if (matches.length > 0) {
      const uniqueHits = [...new Set(matches.map((m) => m.toLowerCase()))].slice(0, 6);
      matched.push({
        id: rule.id,
        label: rule.label,
        weight: rule.weight,
        recommendedFramework: rule.recommendedFramework,
        hits: uniqueHits,
      });
    }
  }
  return matched;
}

export function extractIssueKeywords(issue, framework = 'SOC2') {
  const summary = issue?.fields?.summary || '';
  const labels = Array.isArray(issue?.fields?.labels) ? issue.fields.labels : [];
  const components = Array.isArray(issue?.fields?.components)
    ? issue.fields.components.map((c) => c.name).filter(Boolean)
    : [];

  const stopWords = new Set([
    'the', 'and', 'for', 'with', 'that', 'this', 'from', 'into', 'update', 'fix',
    'add', 'new', 'change', 'issue', 'task', 'story', 'bug', 'jira', 'when', 'make',
  ]);

  const rawTokens = `${summary} ${labels.join(' ')} ${components.join(' ')}`
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !stopWords.has(w));

  const fwMeta = FRAMEWORK_META[normalizeFramework(framework)] || FRAMEWORK_META.SOC2;
  const combined = [...new Set([...rawTokens.slice(0, 5), ...fwMeta.sopKeywords.slice(0, 2)])];
  return combined.slice(0, 6);
}

function isDoneStatus(statusObj) {
  if (!statusObj) return false;
  const cat = statusObj.statusCategory?.key?.toLowerCase();
  if (cat === 'done') return true;
  const name = (statusObj.name || '').toLowerCase();
  return /\b(done|closed|resolved|verified|released|approved)\b/.test(name);
}

function computeRiskTier(domains, priorityName, issueTypeName) {
  const domainWeight = domains.reduce((sum, d) => sum + d.weight, 0);
  const p = (priorityName || '').toLowerCase();
  const priorityBoost =
    p.includes('highest') || p.includes('critical') || p.includes('blocker')
      ? 25
      : p.includes('high')
        ? 15
        : p.includes('medium')
          ? 5
          : 0;
  const typeBoost = /incident|security|change|release/i.test(issueTypeName || '') ? 10 : 0;
  const riskScore = Math.min(100, domainWeight + priorityBoost + typeBoost);

  if (riskScore >= 60) return { riskTier: 'CRITICAL', riskScore };
  if (riskScore >= 35) return { riskTier: 'HIGH', riskScore };
  if (riskScore >= 15) return { riskTier: 'MODERATE', riskScore };
  return { riskTier: 'LOW', riskScore };
}

export function computeAttestationDigest(payload) {
  const canonical = JSON.stringify(payload);
  return crypto.createHash('sha256').update(canonical).digest('hex').slice(0, 16).toUpperCase();
}

/**
 * Evaluates a Jira issue + Confluence SOP context + stored sign-offs against
 * an 8-control regulated release gate.
 */
export function evaluateCompliance({
  issue,
  sops = [],
  signoffs = [],
  policy = {},
  framework,
  now = new Date(),
}) {
  const activePolicy = {
    defaultFramework: normalizeFramework(policy.defaultFramework || 'SOC2'),
    minPassingScore: typeof policy.minPassingScore === 'number' ? policy.minPassingScore : 80,
    maxSopAgeDays: typeof policy.maxSopAgeDays === 'number' ? policy.maxSopAgeDays : 180,
    requireDualSignoffOnCritical:
      typeof policy.requireDualSignoffOnCritical === 'boolean'
        ? policy.requireDualSignoffOnCritical
        : true,
  };

  const fields = issue?.fields || {};
  const issueKey = issue?.key || 'UNKNOWN';
  const summary = fields.summary || 'Untitled Change Request';
  const descriptionText = extractPlainTextFromAdf(fields.description);
  const comments = Array.isArray(fields.comment?.comments) ? fields.comment.comments : [];
  const commentsText = comments.map((c) => extractPlainTextFromAdf(c.body)).join('\n');
  const labels = Array.isArray(fields.labels) ? fields.labels : [];
  const components = Array.isArray(fields.components)
    ? fields.components.map((c) => c.name).filter(Boolean)
    : [];
  const priorityName = fields.priority?.name || 'Medium';
  const statusName = fields.status?.name || 'Unknown';
  const issueTypeName = fields.issuetype?.name || 'Task';
  const assigneeName = fields.assignee?.displayName || null;

  const fullCorpus = [
    summary,
    descriptionText,
    commentsText,
    labels.join(' '),
    components.join(' '),
  ]
    .filter(Boolean)
    .join('\n');

  const domains = detectRegulatedDomains(fullCorpus);
  const autoFramework = domains[0]?.recommendedFramework || activePolicy.defaultFramework;
  const resolvedFramework = normalizeFramework(framework || autoFramework, activePolicy.defaultFramework);
  const fwMeta = FRAMEWORK_META[resolvedFramework];

  const { riskTier, riskScore } = computeRiskTier(domains, priorityName, issueTypeName);
  const normalizedSignoffs = Array.isArray(signoffs) ? signoffs : [];
  const approvedRoles = new Set(
    normalizedSignoffs.map((s) => (s.role || '').trim().toLowerCase())
  );

  // Control C1: Change Scope & Context (15 pts)
  const descLen = descriptionText.trim().length;
  const hasAcceptanceOrScope =
    /\b(scope|impact|acceptance criteria|affected|service|system|endpoint|user impact|behavior)\b/i.test(
      descriptionText
    );
  const c1Points = descLen >= 100 && hasAcceptanceOrScope ? 15 : descLen >= 45 ? 9 : 0;
  const c1 = {
    id: 'C1',
    name: 'Change Scope & Impact Context',
    maxPoints: 15,
    earnedPoints: c1Points,
    status: c1Points === 15 ? 'PASS' : c1Points > 0 ? 'WARN' : 'FAIL',
    isHardBlocker: false,
    evidence:
      c1Points === 15
        ? `Detailed description (${descLen} chars) with explicit scope/impact context.`
        : descLen >= 45
          ? `Description present (${descLen} chars) but lacks explicit affected-system or acceptance criteria.`
          : `Description is too brief (${descLen} chars) for audit traceability.`,
    remediation:
      c1Points < 15
        ? 'Add affected systems, blast radius, and clear acceptance criteria in the Jira description.'
        : null,
  };

  // Control C2: Rollback & Recovery Plan (15 pts) — HARD BLOCKER on HIGH/CRITICAL
  const hasRollbackSignal =
    /\b(rollback|roll back|revert|feature flag|kill switch|canary|blue-green|backup|restore|fallback|downgrade|undo plan)\b/i.test(
      fullCorpus
    );
  const c2Points = hasRollbackSignal ? 15 : 0;
  const c2HardBlock = !hasRollbackSignal && (riskTier === 'CRITICAL' || riskTier === 'HIGH');
  const c2 = {
    id: 'C2',
    name: 'Rollback & Recovery Plan',
    maxPoints: 15,
    earnedPoints: c2Points,
    status: hasRollbackSignal ? 'PASS' : 'FAIL',
    isHardBlocker: c2HardBlock,
    evidence: hasRollbackSignal
      ? 'Rollback, feature-flag, or recovery procedure detected in issue context.'
      : 'No rollback, revert, or recovery strategy found in description or comments.',
    remediation: hasRollbackSignal
      ? null
      : 'Document exact rollback steps (or feature-flag kill switch + DB backup/restore path) in Jira.',
  };

  // Control C3: Security & Privacy Review (15 pts)
  const hasSecurityText =
    /\b(security review|threat model|least privilege|encrypted|encryption|redacted|anonymized|audit log|masking|sanitized|access control|penetration|sast|dast)\b/i.test(
      fullCorpus
    );
  const hasSecuritySignoff = approvedRoles.has('security');
  const c3Points = hasSecuritySignoff ? 15 : hasSecurityText ? 11 : 0;
  const c3HardBlock = riskTier === 'CRITICAL' && !hasSecuritySignoff && !hasSecurityText;
  const c3 = {
    id: 'C3',
    name: 'Security & Data Privacy Controls',
    maxPoints: 15,
    earnedPoints: c3Points,
    status: c3Points >= 15 ? 'PASS' : c3Points > 0 ? 'WARN' : 'FAIL',
    isHardBlocker: c3HardBlock,
    evidence: hasSecuritySignoff
      ? 'Formal Security sign-off recorded in ChangeGuard KVS.'
      : hasSecurityText
        ? 'Security/privacy safeguards noted in Jira, but no formal Security sign-off recorded yet.'
        : 'No security control analysis, data classification, or Security sign-off detected.',
    remediation:
      c3Points < 15
        ? 'Document data sensitivity/encryption safeguards and record a Security sign-off.'
        : null,
  };

  // Control C4: Verification & QA Evidence (15 pts)
  const hasQaText =
    /\b(test plan|unit test|integration test|e2e|qa verified|staging|smoke test|regression|validation|test evidence|verified on staging)\b/i.test(
      fullCorpus
    );
  const hasQaSignoff = approvedRoles.has('qa');
  const c4Points = hasQaSignoff ? 15 : hasQaText ? 11 : 0;
  const c4 = {
    id: 'C4',
    name: 'Verification & QA Evidence',
    maxPoints: 15,
    earnedPoints: c4Points,
    status: c4Points >= 15 ? 'PASS' : c4Points > 0 ? 'WARN' : 'FAIL',
    isHardBlocker: false,
    evidence: hasQaSignoff
      ? 'Formal QA verification sign-off recorded in ChangeGuard KVS.'
      : hasQaText
        ? 'Testing or staging evidence mentioned in issue; formal QA sign-off optional for lower risk.'
        : 'No test plan, automated test evidence, or staging verification recorded.',
    remediation:
      c4Points < 15
        ? 'Attach staging/test verification results and record a QA sign-off.'
        : null,
  };

  // Control C5: Dependency & Blocker Hygiene (10 pts) — HARD BLOCKER if unresolved inward blocker exists
  const links = Array.isArray(fields.issuelinks) ? fields.issuelinks : [];
  const unresolvedBlockers = [];
  for (const link of links) {
    const inwardDesc = (link.type?.inward || '').toLowerCase();
    if (link.inwardIssue && inwardDesc.includes('blocked') && !isDoneStatus(link.inwardIssue.fields?.status)) {
      unresolvedBlockers.push({
        key: link.inwardIssue.key,
        summary: link.inwardIssue.fields?.summary || '',
        status: link.inwardIssue.fields?.status?.name || 'Open',
      });
    }
  }
  const subtasks = Array.isArray(fields.subtasks) ? fields.subtasks : [];
  const openSubtasks = subtasks.filter((st) => !isDoneStatus(st.fields?.status));
  const c5Points = unresolvedBlockers.length > 0 ? 0 : openSubtasks.length > 0 ? 5 : 10;
  const c5 = {
    id: 'C5',
    name: 'Dependency & Blocker Hygiene',
    maxPoints: 10,
    earnedPoints: c5Points,
    status: c5Points === 10 ? 'PASS' : c5Points > 0 ? 'WARN' : 'FAIL',
    isHardBlocker: unresolvedBlockers.length > 0,
    evidence:
      unresolvedBlockers.length > 0
        ? `Blocked by ${unresolvedBlockers.length} unresolved Jira issue(s): ${unresolvedBlockers.map((b) => b.key).join(', ')}.`
        : openSubtasks.length > 0
          ? `${openSubtasks.length} subtask(s) still open (${openSubtasks.map((s) => s.key).join(', ')}).`
          : 'Zero unresolved blocking links or open subtasks.',
    remediation:
      unresolvedBlockers.length > 0
        ? `Resolve blocking issue(s) (${unresolvedBlockers.map((b) => b.key).join(', ')}) before shipping.`
        : openSubtasks.length > 0
          ? 'Complete remaining open subtasks or descope them to a follow-up ticket.'
          : null,
  };

  // Control C6: Confluence SOP & Runbook Alignment (10 pts)
  const validSops = Array.isArray(sops) ? sops : [];
  const nowMs = now.getTime();
  const enrichedSops = validSops.map((page) => {
    const updatedMs = page.lastUpdated ? Date.parse(page.lastUpdated) : NaN;
    const ageDays = Number.isFinite(updatedMs)
      ? Math.max(0, Math.round((nowMs - updatedMs) / (1000 * 60 * 60 * 24)))
      : null;
    const isStale = ageDays !== null && ageDays > activePolicy.maxSopAgeDays;
    return { ...page, ageDays, isStale };
  });
  const freshSops = enrichedSops.filter((p) => !p.isStale);
  const c6Points = freshSops.length > 0 ? 10 : enrichedSops.length > 0 ? 5 : 0;
  const c6 = {
    id: 'C6',
    name: 'Confluence SOP & Runbook Alignment',
    maxPoints: 10,
    earnedPoints: c6Points,
    status: c6Points === 10 ? 'PASS' : c6Points > 0 ? 'WARN' : 'FAIL',
    isHardBlocker: false,
    evidence:
      freshSops.length > 0
        ? `Aligned with ${freshSops.length} current Confluence SOP/doc page(s) (e.g., "${freshSops[0].title}").`
        : enrichedSops.length > 0
          ? `Found ${enrichedSops.length} Confluence doc(s), but all are stale (>${activePolicy.maxSopAgeDays} days old).`
          : 'No matching Confluence SOP, ADR, or runbook found for this change.',
    remediation:
      c6Points < 10
        ? 'Link or refresh the relevant Confluence runbook/SOP, or publish a ChangeGuard Release Audit Packet.'
        : null,
  };

  // Control C7: Owner Accountability & Traceability (10 pts)
  const hasAssignee = Boolean(assigneeName);
  const hasLabelsOrComponent = labels.length > 0 || components.length > 0;
  const c7Points = hasAssignee && hasLabelsOrComponent ? 10 : hasAssignee ? 6 : 0;
  const c7 = {
    id: 'C7',
    name: 'Owner Accountability & Traceability',
    maxPoints: 10,
    earnedPoints: c7Points,
    status: c7Points === 10 ? 'PASS' : c7Points > 0 ? 'WARN' : 'FAIL',
    isHardBlocker: false,
    evidence:
      c7Points === 10
        ? `Assigned to ${assigneeName} with structured labels/components.`
        : hasAssignee
          ? `Assigned to ${assigneeName}, but missing labels or component classification.`
          : 'Issue has no assigned owner responsible for release verification.',
    remediation:
      c7Points < 10
        ? 'Assign a single accountable release owner and add a domain/service label or component.'
        : null,
  };

  // Control C8: Formal Governance Sign-Off (CAB / Compliance) (10 pts)
  const requiredRoles =
    riskTier === 'CRITICAL' && activePolicy.requireDualSignoffOnCritical
      ? fwMeta.mandatoryHighRiskRoles.slice(0, 2)
      : riskTier === 'HIGH'
        ? [fwMeta.mandatoryHighRiskRoles[0]]
        : [];
  const missingRoles = requiredRoles.filter((r) => !approvedRoles.has(r.toLowerCase()));
  const c8Points =
    requiredRoles.length === 0
      ? normalizedSignoffs.length > 0
        ? 10
        : 8
      : missingRoles.length === 0
        ? 10
        : normalizedSignoffs.length > 0
          ? 4
          : 0;
  const c8HardBlock = riskTier === 'CRITICAL' && missingRoles.length > 0;
  const c8 = {
    id: 'C8',
    name: 'Formal Governance Sign-Off (CAB / Compliance)',
    maxPoints: 10,
    earnedPoints: c8Points,
    status: c8Points >= 8 ? 'PASS' : c8Points > 0 ? 'WARN' : 'FAIL',
    isHardBlocker: c8HardBlock,
    evidence:
      requiredRoles.length === 0
        ? normalizedSignoffs.length > 0
          ? `${normalizedSignoffs.length} optional sign-off(s) recorded.`
          : `Low/Moderate risk (${riskTier}): formal CAB sign-off optional.`
        : missingRoles.length === 0
          ? `All required ${resolvedFramework} sign-offs satisfied (${requiredRoles.join(', ')}).`
          : `Missing mandatory ${resolvedFramework} sign-off role(s) for ${riskTier} risk: ${missingRoles.join(', ')}.`,
    remediation:
      missingRoles.length > 0
        ? `Record formal sign-off(s) for role(s): ${missingRoles.join(', ')}.`
        : null,
  };

  const controls = [c1, c2, c3, c4, c5, c6, c7, c8];
  const score = controls.reduce((sum, c) => sum + c.earnedPoints, 0);
  const hardBlockers = controls.filter((c) => c.isHardBlocker);
  const remediations = controls.map((c) => c.remediation).filter(Boolean);

  let verdict = 'APPROVED_TO_SHIP';
  let verdictLabel = 'Approved to Ship';
  if (hardBlockers.length > 0 || score < 55) {
    verdict = 'BLOCKED_DO_NOT_SHIP';
    verdictLabel = 'Blocked — Do Not Ship';
  } else if (score < activePolicy.minPassingScore) {
    verdict = 'NEEDS_REMEDIATION';
    verdictLabel = 'Needs Remediation';
  }

  const evaluatedAt = now.toISOString();
  const attestationDigest = computeAttestationDigest({
    issueKey,
    resolvedFramework,
    score,
    verdict,
    riskTier,
    signoffsCount: normalizedSignoffs.length,
    sopsCount: enrichedSops.length,
    evaluatedAt,
  });

  return {
    issueKey,
    summary,
    statusName,
    priorityName,
    issueTypeName,
    assigneeName: assigneeName || 'Unassigned',
    framework: resolvedFramework,
    frameworkLabel: fwMeta.label,
    riskTier,
    riskScore,
    score,
    minPassingScore: activePolicy.minPassingScore,
    verdict,
    verdictLabel,
    regulatedDomains: domains,
    controls,
    hardBlockers: hardBlockers.map((b) => ({
      controlId: b.id,
      name: b.name,
      reason: b.evidence,
      remediation: b.remediation,
    })),
    unresolvedBlockers,
    openSubtasksCount: openSubtasks.length,
    sops: enrichedSops,
    signoffs: normalizedSignoffs,
    remediations,
    evaluatedAt,
    attestationDigest,
  };
}
