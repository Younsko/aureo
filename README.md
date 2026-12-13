# Aureo — Patrimoine, Investissements Live & Cashflow Mensuel

Application web & mobile (PWA) auto-hébergée pour suivre tes **vrais comptes** (**Interactive Brokers / IBKR**, **Trade Republic**, **Revolut**, **BoursoBank**, **Fortuneo**, PEA, CTO, Cryptos, Immobilier) et ton **cashflow mensuel** en local ou via **Tailscale** (PC + Téléphone), sans abonnement et sans données de démonstration.

## Fonctionnalités
- **Synthèse** : Patrimoine brut / net / financier, bascule `Valeur / Performance`, graphique historique (`1J`, `7J`, `1M`, `1A`, `YTD`, `TOUT`), donut *Allocation* et *Ma performance* avec sparklines.
- **Courtiers & Banques** : Préréglages **IBKR**, **Trade Republic**, **Revolut**, **BoursoBank**, **Fortuneo**, **Degiro**, **Kraken/Binance**, **Ledger**, plus **import CSV positions courtiers** (IBKR Activity Statement `Open Positions` ou CSV générique `Ticker;Nom;Quantité;PRU;Devise`).
- **Budget & Cashflow mensuel** : Diagramme **Sankey** interactif (*Entrées* → *Sorties* par catégorie + *Disponible*), filtres multi-comptes & multi-catégories, import **CSV bancaire** (Revolut avec conversion multi-devises auto, Trade Republic, BoursoBank, N26, Wise...), dédoublonnage et **règles récurrentes mensuelles**.
- **Actualisation Live gratuite** : Yahoo Finance (Actions, ETFs, Métaux, taux FX EUR/USD/GBP/CHF) + CoinGecko (Cryptos), refresh manuel en 1 clic et **auto-refresh** configurable (`1` à `60` min).
- **Analyse & Outils** : Dividendes prévisionnels, scanner de frais annuels, devises et simulateur d’intérêts composés / FIRE.
- **Tel + PC & Tailscale** : Écoute sur `0.0.0.0:3000`, PWA installable sur téléphone, base **SQLite** persistante (`data/aureo.sqlite`), **Code PIN optionnel** et export JSON.

## Démarrage rapide

```bash
npm install
npm run build
npm start
```

Ouvre ensuite :
- Sur PC : `http://localhost:3000`
- Sur Téléphone via Tailscale : `http://<ton-ip-tailscale>:3000` (affiché dans *Réglages & Tailscale*).
