---
name: release-audit
description: Audit Jira software and operational changes against SOC2, HIPAA, PCI-DSS, and ISO27001 release gates, verify Confluence SOP alignment, record governance sign-offs, and publish tamper-evident Confluence Release Audit Packets.
---

# Regulated Release Audit Skill (ChangeGuard AI)

Use this skill whenever an engineering, fintech, healthcare, or compliance team asks whether a Jira change is safe and compliant to ship, needs missing audit evidence identified, or wants an official Confluence Release Audit Packet generated.

## Workflow

1. **Gather Live Change Context**
   - Call `evaluate-change-readiness` with the Jira `issueKey` (and optional `framework`: `SOC2`, `HIPAA`, `PCI-DSS`, or `ISO27001`).
   - Review the returned readiness score (`0–100`), risk tier (`CRITICAL`, `HIGH`, `MODERATE`, `LOW`), regulatory domains detected, hard blockers, and 8-control breakdown.

2. **Check Supporting Documentation**
   - If Confluence SOP coverage is low or stale, call `search-compliance-sops` using keywords from the Jira summary or regulatory domain (e.g., `"rollback"`, `"HIPAA"`, `"PCI"`, `"migration"`).
   - Cite exact Confluence page titles and last-updated dates so teams know whether documentation is current or drifted.

3. **Present Prioritized Remediation**
   - List **Hard Blockers** first (missing rollback plan, unresolved Jira blockers, or missing mandatory Security/Compliance sign-offs).
   - Provide concrete, copy-pasteable next actions to bring the issue above the workspace release gate threshold.

4. **Record Approvals or Publish Audit Packet (Only on Explicit Request)**
   - When an authorized reviewer explicitly confirms approval, call `record-compliance-signoff` with `issueKey`, `role` (`Security`, `Compliance`, `QA`, or `CAB`), and `rationale`.
   - When requested to generate formal audit evidence, call `publish-audit-packet` and share the resulting Confluence URL and SHA-256 attestation digest.

5. **Portfolio Overview**
   - When asked what is blocking an upcoming release train or sprint, call `list-blocked-releases` to rank blocked and at-risk Jira issues by risk tier and readiness score.
