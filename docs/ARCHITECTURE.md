# How it works

The app is a static page. The browser talks directly to Horizon, Stellar's public API.

    Horizon stream -> parsePayments -> minimum filter -> list + speech

| File | What it does |
|---|---|
| `index.html` | Page, form and styles |
| `src/app.js` | Form handling, the live stream, the payment list and speech |
| `src/stellar.js` | Address check, exact amounts, SEP-7 payment URIs, reading payment records |
| `src/qr.js` | Zero-dependency QR code encoder and SVG path helper |
| `src/address.js` | Explains address mistakes and clears pasted secret keys |
| `src/announce.js` | Spoken phrases for each language |
| `test/stellar.test.js` | Tests for `stellar.js` and `announce.js` |
| `test/qr.test.js` | Tests for `qr.js` |

## Payment flow
1. `app.js` checks the address, including its checksum.
2. It opens an `EventSource` on `/accounts/{address}/payments?cursor=now`.
3. `parsePayments` keeps incoming `payment`, path payment and `create_account` records, plus
   what the account gained from each contract call (`asset_balance_changes`).
4. Records already seen, or below the minimum, are skipped.
5. The payment is listed and spoken.

## Which tokens are trusted
Only XLM, and USDC and EURC from Circle's issuer accounts for the selected network. A token's name
alone proves nothing, because anyone can issue a token called "USDC" or "XLM".

## Rules for changes
- Compare amounts with `toStroops`, never with floating point numbers.
- Insert outside data with `textContent`, never as HTML.
- Keep `stellar.js` free of page code so it can be tested.

## Adding a language
Add an entry to `PHRASES` in `src/announce.js` with `label`, `paid` and `warn`, then add a
test. It appears in the language menu automatically. Have a fluent speaker check it.
