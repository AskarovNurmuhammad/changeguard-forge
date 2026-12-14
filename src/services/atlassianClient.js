import api, { route } from '@forge/api';
import { buildJiraAuditCommentAdf } from '../core/auditPacketBuilder';

const ISSUE_FIELDS =
  'summary,description,status,priority,issuetype,assignee,labels,components,issuelinks,subtasks,comment,updated';

async function safeJson(res) {
  const text = await res.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return { raw: text };
  }
}

export async function fetchJiraIssue(issueKey) {
  const res = await api
    .asApp()
    .requestJira(route`/rest/api/3/issue/${issueKey}?fields=${ISSUE_FIELDS}`, {
      headers: { Accept: 'application/json' },
    });

  if (!res.ok) {
    const err = await safeJson(res);
    throw new Error(`Jira issue lookup failed for ${issueKey} (${res.status}): ${JSON.stringify(err)}`);
  }

  return res.json();
}

export async function searchActiveJiraIssues(maxResults = 15) {
  const jql = 'statusCategory != Done ORDER BY updated DESC';
  const res = await api
    .asApp()
    .requestJira(route`/rest/api/3/search/jql`, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        jql,
        maxResults,
        fields: ISSUE_FIELDS.split(','),
      }),
    });

  if (!res.ok) {
    // Fallback to classic GET /rest/api/3/search if tenant uses legacy path
    const fallback = await api
      .asApp()
      .requestJira(
        route`/rest/api/3/search?jql=${jql}&maxResults=${String(maxResults)}&fields=${ISSUE_FIELDS}`,
        { headers: { Accept: 'application/json' } }
      );
    if (!fallback.ok) {
      return [];
    }
    const data = await fallback.json();
    return Array.isArray(data.issues) ? data.issues : [];
  }

  const data = await res.json();
  return Array.isArray(data.issues) ? data.issues : [];
}

export async function getCurrentUserDisplayName() {
  try {
    const res = await api.asUser().requestJira(route`/rest/api/3/myself`, {
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return 'Jira Reviewer';
    const data = await res.json();
    return data.displayName || data.emailAddress || 'Jira Reviewer';
  } catch {
    return 'Jira Reviewer';
  }
}

export async function postJiraAuditComment(issueKey, heading, lines, linkUrl, linkLabel) {
  try {
    const body = {
      body: buildJiraAuditCommentAdf(heading, lines, linkUrl, linkLabel),
    };
    const res = await api.asApp().requestJira(route`/rest/api/3/issue/${issueKey}/comment`, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });
    return res.ok;
  } catch {
    return false;
  }
}

/**
 * Searches Confluence Cloud for SOPs, runbooks, and compliance policies via CQL.
 * Gracefully returns empty list if Confluence is not enabled on the site.
 */
export async function searchConfluenceSops(keywords = [], limit = 6) {
  const cleanTerms = (Array.isArray(keywords) ? keywords : [String(keywords || '')])
    .map((k) => String(k).replace(/["'\\]/g, '').trim())
    .filter((k) => k.length >= 2)
    .slice(0, 5);

  if (cleanTerms.length === 0) return [];

  const textClauses = cleanTerms.map((t) => `text ~ "${t}"`).join(' OR ');
  const cql = `type = "page" AND (${textClauses}) ORDER BY lastmodified DESC`;

  try {
    const res = await api
      .asApp()
      .requestConfluence(
        route`/wiki/rest/api/content/search?cql=${cql}&limit=${String(limit)}&expand=space,version`,
        { headers: { Accept: 'application/json' } }
      );

    if (!res.ok) {
      return [];
    }

    const data = await res.json();
    const results = Array.isArray(data.results) ? data.results : [];
    const base = data._links?.base || '';

    return results.map((page) => ({
      id: page.id,
      title: page.title || 'Untitled Confluence Page',
      spaceKey: page.space?.key || '',
      spaceName: page.space?.name || page.space?.key || 'Confluence',
      lastUpdated: page.version?.when || null,
      url: page._links?.webui ? `${base}${page._links.webui}` : null,
    }));
  } catch {
    return [];
  }
}

export async function listConfluenceSpaces(limit = 15) {
  try {
    const res = await api
      .asApp()
      .requestConfluence(route`/wiki/api/v2/spaces?limit=${String(limit)}&status=current`, {
        headers: { Accept: 'application/json' },
      });
    if (!res.ok) return [];
    const data = await res.json();
    const results = Array.isArray(data.results) ? data.results : [];
    return results.map((s) => ({
      id: s.id,
      key: s.key,
      name: s.name,
      type: s.type,
    }));
  } catch {
    return [];
  }
}

export async function publishConfluenceAuditPage({ spaceKey, title, storageHtml }) {
  const spaces = await listConfluenceSpaces(25);
  if (spaces.length === 0) {
    throw new Error(
      'No accessible Confluence spaces were found on this site. Verify Confluence is active and ChangeGuard AI is installed on Confluence.'
    );
  }

  const targetSpace =
    (spaceKey &&
      spaces.find((s) => s.key.toLowerCase() === spaceKey.trim().toLowerCase())) ||
    spaces.find((s) => s.type === 'global') ||
    spaces[0];

  const res = await api.asApp().requestConfluence(route`/wiki/api/v2/pages`, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      spaceId: targetSpace.id,
      status: 'current',
      title,
      body: {
        representation: 'storage',
        value: storageHtml,
      },
    }),
  });

  if (!res.ok) {
    const err = await safeJson(res);
    throw new Error(`Confluence page publish failed (${res.status}): ${JSON.stringify(err)}`);
  }

  const page = await res.json();
  const base = page._links?.base || '';
  const webui = page._links?.webui || '';

  return {
    id: page.id,
    title: page.title,
    spaceKey: targetSpace.key,
    spaceName: targetSpace.name,
    url: webui ? `${base}${webui}` : null,
    publishedAt: new Date().toISOString(),
  };
}
