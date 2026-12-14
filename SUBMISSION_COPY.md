# Codegeist 2026 — Devpost Submission Copy (ChangeGuard AI)

- **Project Name:** ChangeGuard AI
- **Tagline (< 60 chars):** Regulated release gate, Rovo Officer & MCP for Jira/Confluence
- **Main Category:** Apps for Specialized Industries
- **Bonus Categories:**
  - Best Agents (`rovo:agent` + `rovo:skill` + 5 `action` tools)
  - Best App with Atlassian MCP (`rovo:mcp` + `skills/release-audit/SKILL.md`)
- **Live Forge Installation Link (Jira + Confluence, Production v2.0.0, Runs on Atlassian eligible):**
  https://developer.atlassian.com/console/install/8bca0159-89a6-4786-9930-d8a6d0028ae4?signature=AYABeIO1h1D9%2BrCIZV3yF8ErvzIAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBYNy5f1Tcz05YBiDuuIXMTgAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDJf9u30I7UQ%2BqBrp%2FwIBEIA7lWn%2BGf8sJ%2BWnNIOh0y7NqStNq2A37HkxQ7IEkKm3G50cxyA%2BziuYgi%2F54l0AQHbdXGahe%2FV7HHWHLJwAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgEh8h4SUu4%2FMFdvKxzd%2Fi6uAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMR1jr9cZi5YXAbnEWAgEQgDucq%2Fw1jWiqg2SVSI5%2FvnYMIg%2BFplHNsyWOZH8%2BUK0W4BIlDqflcv0u35H9Aha5x9DOn1DdMxVUTXlMXgAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAZ4hfCqsyIk4rdDhSahcv0gAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAxv%2BcgUTjc7hFiLQhsCARCAOxJa6ii9bK2PoINFgReWVYt2yJdR%2BGHXXlzw98Tac9NzlaiBe%2FAZLl%2BTHHzwRXG%2BeLpVGmfY7gpxInGjAgAAAAAMAAAQAAAAAAAAAAAAAAAAAB2hqjy7S0%2BtRn3aXedBN%2F3%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADIowSMfYQZxBO6N6EQpwvBn0nJyxnyl5tDnXuNgzR4ROL8Q42ONsLYZxoYv%2Bbfs9mUWH%2FIYbie5zL7MkaMgEozMjk8%3D&product=confluence&product=jira
- **Public GitHub Repo:** https://github.com/AskarovNurmuhammad/changeguard-forge

---

## Inspiration
In fintech, healthcare, insurance, and regulated SaaS organizations, shipping a single production change touches strict regulatory mandates — **SOC 2 CC8.1**, **HIPAA 164.312**, **PCI-DSS v4.0 Req. 6.5**, and **ISO 27001 A.8.32**. Yet release evidence stays fragmented: requirements live in Jira tickets, rollback SOPs live (and silently age) in Confluence, blockers hide in linked issues, and security/compliance approvals disappear into chat threads. We built **ChangeGuard AI** to bring **connected Atlassian context** directly into a real-time release gate so regulated teams can **build with context and ship with confidence**.

## What it does
1. **Jira Issue Compliance Gate (`jira:issuePanel`):** Automatically inspects each Jira issue's description, comments, labels, subtasks, and blocking links alongside matching **Confluence** SOPs/runbooks. Scores changes 0–100 across 8 weighted compliance controls, surfaces hard blockers (missing rollback plan, unresolved blockers, missing mandatory Security/Compliance sign-offs), and generates a deterministic SHA-256 attestation digest.
2. **Governance Sign-Offs & Tamper-Evident Confluence Audit Packets:** Reviewers record Security, Compliance, QA, or CAB approvals right inside Jira (`@forge/kvs`), immediately updating the gate score and posting a Jira audit comment. With one click, ChangeGuard publishes a structured **Confluence Release Audit Packet** (using native Confluence Storage Format macros and tables) and links it back to the Jira issue.
3. **Executive Control Center (`jira:globalPage`):** Scans active Jira releases across the workspace, plots readiness scores with Forge UI Kit's native `BarChart`, ranks hard-blocked releases, and lets admins customize compliance policy thresholds in `@forge/kvs`.
4. **Automatic Jira Watchdog (`trigger`):** Re-evaluates issues on `avi:jira:created:issue` and `avi:jira:updated:issue`, logs score deltas in KVS, and comments automatically if a regression pushes a change into `BLOCKED` state.
5. **ChangeGuard Officer (`rovo:agent` + `rovo:skill`) & ChangeGuard MCP (`rovo:mcp`):** Exposes 5 audited tools (`evaluate-change-readiness`, `search-compliance-sops`, `record-compliance-signoff`, `publish-audit-packet`, `list-blocked-releases`) both inside Rovo Chat and to external MCP-compatible AI coding clients.

## How we built it
- **Platform:** 100% Atlassian Forge (`nodejs24.x`, `arm64`, `@forge/react` UI Kit 2, `@forge/bridge`, `@forge/api`, `@forge/kvs`, `@forge/resolver`) — zero external servers or third-party data egress ("Runs on Atlassian" architecture).
- **Cross-Product APIs:** Jira Cloud REST API v3 (`/rest/api/3/issue`, `/rest/api/3/search/jql`, `/rest/api/3/issue/{key}/comment`, `/rest/api/3/myself`) + Confluence Cloud REST API v2 & CQL (`/wiki/rest/api/content/search`, `/wiki/api/v2/spaces`, `/wiki/api/v2/pages`).
- **AI & MCP Modules:** Native `rovo:agent`, `rovo:skill` (`skills/release-audit/SKILL.md`), `rovo:mcp`, and 5 typed `action` modules.
- **Verification:** Comprehensive Vitest unit and end-to-end mocked workflow suite validating domain detection, fail-closed hard blockers, SOP staleness drift, dual sign-offs, Confluence XHTML generation, and manifest-to-handler integrity.

## Demo Video Script (< 4 minutes, Public YouTube)
1. **0:00 – 0:35 (Problem & Context):** Open a regulated Jira ticket (e.g., *"Update Stripe cardholder checkout settlement"* or *"Enable encrypted FHIR clinical discharge export"*). Explain why manual SOC2/HIPAA/PCI release checks stall deployments or miss blockers.
2. **0:35 – 1:30 (Jira Issue Panel & Hard Blockers):** Show **ChangeGuard Compliance Gate** flagging `CRITICAL RISK`, `BLOCKED — DO NOT SHIP`, missing rollback plan (`C2`), unresolved Jira blocker (`C5`), and missing Security/Compliance sign-offs (`C8`). Switch frameworks (`PCI-DSS` / `HIPAA`) live.
3. **1:30 – 2:20 (Sign-Offs & 1-Click Confluence Audit Packet):** Record Security & Compliance sign-offs right in the panel, watch the score jump to `Approved to Ship` + Jira audit comment appear, then click **Publish Audit Packet to Confluence** and open the live Confluence page showing the 8-control table and SHA-256 Attestation Digest.
4. **2:20 – 3:05 (Global Control Center & Policy):** Open **ChangeGuard AI Control Center** in Jira to show the `BarChart`, ranked blocked-release queue, and KVS Governance Policy editor.
5. **3:05 – 3:50 (Rovo Agent & Atlassian MCP Bonus Demo):** Open Rovo Chat, ask **ChangeGuard Officer** *"Which active Jira releases are currently blocked?"* and *"Audit PROJ-1 for HIPAA release readiness"*, and show `manifest.yml` (`rovo:agent`, `rovo:skill`, `rovo:mcp`) + `skills/release-audit/SKILL.md`.
