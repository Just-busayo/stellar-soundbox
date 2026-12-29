# How it works

The app is a static page. The browser talks directly to Horizon, Stellar's public API.

## Parts
```mermaid
flowchart TD
    H[(Horizon)] -->|payment stream| APP[src/app.js]
    UI[index.html] <--> APP
    APP --> ADDR["src/address.js: address help"]
    APP --> ST["src/stellar.js: read payments"]
    APP --> AN["src/announce.js: phrases"]
    APP --> V[Browser speech]
```

| File | What it does |
|---|---|
| `index.html` | Page, form and styles |
| `src/app.js` | Form handling, the live stream, the payment list and speech |
| `src/stellar.js` | Address check, exact amounts, SEP-7 payment URIs, reading payment records |
| `src/qr.js` | Zero-dependency QR code encoder and SVG path helper |
| `src/app.js` | Form handling, live stream, payment list and speech |
| `src/stellar.js` | Address check, exact amounts, reading payment records, explorer links |
| `src/address.js` | Explains address mistakes and clears pasted secret keys |
| `src/memo.js` | Fetches the memo from a payment's transaction |
| `src/announce.js` | Spoken phrases for each language |
| `src/settings.js` | Saves and restores settings safely in `localStorage` |
| `src/when.js` | Payment time, with the date when it is not from today |
| `test/stellar.test.js` | Tests for `stellar.js` and `announce.js` |
| `test/qr.test.js` | Tests for `qr.js` |
| `test/settings.test.js` | Tests for `settings.js` |

## Payment flow
1. `app.js` checks the address, including its checksum, and checks Horizon (`/accounts/{address}`) to confirm the account is funded.
2. It opens an `EventSource` on `/accounts/{address}/payments?cursor=now`.
3. `parsePayments` keeps incoming `payment`, path payment and `create_account` records, plus
   what the account gained from each contract call (`asset_balance_changes`).
4. Records already seen, or below the minimum, are skipped.
5. The payment is listed and spoken.

## Which tokens are trusted
Only XLM, and USDC and EURC from Circle's issuer accounts for the selected network. A token's name
alone proves nothing, because anyone can issue a token called "USDC" or "XLM".
| `test/` | Automated tests |

## A payment, step by step
```mermaid
sequenceDiagram
    participant T as Trader
    participant A as Soundbox
    participant H as Horizon
    T->>A: Enter address and press Start
    A->>H: Open payment stream
    H-->>A: New record
    A->>A: Keep incoming payments, check the token
    A-->>T: Show and speak it
    A->>H: Ask for the memo
    H-->>A: Memo, if there is one
    A-->>T: Add the memo to the row
```

The memo never delays the alert. If it cannot be fetched, the row stays as it is.

## What gets announced
```mermaid
flowchart TD
    R[Record from Horizon] --> I{Incoming to you?}
    I -->|No| X[Ignore]
    I -->|Yes| D{Seen already or below minimum?}
    D -->|Yes| X
    D -->|No| K{Trusted token?}
    K -->|Yes| P[Say the amount]
    K -->|No| W[Say a warning]
```

Trusted means XLM, or USDC or EURC from Circle's issuer account for the selected network.
A token's name alone proves nothing, because anyone can issue a token with that name.

## Rules for changes
- Compare amounts with `toStroops`, never with floating point numbers.
- Insert outside data with `textContent`, never as HTML.
- Keep `stellar.js` free of page code so it can be tested.

## Adding a language
Add an entry to `PHRASES` in `src/announce.js` with `label`, `paid` and `warn`, then add a
test. It appears in the language menu automatically. Have a fluent speaker check it.
