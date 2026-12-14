export function escapeXml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function statusMacro(colour, title) {
  return `<ac:structured-macro ac:name="status"><ac:parameter ac:name="colour">${escapeXml(
    colour
  )}</ac:parameter><ac:parameter ac:name="title">${escapeXml(title)}</ac:parameter></ac:structured-macro>`;
}

function verdictColour(verdict) {
  if (verdict === 'APPROVED_TO_SHIP') return 'Green';
  if (verdict === 'NEEDS_REMEDIATION') return 'Yellow';
  return 'Red';
}

function controlColour(status) {
  if (status === 'PASS') return 'Green';
  if (status === 'WARN') return 'Yellow';
  return 'Red';
}

function riskColour(tier) {
  if (tier === 'CRITICAL') return 'Red';
  if (tier === 'HIGH') return 'Yellow';
  if (tier === 'MODERATE') return 'Blue';
  return 'Green';
}

/**
 * Generates valid Confluence Storage Format XHTML for a tamper-evident Release Audit Packet.
 */
export function buildConfluenceAuditPacketHtml(audit, { issueUrl, generatedBy = 'ChangeGuard AI' } = {}) {
  const controlRows = audit.controls
    .map(
      (c) => `<tr>
        <td><strong>${escapeXml(c.id)}</strong></td>
        <td>${escapeXml(c.name)}</td>
        <td>${statusMacro(controlColour(c.status), c.status)}${
          c.isHardBlocker ? ' <strong>[HARD BLOCKER]</strong>' : ''
        }</td>
        <td>${escapeXml(`${c.earnedPoints} / ${c.maxPoints}`)}</td>
        <td>${escapeXml(c.evidence)}</td>
      </tr>`
    )
    .join('\n');

  const signoffRows =
    audit.signoffs.length > 0
      ? audit.signoffs
          .map(
            (s) => `<tr>
              <td><strong>${escapeXml(s.role)}</strong></td>
              <td>${escapeXml(s.approver || 'Authorized Reviewer')}</td>
              <td>${escapeXml(s.rationale)}</td>
              <td>${escapeXml(s.recordedAt)}</td>
            </tr>`
          )
          .join('\n')
      : `<tr><td colspan="4"><em>No formal sign-offs recorded at packet generation time.</em></td></tr>`;

  const sopItems =
    audit.sops.length > 0
      ? `<ul>${audit.sops
          .map(
            (p) =>
              `<li>${
                p.url
                  ? `<a href="${escapeXml(p.url)}">${escapeXml(p.title)}</a>`
                  : escapeXml(p.title)
              } (${escapeXml(p.spaceName || p.spaceKey || 'Confluence')}${
                p.ageDays !== null ? `, updated ${p.ageDays}d ago` : ''
              }${p.isStale ? ' — STALE' : ''})</li>`
          )
          .join('')}</ul>`
      : '<p><em>No matching Confluence SOP pages were found during this audit.</em></p>';

  const remediationList =
    audit.remediations.length > 0
      ? `<ol>${audit.remediations.map((r) => `<li>${escapeXml(r)}</li>`).join('')}</ol>`
      : '<p>All release controls satisfied — no outstanding remediation items.</p>';

  const domainsSummary =
    audit.regulatedDomains.length > 0
      ? audit.regulatedDomains.map((d) => `${d.label} (${d.hits.join(', ')})`).join('; ')
      : 'Standard Enterprise Change Control';

  const issueLinkHtml = issueUrl
    ? `<a href="${escapeXml(issueUrl)}">${escapeXml(audit.issueKey)}</a>`
    : escapeXml(audit.issueKey);

  return `<ac:structured-macro ac:name="info">
  <ac:rich-text-body>
    <p><strong>ChangeGuard AI — Automated Release Audit Packet</strong></p>
    <p>Verdict: ${statusMacro(verdictColour(audit.verdict), audit.verdictLabel)} &nbsp;|&nbsp;
       Readiness Score: <strong>${escapeXml(audit.score)} / 100</strong> (Gate: ${escapeXml(audit.minPassingScore)}) &nbsp;|&nbsp;
       Risk Tier: ${statusMacro(riskColour(audit.riskTier), audit.riskTier)} &nbsp;|&nbsp;
       Attestation Digest: <code>${escapeXml(audit.attestationDigest)}</code></p>
  </ac:rich-text-body>
</ac:structured-macro>

<h2>1. Change Metadata</h2>
<table>
  <tbody>
    <tr><th>Jira Issue</th><td>${issueLinkHtml} — ${escapeXml(audit.summary)}</td></tr>
    <tr><th>Framework Applied</th><td>${escapeXml(audit.frameworkLabel)}</td></tr>
    <tr><th>Detected Regulated Domains</th><td>${escapeXml(domainsSummary)}</td></tr>
    <tr><th>Release Owner / Status</th><td>${escapeXml(audit.assigneeName)} · ${escapeXml(audit.statusName)} (${escapeXml(audit.priorityName)})</td></tr>
    <tr><th>Evaluated At (UTC)</th><td>${escapeXml(audit.evaluatedAt)} by ${escapeXml(generatedBy)}</td></tr>
    <tr><th>SHA-256 Attestation Digest</th><td><code>${escapeXml(audit.attestationDigest)}</code></td></tr>
  </tbody>
</table>

<h2>2. 8-Control Compliance Evaluation</h2>
<table>
  <thead>
    <tr>
      <th>ID</th>
      <th>Control</th>
      <th>Status</th>
      <th>Points</th>
      <th>Audit Evidence</th>
    </tr>
  </thead>
  <tbody>
    ${controlRows}
  </tbody>
</table>

<h2>3. Recorded Governance Sign-Offs</h2>
<table>
  <thead>
    <tr>
      <th>Role</th>
      <th>Reviewer</th>
      <th>Rationale / Evidence</th>
      <th>Timestamp (UTC)</th>
    </tr>
  </thead>
  <tbody>
    ${signoffRows}
  </tbody>
</table>

<h2>4. Linked Confluence SOPs &amp; Runbooks</h2>
${sopItems}

<h2>5. Required Remediation Actions</h2>
${remediationList}`;
}

/**
 * Builds an Atlassian Document Format (ADF) comment for posting back to Jira.
 */
export function buildJiraAuditCommentAdf(heading, lines, linkUrl, linkLabel) {
  const content = [
    {
      type: 'paragraph',
      content: [
        {
          type: 'text',
          text: heading,
          marks: [{ type: 'strong' }],
        },
      ],
    },
    ...lines.map((line) => ({
      type: 'paragraph',
      content: [{ type: 'text', text: line }],
    })),
  ];

  if (linkUrl) {
    content.push({
      type: 'paragraph',
      content: [
        { type: 'text', text: `${linkLabel || 'Audit Packet'}: ` },
        {
          type: 'text',
          text: linkUrl,
          marks: [{ type: 'link', attrs: { href: linkUrl } }],
        },
      ],
    });
  }

  return {
    type: 'doc',
    version: 1,
    content,
  };
}
