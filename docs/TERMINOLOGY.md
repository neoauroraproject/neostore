# NeoStore terminology

Plain-language terms for seller, platform, and customer UI. Prefer these labels over internal system nouns.

| Term | Meaning |
| --- | --- |
| **Customer** | A buyer of products from a store. Not a seller account. |
| **Seller** | A merchant who runs a store on the marketplace. |
| **Store** | The seller’s shopfront and catalog workspace (products, orders, theme). |
| **Wallet** | The seller’s money overview: earnings waiting, ready to pay out, and history. |
| **Available balance** | Money ready to pay out after fees. Not pending order totals. |
| **Settlement** | A payout of available balance from the platform to the seller. |
| **Payment** | How a customer paid for an order (method, status, amount, receipt). |
| **Order** | A customer purchase progressing through review, delivery, and completion. |
| **Delivery** | Fulfilling what the customer bought (manual handoff, code, or entitlement). |

## Avoid in UI

- Extension IDs, ledger enums, webhook paths, and framework names as primary labels.
- Parallel names for the same outcome (e.g. “Settleable” vs “Available balance”).
- Fabricated metrics or “Phase next” placeholders.
