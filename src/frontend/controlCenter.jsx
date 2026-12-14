import React, { useCallback, useEffect, useState } from 'react';
import ForgeReconciler, {
  BarChart,
  Box,
  Code,
  DynamicTable,
  Heading,
  Inline,
  Label,
  Link,
  LoadingButton,
  Lozenge,
  SectionMessage,
  Select,
  Spinner,
  Stack,
  Tab,
  TabList,
  TabPanel,
  Tabs,
  Text,
  Textfield,
  Toggle,
  xcss,
} from '@forge/react';
import { invoke } from '@forge/bridge';

const FRAMEWORK_OPTIONS = [
  { label: 'Auto-Detect by Domain', value: '' },
  { label: 'SOC 2 Type II', value: 'SOC2' },
  { label: 'HIPAA (Healthcare)', value: 'HIPAA' },
  { label: 'PCI-DSS v4.0 (Payments)', value: 'PCI-DSS' },
  { label: 'ISO/IEC 27001:2022', value: 'ISO27001' },
];

const POLICY_FRAMEWORK_OPTIONS = FRAMEWORK_OPTIONS.slice(1);

const pageContainerStyles = xcss({
  padding: 'space.300',
});

const kpiCardStyles = xcss({
  backgroundColor: 'color.background.neutral.subtle',
  borderColor: 'color.border',
  borderStyle: 'solid',
  borderWidth: 'border.width',
  borderRadius: 'border.radius.200',
  padding: 'space.200',
  minWidth: '180px',
});

const panelStyles = xcss({
  backgroundColor: 'elevation.surface',
  borderColor: 'color.border',
  borderStyle: 'solid',
  borderWidth: 'border.width',
  borderRadius: 'border.radius.200',
  padding: 'space.250',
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

const ControlCenterApp = () => {
  const [dashboard, setDashboard] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filterFramework, setFilterFramework] = useState(FRAMEWORK_OPTIONS[0]);

  const [policyFramework, setPolicyFramework] = useState(POLICY_FRAMEWORK_OPTIONS[0]);
  const [minScore, setMinScore] = useState('80');
  const [maxSopAge, setMaxSopAge] = useState('180');
  const [dualSignoff, setDualSignoff] = useState(true);
  const [defaultSpaceKey, setDefaultSpaceKey] = useState('');
  const [savingPolicy, setSavingPolicy] = useState(false);
  const [policyFeedback, setPolicyFeedback] = useState(null);

  const loadPortfolio = useCallback(async (fwValue = '') => {
    setLoading(true);
    setError('');
    try {
      const res = await invoke('getPortfolioDashboard', {
        framework: fwValue || undefined,
        limit: 12,
      });
      setDashboard(res);
      if (res.policy) {
        const fwOpt =
          POLICY_FRAMEWORK_OPTIONS.find((o) => o.value === res.policy.defaultFramework) ||
          POLICY_FRAMEWORK_OPTIONS[0];
        setPolicyFramework(fwOpt);
        setMinScore(String(res.policy.minPassingScore ?? 80));
        setMaxSopAge(String(res.policy.maxSopAgeDays ?? 180));
        setDualSignoff(Boolean(res.policy.requireDualSignoffOnCritical));
        setDefaultSpaceKey(res.policy.defaultConfluenceSpaceKey || '');
      }
    } catch (err) {
      setError(err?.message || 'Unable to scan active Jira releases.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPortfolio('');
  }, [loadPortfolio]);

  const handleSavePolicy = async () => {
    setSavingPolicy(true);
    setPolicyFeedback(null);
    try {
      const res = await invoke('updateWorkspacePolicy', {
        defaultFramework: policyFramework.value,
        minPassingScore: Number(minScore),
        maxSopAgeDays: Number(maxSopAge),
        requireDualSignoffOnCritical: dualSignoff,
        defaultConfluenceSpaceKey: defaultSpaceKey,
      });
      setPolicyFeedback({
        appearance: 'confirmation',
        title: 'Governance policy saved',
        message: `Default framework: ${res.policy.defaultFramework} · Gate threshold: ${res.policy.minPassingScore}/100 · Max SOP age: ${res.policy.maxSopAgeDays} days.`,
      });
      loadPortfolio(filterFramework.value);
    } catch (err) {
      setPolicyFeedback({
        appearance: 'error',
        title: 'Save failed',
        message: err?.message || 'Unable to persist workspace policy.',
      });
    } finally {
      setSavingPolicy(false);
    }
  };

  if (loading && !dashboard) {
    return (
      <Box xcss={pageContainerStyles}>
        <Inline space="space.150" alignBlock="center">
          <Spinner size="large" />
          <Text>Scanning active Jira changes & Confluence SOP alignment...</Text>
        </Inline>
      </Box>
    );
  }

  const summary = dashboard?.summary || {
    total: 0,
    approvedCount: 0,
    blockedCount: 0,
    remediationCount: 0,
    averageScore: 0,
  };
  const issues = dashboard?.issues || [];

  const chartData = issues.slice(0, 10).map((item) => ({
    issueKey: item.issueKey,
    score: item.score,
    verdictLabel: item.verdictLabel,
  }));

  const tableHead = {
    cells: [
      { key: 'key', content: 'Issue' },
      { key: 'summary', content: 'Change Summary' },
      { key: 'framework', content: 'Framework' },
      { key: 'risk', content: 'Risk' },
      { key: 'score', content: 'Readiness' },
      { key: 'verdict', content: 'Gate Verdict' },
      { key: 'blocker', content: 'Top Blocker / Next Step' },
      { key: 'packet', content: 'Audit Packet' },
    ],
  };

  const tableRows = issues.map((item) => ({
    key: item.issueKey,
    cells: [
      { key: 'key', content: <Code>{item.issueKey}</Code> },
      { key: 'summary', content: <Text>{item.summary}</Text> },
      { key: 'framework', content: <Lozenge appearance="default">{item.framework}</Lozenge> },
      {
        key: 'risk',
        content: <Lozenge appearance={riskAppearance(item.riskTier)}>{item.riskTier}</Lozenge>,
      },
      { key: 'score', content: <Text weight="bold">{`${item.score}/100`}</Text> },
      {
        key: 'verdict',
        content: (
          <Lozenge appearance={verdictAppearance(item.verdict)} isBold>
            {item.verdictLabel}
          </Lozenge>
        ),
      },
      { key: 'blocker', content: <Text>{item.topBlocker}</Text> },
      {
        key: 'packet',
        content: item.packetUrl ? (
          <Link href={item.packetUrl} openNewTab>
            Confluence Packet
          </Link>
        ) : (
          <Text size="small">Not published</Text>
        ),
      },
    ],
  }));

  return (
    <Box xcss={pageContainerStyles}>
      <Stack space="space.300">
        <Inline spread="space-between" alignBlock="center" shouldWrap>
          <Stack space="space.050">
            <Heading as="h1">ChangeGuard AI — Regulated Release Control Center</Heading>
            <Text>
              Continuous compliance readiness across Jira changes, Confluence SOPs, Rovo Officer,
              and Atlassian MCP for fintech, healthcare, and regulated teams.
            </Text>
          </Stack>

          <Inline space="space.150" alignBlock="end">
            <Box>
              <Label labelFor="cg-portfolio-fw">Audit Lens</Label>
              <Select
                inputId="cg-portfolio-fw"
                options={FRAMEWORK_OPTIONS}
                value={filterFramework}
                onChange={(opt) => {
                  const next = opt || FRAMEWORK_OPTIONS[0];
                  setFilterFramework(next);
                  loadPortfolio(next.value);
                }}
              />
            </Box>
            <LoadingButton
              appearance="primary"
              isLoading={loading}
              onClick={() => loadPortfolio(filterFramework.value)}
            >
              Scan Active Releases
            </LoadingButton>
          </Inline>
        </Inline>

        {error && (
          <SectionMessage appearance="error" title="Portfolio Scan Error">
            <Text>{error}</Text>
          </SectionMessage>
        )}

        <Inline space="space.200" shouldWrap>
          <Box xcss={kpiCardStyles}>
            <Stack space="space.050">
              <Text size="small">Active Releases Audited</Text>
              <Heading as="h2">{String(summary.total)}</Heading>
            </Stack>
          </Box>
          <Box xcss={kpiCardStyles}>
            <Stack space="space.050">
              <Text size="small">Approved to Ship</Text>
              <Heading as="h2">{String(summary.approvedCount)}</Heading>
              <Lozenge appearance="success">Gate Passed</Lozenge>
            </Stack>
          </Box>
          <Box xcss={kpiCardStyles}>
            <Stack space="space.050">
              <Text size="small">Blocked / Needs Work</Text>
              <Heading as="h2">{String(summary.blockedCount + summary.remediationCount)}</Heading>
              <Lozenge appearance="removed">{`${summary.blockedCount} Hard Blocked`}</Lozenge>
            </Stack>
          </Box>
          <Box xcss={kpiCardStyles}>
            <Stack space="space.050">
              <Text size="small">Average Readiness Score</Text>
              <Heading as="h2">{`${summary.averageScore} / 100`}</Heading>
            </Stack>
          </Box>
        </Inline>

        <Tabs id="changeguard-global-tabs">
          <TabList>
            <Tab>Release Portfolio</Tab>
            <Tab>Governance Policy (KVS)</Tab>
            <Tab>Rovo Agent & Atlassian MCP</Tab>
          </TabList>

          <TabPanel>
            <Stack space="space.250">
              {chartData.length > 0 && (
                <Box xcss={panelStyles}>
                  <BarChart
                    data={chartData}
                    xAccessor="issueKey"
                    yAccessor="score"
                    colorAccessor="verdictLabel"
                    height={250}
                    title="Release Readiness Score by Jira Issue"
                    subtitle="Scores out of 100 across 8 automated compliance controls"
                  />
                </Box>
              )}

              <Box xcss={panelStyles}>
                <Stack space="space.150">
                  <Heading as="h3">Active Release Gate Queue</Heading>
                  {tableRows.length > 0 ? (
                    <DynamicTable head={tableHead} rows={tableRows} />
                  ) : (
                    <Text>
                      No open Jira issues found. Create a Jira issue (e.g., a payment, auth, or
                      HIPAA change) and click Scan Active Releases.
                    </Text>
                  )}
                </Stack>
              </Box>
            </Stack>
          </TabPanel>

          <TabPanel>
            <Box xcss={panelStyles}>
              <Stack space="space.200">
                <Heading as="h3">Workspace Compliance Policy Settings</Heading>
                <Text>
                  Stored securely in Forge Key-Value Storage (@forge/kvs) and enforced identically
                  across the Jira Issue Panel, Jira Watchdog Trigger, Rovo Agent, and Atlassian MCP.
                </Text>

                {policyFeedback && (
                  <SectionMessage
                    appearance={policyFeedback.appearance}
                    title={policyFeedback.title}
                  >
                    <Text>{policyFeedback.message}</Text>
                  </SectionMessage>
                )}

                <Inline space="space.200" shouldWrap>
                  <Box>
                    <Label labelFor="cg-pol-fw">Default Compliance Framework</Label>
                    <Select
                      inputId="cg-pol-fw"
                      options={POLICY_FRAMEWORK_OPTIONS}
                      value={policyFramework}
                      onChange={(opt) => opt && setPolicyFramework(opt)}
                    />
                  </Box>
                  <Box>
                    <Label labelFor="cg-pol-score">Minimum Passing Gate Score (50–100)</Label>
                    <Textfield
                      id="cg-pol-score"
                      value={minScore}
                      onChange={(e) => setMinScore(e.target.value)}
                    />
                  </Box>
                  <Box>
                    <Label labelFor="cg-pol-age">Max Confluence SOP Age (Days)</Label>
                    <Textfield
                      id="cg-pol-age"
                      value={maxSopAge}
                      onChange={(e) => setMaxSopAge(e.target.value)}
                    />
                  </Box>
                  <Box>
                    <Label labelFor="cg-pol-space">Default Confluence Space Key (Optional)</Label>
                    <Textfield
                      id="cg-pol-space"
                      placeholder="e.g., COMP or ENG"
                      value={defaultSpaceKey}
                      onChange={(e) => setDefaultSpaceKey(e.target.value)}
                    />
                  </Box>
                </Inline>

                <Inline space="space.100" alignBlock="center">
                  <Toggle
                    id="cg-pol-dual"
                    isChecked={dualSignoff}
                    onChange={() => setDualSignoff((prev) => !prev)}
                  />
                  <Label labelFor="cg-pol-dual">
                    Require dual governance sign-offs (e.g., Security + Compliance/QA) on CRITICAL
                    risk changes
                  </Label>
                </Inline>

                <Box>
                  <LoadingButton
                    appearance="primary"
                    isLoading={savingPolicy}
                    onClick={handleSavePolicy}
                  >
                    Save Workspace Policy
                  </LoadingButton>
                </Box>
              </Stack>
            </Box>
          </TabPanel>

          <TabPanel>
            <Box xcss={panelStyles}>
              <Stack space="space.200">
                <Heading as="h3">Rovo Agent, Rovo Skill & Atlassian MCP Server</Heading>
                <Text>
                  ChangeGuard AI registers a native Rovo Agent (ChangeGuard Officer), a reusable
                  Rovo Skill (regulated-release-audit), and an Atlassian MCP Server (ChangeGuard
                  MCP) exposing 5 audited tools for both Rovo Chat and external AI coding clients:
                </Text>

                <Stack space="space.075">
                  <Text>
                    • <Code>evaluate-change-readiness</Code> — 8-control SOC2/HIPAA/PCI-DSS/ISO27001
                    audit of any Jira issue + Confluence SOP freshness check.
                  </Text>
                  <Text>
                    • <Code>search-compliance-sops</Code> — CQL search across Confluence spaces for
                    runbooks, rollback plans, and compliance policies.
                  </Text>
                  <Text>
                    • <Code>record-compliance-signoff</Code> — Records Security, Compliance, QA, or
                    CAB approval with rationale into Forge KVS + Jira audit comment.
                  </Text>
                  <Text>
                    • <Code>publish-audit-packet</Code> — Publishes a tamper-evident Confluence
                    Release Audit Packet with SHA-256 attestation digest.
                  </Text>
                  <Text>
                    • <Code>list-blocked-releases</Code> — Prioritizes blocked and at-risk active
                    Jira releases across the workspace.
                  </Text>
                </Stack>

                <SectionMessage appearance="information" title="Try asking ChangeGuard Officer in Rovo">
                  <Stack space="space.050">
                    <Text>"Audit PROJ-1 for HIPAA release readiness and list every blocker."</Text>
                    <Text>
                      "Which active Jira releases are currently blocked from shipping and why?"
                    </Text>
                    <Text>
                      "Record a Security sign-off for PROJ-1 noting threat model passed, then
                      publish a Confluence Audit Packet."
                    </Text>
                  </Stack>
                </SectionMessage>
              </Stack>
            </Box>
          </TabPanel>
        </Tabs>
      </Stack>
    </Box>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <ControlCenterApp />
  </React.StrictMode>
);
