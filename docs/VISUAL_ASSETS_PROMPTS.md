# Aureo — Guide & Prompts Exact des Visuels (Drop-In)

Ce document contient **tous les visuels supportés automatiquement par Aureo**, avec leurs **dimensions exactes**, **ratios**, **noms de fichiers**, **zones de sécurité (safe-zones)** et **prompts prêts à copier-coller** pour les deux thèmes :
1. **Thème Sombre** : *Obsidian Emerald & Gold*
2. **Thème Clair** : *Botanical Sage & Ivory*

## Comment les intégrer (0 code à modifier)
1. Génère l'image avec l'outil de ton choix (Midjourney, Flux, Nano Banana, GPT Image).
2. Exporte-la en **`.webp`** (qualité 82–88 %, idéalement `< 150 Ko` pour un chargement instantané sur mobile via Tailscale).
3. Dépose le fichier dans **`public/visuals/`** avec le **nom exact** ci-dessous.
4. Rafraîchis ton navigateur : le composant `VisualSlot` détecte automatiquement l'image et l'affiche en arrière-plan !

---

## Tableau récapitulatif des emplacements

| Fichier cible (`public/visuals/...`) | Dimensions exactes | Ratio | Où il apparaît | Safe-zone texte |
|---|---|---|---|---|
| `hero-botanical-dark.webp` | **1600 × 640 px** | `5:2` | Bannière Synthèse (Thème Sombre) | Tiers gauche sombre (solde) |
| `hero-botanical-light.webp` | **1600 × 640 px** | `5:2` | Bannière Synthèse (Thème Clair) | Tiers gauche uni sauge (solde blanc) |
| `empty-portfolio-dark.webp` | **1600 × 720 px** | `20:9` | Écran d'accueil `0 €` (Thème Sombre) | Moitié gauche calme |
| `empty-portfolio-light.webp` | **1600 × 720 px** | `20:9` | Écran d'accueil `0 €` (Thème Clair) | Moitié gauche calme |
| `islamic-banner-dark.webp` | **1600 × 480 px** | `10:3` | En-tête onglet Charia (Thème Sombre) | Centre-gauche épuré |
| `islamic-banner-light.webp` | **1600 × 480 px** | `10:3` | En-tête onglet Charia (Thème Clair) | Centre-gauche épuré |
| `card-texture-metal.webp` | **1024 × 640 px** | `1.6:1` | Texture optionnelle carte 3D | Surface uniforme |
| `academy-hero-dark.webp` | **1400 × 520 px** | `~2.7:1` | En-tête Académie (Lot 2, Sombre) | Moitié gauche |
| `academy-hero-light.webp` | **1400 × 520 px** | `~2.7:1` | En-tête Académie (Lot 2, Clair) | Moitié gauche |

---

## Prompts exacts à copier-coller

### 1. `hero-botanical-dark.webp` (`1600 × 640 px`, ratio `5:2`)
> **Prompt :**
> Minimalist dark luxury architectural background, matte obsidian black basalt stone on the left side fading into deep emerald forest glass refraction and subtle brushed champagne gold hairline light rays on the right, ultra-clean private banking editorial aesthetic, calm dark left third for white typography overlay, no text, no logos, no people, soft studio lighting, photorealistic, 8k --ar 5:2

### 2. `hero-botanical-light.webp` (`1600 × 640 px`, ratio `5:2`)
> **Prompt :**
> Minimalist botanical fintech editorial background, smooth muted sage green gradient (#3A593F to #7A9B75) on the left two-thirds for clean white text overlay, subtle sunlit mossy stone and soft eucalyptus leaf shadow on the far right edge, serene modern Swiss private banking aesthetic, no text, no logos, no clutter, soft natural morning light, photorealistic --ar 5:2

### 3. `empty-portfolio-dark.webp` (`1600 × 720 px`, ratio `20:9`)
> **Prompt :**
> Sleek matte-black brushed titanium wealth card resting at a slight angle on dark mossy volcanic stone, subtle warm champagne gold rim light and deep emerald ambient glow, minimalist editorial product photography, left side clean dark negative space for UI text, no text on card, no logos, ultra-sharp, 8k --ar 20:9

### 4. `empty-portfolio-light.webp` (`1600 × 720 px`, ratio `20:9`)
> **Prompt :**
> Sleek matte-black architectural metal card balanced on lush dark green moss stone against a soft sage-ivory studio backdrop, warm natural sunlight, clean calm negative space on the left for typography, modern editorial fintech aesthetic, no text, no logos, photorealistic --ar 20:9

### 5. `islamic-banner-dark.webp` (`1600 × 480 px`, ratio `10:3`)
> **Prompt :**
> Contemporary minimalist Islamic geometric architectural relief in matte obsidian emerald stone with ultra-fine brushed champagne gold inlays on the right side, fading into smooth dark slate-green on the left, sober luxury private banking aesthetic, no text, no calligraphy, soft directional studio light --ar 10:3

### 6. `islamic-banner-light.webp` (`1600 × 480 px`, ratio `10:3`)
> **Prompt :**
> Contemporary minimalist Islamic geometric architectural relief carved in warm ivory travertine and soft sage stone with delicate brushed gold accents on the right, clean calm ivory-sage negative space on the left, serene daylight, no text, no calligraphy, photorealistic --ar 10:3

### 7. `card-texture-metal.webp` (`1024 × 640 px`, ratio `1.6:1`)
> **Prompt :**
> Seamless flat top-down texture of dark brushed obsidian titanium metal with ultra-subtle micro-grain and faint warm gold metallic sheen, uniform lighting, no text, no logos, 4k material texture --ar 16:10

### 8. `academy-hero-dark.webp` & `academy-hero-light.webp` (`1400 × 520 px`, ratio `~2.7:1`)
> **Prompt (Dark) :**
> Minimalist architectural library desk in dark walnut and matte obsidian stone, subtle warm brass lamp glow and emerald glass accent on the right, clean dark negative space on the left, no text, editorial photography --ar 27:10
>
> **Prompt (Light) :**
> Minimalist architectural study in warm travertine stone, sage linen and brushed brass accents on the right, soft morning sunlight, clean ivory negative space on the left, no text, editorial photography --ar 27:10
