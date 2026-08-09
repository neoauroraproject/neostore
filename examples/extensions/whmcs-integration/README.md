# WHMCS Integration (example scaffold)

Type: `erp`  
Permissions: `orders`, `users`, `settings`, `webhook`, `logging`

## Goal

Sync NeoStore payments and settlements into WHMCS invoices without Core changes.

## Settings

| Key | Type | Description |
|-----|------|-------------|
| `whmcsUrl` | string | Base URL |
| `apiIdentifier` | string | API identifier |
| `apiSecret` | secret | API secret |

## Events to handle

- `PaymentCompleted` → create/pay WHMCS invoice  
- `SettlementCreated` → record affiliate / seller payout notes  
- `TicketCreated` → optional open WHMCS support ticket  

## Install

Package as registry entry with checksum. Super Admin installs from **Community** tab.

Runtime callouts to WHMCS should run in an isolated worker in hardened deployments; Phase 5 stores validated metadata and uses Official APIs for reads.
