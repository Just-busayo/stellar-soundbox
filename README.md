<div align="center">

# Stellar Soundbox

**Hear the money arrive. Don't trust a screenshot.**

A payment soundbox for traders, built on Stellar.

[Live demo](https://just-busayo.github.io/stellar-soundbox/) · [Trader guide](docs/TRADER_GUIDE.md) · [How it works](docs/ARCHITECTURE.md) · [Roadmap](ROADMAP.md) · [Contribute](CONTRIBUTING.md)

[![CI](https://github.com/Just-busayo/stellar-soundbox/actions/workflows/ci.yml/badge.svg)](https://github.com/Just-busayo/stellar-soundbox/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE)

![Stellar Soundbox on Testnet](docs/screenshot.jpg)

</div>

## The problem
A buyer shows a payment screenshot, the trader releases the goods, and the money never
arrives. Screenshots are easy to fake, and checking a wallet during a busy sale is slow.

## The solution
Open Stellar Soundbox in a browser and enter your public address. When a payment reaches
your account, it reads the amount aloud.

```mermaid
flowchart LR
    B([Buyer]) -->|sends payment| S[(Stellar network)]
    S -->|live stream| A[Soundbox in the browser]
    A -->|reads it aloud| T([Trader])
```

## Features
- Announces incoming XLM, USDC and EURC
- Includes transfers made through smart contracts
- Warns about other tokens, including fake "USDC"
- English and Naija Pidgin
- Shows a banner naming the selected network, so practice money is not mistaken for real money
- Shows whether it is listening, retrying or stopped, and says so aloud if the connection drops or returns
- Ignores payments below a minimum you choose
- Clears a secret key if one is pasted by mistake
- No backend and no build step
- Mark a payment as "Goods released" so it is not honoured twice

## How to use it
1. Open the [live demo](https://just-busayo.github.io/stellar-soundbox/).
2. Paste your **public** address (starts with `G`).
3. Choose **Testnet** (practice money) or **Mainnet** (real money).
4. Choose a voice language and press **Start listening**.
5. Keep the page open, the screen on and the volume up.

**Never enter a secret key** (starts with `S`). The app does not need one.

## Run it locally
You need [Git](https://git-scm.com), Python 3 (local server) and Node.js 22+ (tests).

```bash
git clone https://github.com/Just-busayo/stellar-soundbox.git
cd stellar-soundbox
npm test
npm start
```

Then open http://localhost:8000. On Windows, if `npm start` cannot find `python3`, run
`python -m http.server 8000` instead.

## Try it on testnet
1. In [Stellar Lab](https://lab.stellar.org), choose Testnet. Create two accounts and fund both with Friendbot.
2. Paste the first public address into the app and press **Start listening**.
3. In Stellar Lab, send XLM from the second account to the first.
4. You should hear the payment within a few seconds.

## Limits
- This is early software. Confirm large payments in your own wallet too.
- Only payments that arrive while the app is listening are announced.
- Payment history and settings stay on your device in browser storage (`localStorage`); clearing browser data deletes them.
- Voices depend on your device and browser.

## Contributing
Pick an [open issue](https://github.com/Just-busayo/stellar-soundbox/issues), read the
[contributing guide](CONTRIBUTING.md) and ask to be assigned.

Report security problems privately, as described in [SECURITY.md](SECURITY.md).

## License
[MIT](LICENSE)
