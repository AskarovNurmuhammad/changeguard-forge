# ChangeGuard AI — Regulated Release Gate, Rovo Officer & Atlassian MCP

> **Codegeist 2026 Submission** · Main Category: **Apps for Specialized Industries** (Fintech, Healthcare, Insurance & Regulated SaaS) · Bonus Targets: **Best Agents (`rovo:agent` + `rovo:skill`)** & **Best App with Atlassian MCP (`rovo:mcp`)**

**ChangeGuard AI** turns scattered Jira change tickets, linked blockers, and Confluence SOPs into a live **8-Control Regulated Release Readiness Gate**, complete with tamper-evident **Confluence Release Audit Packets**, a native **Rovo Compliance Officer Agent**, a reusable **Rovo Skill**, and an **Atlassian MCP Server** (`rovo:mcp`) — running 100% natively on **Atlassian Forge (`nodejs24.x` + UI Kit 2 + `@forge/kvs`)**.

---

## The Problem in Regulated Industries
In banking, fintech, healthcare, and insurance engineering teams, every production release must satisfy strict frameworks (**SOC 2 CC8.1**, **HIPAA 164.312**, **PCI-DSS v4.0 Req. 6.5**, **ISO 27001 A.8.32**). Today:
- Change context lives across Jira descriptions, comments, linked blockers, and subtasks.
- Rollback procedures and SOPs live in Confluence (often going stale without anyone noticing).
- Security, Compliance, QA, and CAB sign-offs happen in ad-hoc threads with no structured gate or audit digest.
- Preparing an audit packet before release takes hours of manual copy-pasting — or risky changes slip straight into production.

---

## What ChangeGuard AI Does
1. **Live Jira Issue Compliance Panel (`jira:issuePanel`, UI Kit 2)**
   - Auto-detects regulated scope (**HIPAA ePHI**, **PCI-DSS Cardholder/Payments**, **GDPR/PII**, **Auth/KMS**, **Production Schema**).
   - Evaluates **8 weighted controls (0–100 score)**:
     - `C1` Change Scope & Impact Context (15 pts)
     - `C2` Rollback & Recovery Plan (15 pts — *Hard Blocker on High/Critical*)
     - `C3` Security & Data Privacy Controls (15 pts — *Hard Blocker on Critical*)
     - `C4` Verification & QA Evidence (15 pts)
     - `C5` Dependency & Blocker Hygiene (10 pts — *Hard Blocker on unresolved Jira blockers*)
     - `C6` Confluence SOP & Runbook Alignment + Staleness Drift Check (10 pts)
     - `C7` Owner Accountability & Traceability (10 pts)
     - `C8` Formal Governance Sign-Off (10 pts — *Dual sign-off Hard Blocker on Critical*)
   - Records role-based sign-offs (`Security`, `Compliance`, `QA`, `CAB`) in **`@forge/kvs`** and posts an immutable audit comment on Jira.
   - Publishes a 1-click **Confluence Release Audit Packet** (structured Confluence Storage Format tables + SHA-256 Attestation Digest).
2. **Executive Control Center (`jira:globalPage`, UI Kit 2)**
   - Scans active Jira releases across the site, visualizes readiness scores in a native Forge **`BarChart`**, prioritizes blocked changes, and lets admins configure workspace compliance policy thresholds in `@forge/kvs`.
3. **Automatic Risk & Regression Watchdog (`trigger`)**
   - Listens to `avi:jira:created:issue` and `avi:jira:updated:issue`, stores historical audit snapshots in `@forge/kvs`, and automatically flags Jira issues if a compliance regression drops a release into `BLOCKED` state.
4. **Rovo Agent (`rovo:agent`), Rovo Skill (`rovo:skill`) & Atlassian MCP (`rovo:mcp`)**
   - Registers **ChangeGuard Officer** (`rovo:agent`), the **`release-audit`** Rovo Skill (`skills/release-audit/SKILL.md`), and **ChangeGuard MCP** (`rovo:mcp`) exposing 5 permission-scoped tools to both Rovo Chat and external MCP-compatible AI coding clients:
     - `evaluate-change-readiness`
     - `search-compliance-sops`
     - `record-compliance-signoff`
     - `publish-audit-packet`
     - `list-blocked-releases`

---

## Architecture & Project Layout
```text
changeguard-forge/
├── manifest.yml                          # Forge 16.x manifest (Jira, Trigger, Rovo Agent/Skill/MCP)
├── skills/release-audit/SKILL.md         # Native rovo:skill & reusable MCP agent skill
├── src/
│   ├── index.js                          # Forge resolver, Jira trigger watchdog, & 5 Rovo/MCP handlers
│   ├── core/
│   │   ├── complianceEngine.js           # Deterministic 8-control compliance engine + SHA-256 digest
│   │   ├── auditPacketBuilder.js         # Confluence Storage Format XHTML & Jira ADF builders
│   │   └── __tests__/                    # Vitest unit & end-to-end mocked workflow tests
│   ├── services/
│   │   ├── atlassianClient.js            # Jira REST API v3 & Confluence REST API v2/CQL client
│   │   ├── storageService.js             # @forge/kvs policy, sign-offs, packets & audit history
│   │   └── auditOrchestrator.js          # Cross-product audit, sign-off, packet & portfolio engine
│   └── frontend/
│       ├── issuePanel.jsx                # Native Forge UI Kit 2 Jira Issue Panel
│       └── controlCenter.jsx             # Native Forge UI Kit 2 Jira Global Page + BarChart
└── SUBMISSION_COPY.md                    # Devpost submission text & <5 min demo script
```

---

## Live Judge Installation Link (Atlassian Forge — Production v2.0.0)
- **Runs on Atlassian Eligible:** Yes (zero external servers or egress)
- **1-Click Forge Install Link (Jira + Confluence):**
  https://developer.atlassian.com/console/install/8bca0159-89a6-4786-9930-d8a6d0028ae4?signature=AYABeIO1h1D9%2BrCIZV3yF8ErvzIAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBYNy5f1Tcz05YBiDuuIXMTgAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDJf9u30I7UQ%2BqBrp%2FwIBEIA7lWn%2BGf8sJ%2BWnNIOh0y7NqStNq2A37HkxQ7IEkKm3G50cxyA%2BziuYgi%2F54l0AQHbdXGahe%2FV7HHWHLJwAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgEh8h4SUu4%2FMFdvKxzd%2Fi6uAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMR1jr9cZi5YXAbnEWAgEQgDucq%2Fw1jWiqg2SVSI5%2FvnYMIg%2BFplHNsyWOZH8%2BUK0W4BIlDqflcv0u35H9Aha5x9DOn1DdMxVUTXlMXgAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAZ4hfCqsyIk4rdDhSahcv0gAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAxv%2BcgUTjc7hFiLQhsCARCAOxJa6ii9bK2PoINFgReWVYt2yJdR%2BGHXXlzw98Tac9NzlaiBe%2FAZLl%2BTHHzwRXG%2BeLpVGmfY7gpxInGjAgAAAAAMAAAQAAAAAAAAAAAAAAAAAB2hqjy7S0%2BtRn3aXedBN%2F3%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADIowSMfYQZxBO6N6EQpwvBn0nJyxnyl5tDnXuNgzR4ROL8Q42ONsLYZxoYv%2Bbfs9mUWH%2FIYbie5zL7MkaMgEozMjk8%3D&product=confluence&product=jira

## Local Testing & Deployment

```bash
# 1. Install dependencies & run unit/integration tests
npm install
npm test

# 2. Authenticate with Atlassian Forge CLI (requires free Atlassian Cloud Developer Site)
forge login
forge register

# 3. Validate manifest & bundle
forge lint

# 4. Deploy to production & install on Jira + Confluence
forge deploy -e production
forge install -e production --product jira
forge install -e production --product confluence
```

## License
Apache License 2.0 — see [LICENSE](./LICENSE).
