import fs from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { transformWithOxc } from 'vite';

const kvsStore = new Map();
const jiraComments = [];
const confluenceCreatedPages = [];

vi.mock('@forge/kvs', () => ({
  kvs: {
    get: vi.fn(async (key) => kvsStore.get(key)),
    set: vi.fn(async (key, val) => {
      kvsStore.set(key, val);
    }),
  },
}));

vi.mock('@forge/resolver', () => {
  return {
    default: class MockResolver {
      constructor() {
        this.defs = {};
      }
      define(name, fn) {
        this.defs[name] = fn;
      }
      getDefinitions() {
        return this.defs;
      }
    },
  };
});

const SAMPLE_ISSUE = {
  key: 'PAY-401',
  fields: {
    summary: 'Update Stripe cardholder payout ledger with KMS encryption',
    description: {
      type: 'doc',
      version: 1,
      content: [
        {
          type: 'paragraph',
          content: [
            {
              type: 'text',
              text:
                'Scope & impact: updates Stripe cardholder settlement service and ledger API. ' +
                'Acceptance criteria: zero unmasked PAN fields verified on staging smoke test. ' +
                'Rollback plan: toggle feature flag payout_v2_enabled=false and restore backup snapshot.',
            },
          ],
        },
      ],
    },
    priority: { name: 'High' },
    status: { name: 'In Review', statusCategory: { key: 'indeterminate' } },
    issuetype: { name: 'Story' },
    assignee: { displayName: 'Nurmuhammad Askarov' },
    labels: ['pci-dss', 'payments'],
    components: [{ name: 'Ledger Core' }],
    issuelinks: [],
    subtasks: [],
    comment: { comments: [] },
  },
};

vi.mock('@forge/api', () => {
  const route = (strings, ...values) =>
    strings.reduce((acc, str, idx) => acc + str + (values[idx] ?? ''), '');

  const makeRes = (data, status = 200) => ({
    ok: status >= 200 && status < 300,
    status,
    json: async () => data,
    text: async () => JSON.stringify(data),
  });

  const requestJira = vi.fn(async (url, opts = {}) => {
    if (url.includes('/rest/api/3/myself')) {
      return makeRes({ displayName: 'Nurmuhammad Askarov' });
    }
    if (url.includes('/comment') && opts.method === 'POST') {
      jiraComments.push({ url, body: JSON.parse(opts.body) });
      return makeRes({ id: 'comment-1' }, 201);
    }
    if (url.includes('/rest/api/3/search')) {
      return makeRes({ issues: [SAMPLE_ISSUE] });
    }
    if (url.includes('/rest/api/3/issue/PAY-401')) {
      return makeRes(SAMPLE_ISSUE);
    }
    return makeRes({ error: 'Not found' }, 404);
  });

  const requestConfluence = vi.fn(async (url, opts = {}) => {
    if (url.includes('/wiki/rest/api/content/search')) {
      return makeRes({
        _links: { base: 'https://demo.atlassian.net/wiki' },
        results: [
          {
            id: '101',
            title: 'PCI-DSS Payment Rollback & Release SOP',
            space: { key: 'COMP', name: 'Compliance' },
            version: { when: new Date().toISOString() },
            _links: { webui: '/spaces/COMP/pages/101' },
          },
        ],
      });
    }
    if (url.includes('/wiki/api/v2/spaces')) {
      return makeRes({
        results: [{ id: 'space-1', key: 'COMP', name: 'Compliance', type: 'global' }],
      });
    }
    if (url.includes('/wiki/api/v2/pages') && opts.method === 'POST') {
      const payload = JSON.parse(opts.body);
      confluenceCreatedPages.push(payload);
      return makeRes(
        {
          id: '999',
          title: payload.title,
          _links: {
            base: 'https://demo.atlassian.net/wiki',
            webui: '/spaces/COMP/pages/999',
          },
        },
        200
      );
    }
    return makeRes({ error: 'Not found' }, 404);
  });

  return {
    default: {
      asApp: () => ({ requestJira, requestConfluence }),
      asUser: () => ({ requestJira, requestConfluence }),
    },
    route,
  };
});

import * as handlers from '../../index';

describe('ChangeGuard AI manifest integrity, frontend JSX, and Rovo/MCP flows', () => {
  const ROOT = path.resolve(import.meta.dirname, '..', '..', '..');

  beforeEach(() => {
    kvsStore.clear();
    jiraComments.length = 0;
    confluenceCreatedPages.length = 0;
  });

  it('exports every Forge handler declared in manifest.yml and validates UI Kit JSX files', async () => {
    const manifestText = fs.readFileSync(path.join(ROOT, 'manifest.yml'), 'utf8');
    const handlerMatches = [...manifestText.matchAll(/handler:\s*index\.([a-zA-Z0-9_]+)/g)].map(
      (m) => m[1]
    );
    expect(handlerMatches.length).toBe(7);
    for (const exportName of handlerMatches) {
      expect(handlers[exportName]).toBeDefined();
    }

    for (const rel of ['src/frontend/issuePanel.jsx', 'src/frontend/controlCenter.jsx']) {
      const code = fs.readFileSync(path.join(ROOT, rel), 'utf8');
      const transformed = await transformWithOxc(code, rel, { lang: 'jsx' });
      expect(transformed.code).toContain('ForgeReconciler.render');
    }
  });

  it('runs full Rovo/MCP workflow: audit -> dual sign-off -> approved -> publish Confluence packet', async () => {
    const initial = await handlers.evaluateChangeAction({
      issueKey: 'PAY-401',
      framework: 'PCI-DSS',
    });
    expect(initial.riskTier).toBe('CRITICAL');
    expect(initial.verdict).toBe('BLOCKED_DO_NOT_SHIP');
    expect(initial.hardBlockers.some((b) => b.controlId === 'C8')).toBe(true);

    const sec = await handlers.recordSignoffAction({
      issueKey: 'PAY-401',
      role: 'Security',
      rationale: 'KMS key rotation and PAN masking verified.',
    });
    expect(sec.recorded).toBe(true);

    const comp = await handlers.recordSignoffAction({
      issueKey: 'PAY-401',
      role: 'Compliance',
      rationale: 'PCI-DSS v4.0 Req 6.5 audit evidence verified.',
    });
    expect(comp.updatedVerdict).toBe('Approved to Ship');
    expect(comp.updatedScore).toBeGreaterThanOrEqual(95);

    const packet = await handlers.publishPacketAction({
      issueKey: 'PAY-401',
      framework: 'PCI-DSS',
      spaceKey: 'COMP',
    });
    expect(packet.published).toBe(true);
    expect(packet.url).toBe('https://demo.atlassian.net/wiki/spaces/COMP/pages/999');
    expect(confluenceCreatedPages).toHaveLength(1);
    expect(confluenceCreatedPages[0].body.value).toContain('PAY-401');
    expect(jiraComments.length).toBeGreaterThanOrEqual(3);

    const portfolio = await handlers.listBlockedAction({ framework: 'PCI-DSS' });
    expect(portfolio.summary.total).toBe(1);
    expect(portfolio.approved).toHaveLength(1);
  });
});
