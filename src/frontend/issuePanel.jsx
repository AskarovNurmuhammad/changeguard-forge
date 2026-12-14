import React, { useCallback, useEffect, useState } from 'react';
import ForgeReconciler, {
  Box,
  Button,
  Code,
  DynamicTable,
  Heading,
  Inline,
  Label,
  Link,
  LoadingButton,
  Lozenge,
  ProgressBar,
  SectionMessage,
  Select,
  Spinner,
  Stack,
  Tab,
  TabList,
  TabPanel,
  Tabs,
  Tag,
  TagGroup,
  Text,
  Textfield,
  xcss,
} from '@forge/react';
import { invoke } from '@forge/bridge';

const FRAMEWORK_OPTIONS = [
  { label: 'Auto-Detect (Policy Default)', value: '' },
  { label: 'SOC 2 Type II', value: 'SOC2' },
  { label: 'HIPAA (Healthcare ePHI)', value: 'HIPAA' },
  { label: 'PCI-DSS v4.0 (Payments)', value: 'PCI-DSS' },
  { label: 'ISO/IEC 27001:2022', value: 'ISO27001' },
];

const ROLE_OPTIONS = [
  { label: 'Security Reviewer', value: 'Security' },
  { label: 'Compliance Officer', value: 'Compliance' },
  { label: 'QA Lead', value: 'QA' },
  { label: 'CAB Approver', value: 'CAB' },
];

const summaryBoxStyles = xcss({
  backgroundColor: 'color.background.neutral.subtle',
  borderColor: 'color.border',
  borderStyle: 'solid',
  borderWidth: 'border.width',
  borderRadius: 'border.radius.200',
  padding: 'space.200',
});

const cardBoxStyles = xcss({
  backgroundColor: 'elevation.surface',
  borderColor: 'color.border',
  borderStyle: 'solid',
  borderWidth: 'border.width',
  borderRadius: 'border.radius.100',
  padding: 'space.150',
});

function verdictAppearance(verdict) {
  if (verdict === 'APPROVED_TO_SHIP') return 'success';
  if (verdict === 'NEEDS_REMEDIATION') return 'moved';
  return 'removed';
}

function riskAppearance(tier) {
  if (tier === 'CRITICAL') return 'removed';
  if (tier === 'HIGH') return 'moved';
  if (tier === 'MODERATE') return 'inprogress';
  return 'success';
}

function controlAppearance(status) {
  if (status === 'PASS') return 'success';
  if (status === 'WARN') return 'moved';
  return 'removed';
}

const IssuePanelApp = () => {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState(null);

  const [selectedFramework, setSelectedFramework] = useState(FRAMEWORK_OPTIONS[0]);
  const [selectedRole, setSelectedRole] = useState(ROLE_OPTIONS[0]);
  const [rationale, setRationale] = useState('');
  const [submittingSignoff, setSubmittingSignoff] = useState(false);

  const [selectedSpace, setSelectedSpace] = useState(null);
  const [publishing, setPublishing] = useState(false);

  const loadAudit = useCallback(async (fwValue = '') => {
    setLoading(true);
    setError('');
    try {
      const res = await invoke('getIssueAudit', {
        framework: fwValue || undefined,
      });
      setData(res);
      if (Array.isArray(res.spaces) && res.spaces.length > 0) {
        const preferred =
          res.spaces.find((s) => s.key === res.policy?.defaultConfluenceSpaceKey) || res.spaces[0];
        setSelectedSpace((prev) => prev || { label: `${preferred.name} (${preferred.key})`, value: preferred.key });
      }
    } catch (err) {
      setError(err?.message || 'Unable to run compliance evaluation on this Jira issue.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAudit('');
  }, [loadAudit]);

  const handleFrameworkChange = (opt) => {
    const next = opt || FRAMEWORK_OPTIONS[0];
    setSelectedFramework(next);
    setFeedback(null);
    loadAudit(next.value);
  };

  const handleRecordSignoff = async () => {
    if (!rationale.trim()) {
      setFeedback({
        appearance: 'warning',
        title: 'Rationale required',
        message: 'Provide a concise evidence reference or review rationale for audit traceability.',
      });
      return;
    }
    setSubmittingSignoff(true);
    setFeedback(null);
    try {
      const res = await invoke('submitSignoff', {
        role: selectedRole.value,
        rationale: rationale.trim(),
        framework: selectedFramework.value || undefined,
      });
      setData((prev) => ({
        ...prev,
        ...res,
      }));
      setRationale('');
      setFeedback({
        appearance: 'confirmation',
        title: `${res.signoff.role} sign-off recorded`,
        message: `Updated score: ${res.audit.score}/100 (${res.audit.verdictLabel}). Audit comment posted to Jira.`,
      });
    } catch (err) {
      setFeedback({
        appearance: 'error',
        title: 'Sign-off failed',
        message: err?.message || 'Could not persist governance sign-off.',
      });
    } finally {
      setSubmittingSignoff(false);
    }
  };

  const handlePublishPacket = async () => {
    setPublishing(true);
    setFeedback(null);
    try {
      const res = await invoke('publishAuditPacket', {
        framework: selectedFramework.value || undefined,
        spaceKey: selectedSpace?.value || undefined,
      });
      setData((prev) => ({
        ...prev,
        audit: res.audit,
        latestPacket: res.packet,
      }));
      setFeedback({
        appearance: 'confirmation',
        title: 'Confluence Release Audit Packet published',
        message: `Published "${res.packet.title}" in ${res.packet.spaceName} and linked on this Jira issue.`,
      });
    } catch (err) {
      setFeedback({
        appearance: 'error',
        title: 'Audit Packet publish failed',
        message: err?.message || 'Verify Confluence is enabled and ChangeGuard AI is installed on Confluence.',
      });
    } finally {
      setPublishing(false);
    }
  };

  if (loading && !data) {
    return (
      <Inline space="space.150" alignBlock="center">
        <Spinner size="medium" />
        <Text>Running ChangeGuard AI 8-point regulated release audit...</Text>
      </Inline>
    );
  }

  if (error) {
    return (
      <SectionMessage appearance="error" title="Audit Error">
        <Text>{error}</Text>
        <Button appearance="subtle" onClick={() => loadAudit(selectedFramework.value)}>
          Retry Audit
        </Button>
      </SectionMessage>
    );
  }

  const audit = data?.audit;
  if (!audit) return null;

  const spaceOptions = (data?.spaces || []).map((s) => ({
    label: `${s.name} (${s.key})`,
    value: s.key,
  }));

  const controlsHead = {
    cells: [
      { key: 'id', content: 'ID' },
      { key: 'control', content: 'Control' },
      { key: 'status', content: 'Status' },
      { key: 'points', content: 'Pts' },
      { key: 'evidence', content: 'Audit Evidence' },
    ],
  };

  const controlsRows = audit.controls.map((c) => ({
    key: c.id,
    cells: [
      { key: 'id', content: <Text weight="bold">{c.id}</Text> },
      { key: 'control', content: <Text>{c.name}</Text> },
      {
        key: 'status',
        content: (
          <Inline space="space.050">
            <Lozenge appearance={controlAppearance(c.status)}>{c.status}</Lozenge>
            {c.isHardBlocker && <Lozenge appearance="removed">BLOCKER</Lozenge>}
          </Inline>
        ),
      },
      { key: 'points', content: <Text>{`${c.earnedPoints}/${c.maxPoints}`}</Text> },
      { key: 'evidence', content: <Text>{c.evidence}</Text> },
    ],
  }));

  const signoffHead = {
    cells: [
      { key: 'role', content: 'Role' },
      { key: 'approver', content: 'Reviewer' },
      { key: 'rationale', content: 'Rationale' },
      { key: 'time', content: 'Recorded (UTC)' },
    ],
  };

  const signoffRows = (audit.signoffs || []).map((s) => ({
    key: s.id,
    cells: [
      { key: 'role', content: <Lozenge appearance="inprogress">{s.role}</Lozenge> },
      { key: 'approver', content: <Text>{s.approver}</Text> },
      { key: 'rationale', content: <Text>{s.rationale}</Text> },
      { key: 'time', content: <Text>{s.recordedAt.slice(0, 19).replace('T', ' ')}</Text> },
    ],
  }));

  const historyHead = {
    cells: [
      { key: 'time', content: 'Timestamp (UTC)' },
      { key: 'framework', content: 'Framework' },
      { key: 'score', content: 'Score' },
      { key: 'verdict', content: 'Verdict' },
      { key: 'source', content: 'Trigger' },
      { key: 'digest', content: 'Digest' },
    ],
  };

  const historyRows = (data?.history || []).slice(0, 8).map((h, idx) => ({
    key: `${h.attestationDigest}-${idx}`,
    cells: [
      { key: 'time', content: <Text>{h.evaluatedAt.slice(0, 19).replace('T', ' ')}</Text> },
      { key: 'framework', content: <Text>{h.framework}</Text> },
      {
        key: 'score',
        content: (
          <Text>
            {h.score}/100{h.scoreDelta ? ` (${h.scoreDelta > 0 ? '+' : ''}${h.scoreDelta})` : ''}
          </Text>
        ),
      },
      {
        key: 'verdict',
        content: <Lozenge appearance={verdictAppearance(h.verdict)}>{h.verdictLabel}</Lozenge>,
      },
      { key: 'source', content: <Text>{h.triggerSource}</Text> },
      { key: 'digest', content: <Code>{h.attestationDigest.slice(0, 8)}</Code> },
    ],
  }));

  return (
    <Stack space="space.200">
      <Box xcss={summaryBoxStyles}>
        <Stack space="space.150">
          <Inline spread="space-between" alignBlock="center" shouldWrap>
            <Inline space="space.100" alignBlock="center" shouldWrap>
              <Lozenge appearance={verdictAppearance(audit.verdict)} isBold>
                {audit.verdictLabel}
              </Lozenge>
              <Lozenge appearance={riskAppearance(audit.riskTier)}>
                {`${audit.riskTier} RISK`}
              </Lozenge>
              <Lozenge appearance="default">{audit.framework}</Lozenge>
            </Inline>

            <Inline space="space.100" alignBlock="center">
              <Text size="small">Digest:</Text>
              <Code>{audit.attestationDigest}</Code>
              <LoadingButton
                appearance="subtle"
                isLoading={loading}
                onClick={() => loadAudit(selectedFramework.value)}
              >
                Re-Audit
              </LoadingButton>
            </Inline>
          </Inline>

          <Stack space="space.050">
            <Inline spread="space-between" alignBlock="center">
              <Text weight="bold">{`Release Readiness Score: ${audit.score} / 100 (Gate: ${audit.minPassingScore})`}</Text>
              <Text size="small">{audit.frameworkLabel}</Text>
            </Inline>
            <ProgressBar
              ariaLabel="Release readiness score"
              value={Math.max(0, Math.min(1, audit.score / 100))}
              appearance={audit.verdict === 'APPROVED_TO_SHIP' ? 'success' : 'default'}
            />
          </Stack>

          <Inline space="space.150" alignBlock="end" shouldWrap>
            <Box>
              <Label labelFor="cg-framework-select">Regulatory Framework</Label>
              <Select
                inputId="cg-framework-select"
                options={FRAMEWORK_OPTIONS}
                value={selectedFramework}
                onChange={handleFrameworkChange}
              />
            </Box>
            {audit.regulatedDomains.length > 0 && (
              <Stack space="space.050">
                <Text size="small" weight="semibold">
                  Detected Regulated Scope
                </Text>
                <TagGroup>
                  {audit.regulatedDomains.map((d) => (
                    <Tag key={d.id} text={d.label} color="blueLight" />
                  ))}
                </TagGroup>
              </Stack>
            )}
          </Inline>
        </Stack>
      </Box>

      {feedback && (
        <SectionMessage appearance={feedback.appearance} title={feedback.title}>
          <Text>{feedback.message}</Text>
        </SectionMessage>
      )}

      {audit.hardBlockers.length > 0 && (
        <SectionMessage
          appearance="error"
          title={`${audit.hardBlockers.length} Mandatory Release Blocker(s) Detected`}
        >
          <Stack space="space.050">
            {audit.hardBlockers.map((b) => (
              <Text key={b.controlId}>
                {`• [${b.controlId}] ${b.name}: ${b.reason} — Fix: ${b.remediation}`}
              </Text>
            ))}
          </Stack>
        </SectionMessage>
      )}

      <Tabs id="changeguard-issue-tabs">
        <TabList>
          <Tab>{`Controls (${audit.controls.length})`}</Tab>
          <Tab>{`Sign-Offs (${audit.signoffs.length})`}</Tab>
          <Tab>{`Confluence SOPs & Packet (${audit.sops.length})`}</Tab>
          <Tab>{`Audit Trail (${data?.history?.length || 0})`}</Tab>
        </TabList>

        <TabPanel>
          <Stack space="space.150">
            <DynamicTable head={controlsHead} rows={controlsRows} />
            {audit.remediations.length > 0 && (
              <Box xcss={cardBoxStyles}>
                <Stack space="space.075">
                  <Heading as="h4">Recommended Remediation Steps</Heading>
                  {audit.remediations.map((step, i) => (
                    <Text key={i}>{`${i + 1}. ${step}`}</Text>
                  ))}
                </Stack>
              </Box>
            )}
          </Stack>
        </TabPanel>

        <TabPanel>
          <Stack space="space.200">
            <Box xcss={cardBoxStyles}>
              <Stack space="space.150">
                <Heading as="h4">Record Formal Governance Sign-Off</Heading>
                <Text size="small">
                  Sign-offs persist in Forge KVS, immediately update this release gate score, and
                  append an immutable audit comment to Jira.
                </Text>
                <Inline space="space.150" alignBlock="end" shouldWrap>
                  <Box>
                    <Label labelFor="cg-role-select">Approver Role</Label>
                    <Select
                      inputId="cg-role-select"
                      options={ROLE_OPTIONS}
                      value={selectedRole}
                      onChange={(opt) => opt && setSelectedRole(opt)}
                    />
                  </Box>
                  <Box>
                    <Label labelFor="cg-rationale-input">Evidence / Rationale</Label>
                    <Textfield
                      id="cg-rationale-input"
                      placeholder="e.g., Threat model reviewed & rollback verified on staging"
                      value={rationale}
                      onChange={(e) => setRationale(e.target.value)}
                    />
                  </Box>
                  <LoadingButton
                    appearance="primary"
                    isLoading={submittingSignoff}
                    onClick={handleRecordSignoff}
                  >
                    Record Sign-Off
                  </LoadingButton>
                </Inline>
              </Stack>
            </Box>

            {signoffRows.length > 0 ? (
              <DynamicTable head={signoffHead} rows={signoffRows} />
            ) : (
              <Text>No formal sign-offs have been recorded for this issue yet.</Text>
            )}
          </Stack>
        </TabPanel>

        <TabPanel>
          <Stack space="space.200">
            <Box xcss={cardBoxStyles}>
              <Stack space="space.150">
                <Heading as="h4">Publish Tamper-Evident Confluence Audit Packet</Heading>
                <Text size="small">
                  Generates a structured Confluence Release Audit Packet containing all 8 compliance
                  controls, sign-offs, SOP citations, and the SHA-256 attestation digest.
                </Text>
                <Inline space="space.150" alignBlock="end" shouldWrap>
                  {spaceOptions.length > 0 && (
                    <Box>
                      <Label labelFor="cg-space-select">Target Confluence Space</Label>
                      <Select
                        inputId="cg-space-select"
                        options={spaceOptions}
                        value={selectedSpace}
                        onChange={(opt) => opt && setSelectedSpace(opt)}
                      />
                    </Box>
                  )}
                  <LoadingButton
                    appearance="primary"
                    isLoading={publishing}
                    onClick={handlePublishPacket}
                  >
                    Publish Audit Packet to Confluence
                  </LoadingButton>
                </Inline>

                {data?.latestPacket?.url && (
                  <SectionMessage appearance="information" title="Latest Published Audit Packet">
                    <Stack space="space.050">
                      <Text>{data.latestPacket.title}</Text>
                      <Link href={data.latestPacket.url} openNewTab>
                        Open Audit Packet in Confluence
                      </Link>
                    </Stack>
                  </SectionMessage>
                )}
              </Stack>
            </Box>

            <Box xcss={cardBoxStyles}>
              <Stack space="space.100">
                <Heading as="h4">Matched Confluence SOPs & Runbooks</Heading>
                {audit.sops.length > 0 ? (
                  audit.sops.map((sop) => (
                    <Inline key={sop.id} space="space.100" alignBlock="center" shouldWrap>
                      {sop.url ? (
                        <Link href={sop.url} openNewTab>
                          {sop.title}
                        </Link>
                      ) : (
                        <Text weight="semibold">{sop.title}</Text>
                      )}
                      <Lozenge appearance="default">{sop.spaceName}</Lozenge>
                      {sop.ageDays !== null && (
                        <Lozenge appearance={sop.isStale ? 'moved' : 'success'}>
                          {sop.isStale ? `STALE (${sop.ageDays}d ago)` : `Updated ${sop.ageDays}d ago`}
                        </Lozenge>
                      )}
                    </Inline>
                  ))
                ) : (
                  <Text>
                    No matching Confluence SOPs found for this change yet. Publish an Audit Packet
                    or create a runbook page in Confluence to satisfy Control C6.
                  </Text>
                )}
              </Stack>
            </Box>
          </Stack>
        </TabPanel>

        <TabPanel>
          <Stack space="space.100">
            <Text size="small">
              Every issue edit, panel evaluation, Rovo Agent call, and MCP invocation is recorded in
              Forge KVS for audit traceability.
            </Text>
            {historyRows.length > 0 ? (
              <DynamicTable head={historyHead} rows={historyRows} />
            ) : (
              <Text>No historical audit snapshots recorded yet.</Text>
            )}
          </Stack>
        </TabPanel>
      </Tabs>
    </Stack>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <IssuePanelApp />
  </React.StrictMode>
);
