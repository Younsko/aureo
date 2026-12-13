# Finary Local — Patrimoine, Investissements Live & Cashflow Mensuel

Application web & mobile (PWA) auto-hébergée inspirée de Finary, conçue pour fonctionner en local et à distance via **Tailscale** (PC + Téléphone), sans abonnement ni paywall.

## Fonctionnalités incluses (100% débloquées)
- **Synthèse** : Patrimoine brut / net / financier, graphique historique interactif (`1J`, `7J`, `1M`, `1A`, `YTD`, `TOUT`), bascule `Valeur / Performance`, donut d'allocation et cartes *Ma performance* avec sparklines.
- **Budget & Cashflow mensuel** : Diagramme **Sankey** interactif (entrées -> sorties par catégorie + disponible), sélection par mois, multi-filtres Comptes & Catégories, graphique Distribution, import **CSV bancaire** (BoursoBank, Fortuneo, Revolut, Trade Republic, N26...) avec auto-catégorisation et dédoublonnage, et **règles récurrentes mensuelles**.
- **Actualisation Live gratuite ("Refresh conséquent")** :
  - Actions, ETFs, PEA/CTO & Métaux précieux via **Yahoo Finance** + conversion FX live (`EUR/USD`, `GBP`, `CHF`).
  - Cryptomonnaies via **CoinGecko** avec sparklines 7 jours.
  - Refresh manuel en 1 clic + planificateur **auto-refresh** configurable (`1` à `60` min) + journal des synchronisations.
- **Analyse avancée & Outils** : Suivi des **dividendes** annuels/mensuels, scanner de **frais cachés**, exposition devises, et simulateur **Intérêts Composés / FIRE**.
- **Tel + PC & Tailscale** :
  - Écoute sur `0.0.0.0:3000` (localhost, LAN, IP Tailscale `100.x.x.x` et MagicDNS).
  - Interface responsive avec barre de navigation mobile, cibles tactiles ≥ 44px et manifeste **PWA** (*Ajouter à l'écran d'accueil*).
  - **Code PIN optionnel** activable dans *Réglages & Tailscale* pour sécuriser l'accès distant.
  - Base de données **SQLite** locale persistante (`data/finary.sqlite`) + export JSON.

## Démarrage rapide

```bash
npm install
npm run build
npm start
```

Ouvrez ensuite :
- Sur PC : `http://localhost:3000`
- Sur Téléphone via Tailscale : `http://<votre-ip-tailscale>:3000` (affiché dans *Réglages & Tailscale* et dans la console au démarrage).

## Développement

```bash
npm run dev
```

## Tests & Vérification

```bash
npm run typecheck
npm test
npm run build
```
