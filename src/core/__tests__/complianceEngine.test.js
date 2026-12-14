import { describe, expect, it } from 'vitest';
import {
  detectRegulatedDomains,
  evaluateCompliance,
  extractPlainTextFromAdf,
  normalizeFramework,
} from '../complianceEngine';
import { buildConfluenceAuditPacketHtml, buildJiraAuditCommentAdf } from '../auditPacketBuilder';

function makeAdf(text) {
  return {
    type: 'doc',
    version: 1,
    content: [
      {
        type: 'paragraph',
        content: [{ type: 'text', text }],
      },
    ],
  };
}

describe('ChangeGuard AI compliance engine & audit packet builder', () => {
  it('extracts plain text from Jira ADF documents and normalizes frameworks', () => {
    const adf = {
      type: 'doc',
      version: 1,
      content: [
        { type: 'heading', content: [{ type: 'text', text: 'Scope' }] },
        {
          type: 'paragraph',
          content: [{ type: 'text', text: 'Migrate patient ePHI billing ledger.' }],
        },
      ],
    };
    expect(extractPlainTextFromAdf(adf)).toContain('Migrate patient ePHI billing ledger.');
    expect(normalizeFramework('soc 2')).toBe('SOC2');
    expect(normalizeFramework('pci')).toBe('PCI-DSS');
    expect(normalizeFramework('iso-27001')).toBe('ISO27001');
  });

  it('blocks a CRITICAL HIPAA/PCI change lacking rollback plan, sign-offs, and having an open blocker', () => {
    const issue = {
      key: 'FIN-104',
      fields: {
        summary: 'Update Stripe cardholder checkout settlement and patient billing export',
        description: makeAdf('Quick tweak to payment payout endpoint.'),
        priority: { name: 'Highest' },
        status: { name: 'In Progress', statusCategory: { key: 'indeterminate' } },
        issuetype: { name: 'Change' },
        assignee: null,
        labels: [],
        components: [],
        issuelinks: [
          {
            type: { inward: 'is blocked by' },
            inwardIssue: {
              key: 'SEC-88',
              fields: {
                summary: 'Rotate KMS payment key',
                status: { name: 'To Do', statusCategory: { key: 'new' } },
              },
            },
          },
        ],
        subtasks: [],
        comment: { comments: [] },
      },
    };

    const domains = detectRegulatedDomains(
      `${issue.fields.summary} ${extractPlainTextFromAdf(issue.fields.description)}`
    );
    expect(domains.some((d) => d.id === 'HIPAA_PHI')).toBe(true);
    expect(domains.some((d) => d.id === 'PCI_PAYMENT')).toBe(true);

    const audit = evaluateCompliance({
      issue,
      sops: [],
      signoffs: [],
      framework: 'PCI-DSS',
      now: new Date('2026-12-14T12:00:00Z'),
    });

    expect(audit.riskTier).toBe('CRITICAL');
    expect(audit.verdict).toBe('BLOCKED_DO_NOT_SHIP');
    expect(audit.hardBlockers.map((b) => b.controlId)).toEqual(
      expect.arrayContaining(['C2', 'C3', 'C5', 'C8'])
    );
    expect(audit.score).toBeLessThan(30);
  });

  it('approves a CRITICAL HIPAA release once rollback, evidence, fresh SOP, and dual sign-offs exist', () => {
    const issue = {
      key: 'MED-209',
      fields: {
        summary: 'Enable encrypted FHIR clinical discharge export for regional clinics',
        description: makeAdf(
          'Scope & impact: updates clinical FHIR export service with strict least-privilege RBAC and KMS encryption. ' +
            'Acceptance criteria: zero unmasked PHI fields verified on staging regression test plan. ' +
            'Rollback plan: disable feature flag fhir_export_v2 and revert container image within 2 minutes.'
        ),
        priority: { name: 'High' },
        status: { name: 'Ready for Release', statusCategory: { key: 'indeterminate' } },
        issuetype: { name: 'Story' },
        assignee: { displayName: 'Dr. Leyla Karimova' },
        labels: ['hipaa', 'fhir-api'],
        components: [{ name: 'Clinical Exchange' }],
        issuelinks: [],
        subtasks: [
          {
            key: 'MED-210',
            fields: { status: { name: 'Done', statusCategory: { key: 'done' } } },
          },
        ],
        comment: { comments: [] },
      },
    };

    const audit = evaluateCompliance({
      issue,
      sops: [
        {
          id: '42',
          title: 'HIPAA Clinical Release & Rollback SOP',
          spaceName: 'Compliance',
          lastUpdated: '2026-11-20T10:00:00Z',
          url: 'https://example.atlassian.net/wiki/spaces/COMP/pages/42',
        },
      ],
      signoffs: [
        {
          id: 's1',
          role: 'Security',
          approver: 'A. Security',
          rationale: 'Threat model & KMS envelope encryption approved.',
          recordedAt: '2026-12-14T09:00:00Z',
        },
        {
          id: 's2',
          role: 'Compliance',
          approver: 'B. Compliance',
          rationale: 'HIPAA 164.312 BAA & audit log checks verified.',
          recordedAt: '2026-12-14T09:30:00Z',
        },
        {
          id: 's3',
          role: 'QA',
          approver: 'C. QA',
          rationale: 'Staging e2e & rollback drill passed.',
          recordedAt: '2026-12-14T10:00:00Z',
        },
      ],
      framework: 'HIPAA',
      now: new Date('2026-12-14T12:00:00Z'),
    });

    expect(audit.riskTier).toBe('CRITICAL');
    expect(audit.hardBlockers).toHaveLength(0);
    expect(audit.score).toBe(100);
    expect(audit.verdict).toBe('APPROVED_TO_SHIP');
    expect(audit.attestationDigest).toMatch(/^[A-F0-9]{16}$/);

    const html = buildConfluenceAuditPacketHtml(audit, {
      issueUrl: 'https://example.atlassian.net/browse/MED-209',
      generatedBy: 'ChangeGuard AI Test',
    });
    expect(html).toContain('ac:structured-macro ac:name="info"');
    expect(html).toContain('MED-209');
    expect(html).toContain(audit.attestationDigest);
    expect(html).toContain('HIPAA Clinical Release &amp; Rollback SOP');

    const adfComment = buildJiraAuditCommentAdf(
      'Audit Published',
      ['Score: 100/100'],
      'https://example.atlassian.net/wiki/spaces/COMP/pages/99',
      'Packet'
    );
    expect(adfComment.type).toBe('doc');
    expect(adfComment.content).toHaveLength(3);
  });

  it('flags stale Confluence SOPs exceeding maxSopAgeDays policy', () => {
    const issue = {
      key: 'OPS-12',
      fields: {
        summary: 'Update internal logging format',
        description: makeAdf(
          'Scope: adjust log format across worker service with acceptance criteria and rollback via feature flag.'
        ),
        priority: { name: 'Low' },
        status: { name: 'In Progress' },
        issuetype: { name: 'Task' },
        assignee: { displayName: 'Alex' },
        labels: ['ops'],
        components: [],
        issuelinks: [],
        subtasks: [],
        comment: { comments: [] },
      },
    };

    const audit = evaluateCompliance({
      issue,
      sops: [
        {
          id: '9',
          title: '2024 Legacy Logging Runbook',
          spaceName: 'Engineering',
          lastUpdated: '2024-06-01T00:00:00Z',
          url: null,
        },
      ],
      policy: { maxSopAgeDays: 180 },
      now: new Date('2026-12-14T12:00:00Z'),
    });

    const c6 = audit.controls.find((c) => c.id === 'C6');
    expect(c6.status).toBe('WARN');
    expect(audit.sops[0].isStale).toBe(true);
  });
});
