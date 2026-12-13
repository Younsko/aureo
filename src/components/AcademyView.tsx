import React, { useMemo, useState } from 'react';
import { BookOpen, ChevronDown, Clock, GraduationCap, Layers, Scale, ShieldCheck } from 'lucide-react';
import type { TaxCountryCode } from '../../shared/types';
import type { ResolvedTheme } from '../utils/theme';
import { formatEur } from '../utils/format';
import { BrandLogo } from './BrandLogo';
import { VisualSlot } from './VisualSlot';

interface AcademyViewProps {
  theme: ResolvedTheme;
  country: TaxCountryCode;
  islamicMode: boolean;
  hideBalances: boolean;
}

interface GuideCard {
  id: string;
  title: string;
  horizon: 'short' | 'medium' | 'long' | 'all';
  level: 'Débutant' | 'Intermédiaire' | 'Avancé';
  islamicTag?: boolean;
  summary: string;
  keyPoints: string[];
}

const GUIDES: GuideCard[] = [
  {
    id: 'pea-vs-cto-hiws',
    title: 'PEA vs CTO (IBKR / Trade Republic) : où loger HIWS & ses ETFs ?',
    horizon: 'long',
    level: 'Débutant',
    islamicTag: true,
    summary:
      'Le PEA offre 17,2 % de fiscalité après 5 ans (en France) mais est limité aux actions européennes et ETFs synthétiques éligibles. Le CTO est illimité et donne accès aux vrais ETFs physiques conformes Charia comme HIWS.',
    keyPoints: [
      'En France, aucun ETF Monde physique conforme Charia (HIWS, ISWD, IGDA) n’est éligible au PEA : passer par un CTO (ex: Interactive Brokers ou Trade Republic) est donc la voie standard.',
      'Sur PEA, un investisseur musulman peut toutefois sélectionner des actions européennes individuelles conformes (ex: Air Liquide, Schneider, Hermès après screening).',
      'Domicile Irlande (IE) sur HIWS : l’ETF ne paie que 15 % de retenue US sur les dividendes américains (contre 30 % au Luxembourg ou en direct sans traité).',
      'Pense au formulaire Cerfa 3916 chaque année en France pour déclarer ton CTO étranger (IBKR, Revolut, Trade Republic).',
    ],
  },
  {
    id: 'acc-vs-dist',
    title: 'ETF Capitalisant (ACC) vs Distribuant (DIST) : l’impact composé',
    horizon: 'long',
    level: 'Débutant',
    summary:
      'Un ETF ACC (comme HIWS ou IGDA) réinvestit automatiquement les dividendes sans déclencher d’impôt chaque année. Un ETF DIST (ISWD, ISUS, SPUS) verse du cash sur ton compte, souvent taxé immédiatement sur CTO.',
    keyPoints: [
      'En phase de construction de patrimoine (> 8 ans), ACC évite le frottement fiscal annuel (30 % en France/Belgique sur CTO) et laisse les intérêts composés tourner à plein régime.',
      'En phase de rente ou si tu veux du cashflow mensuel/trimestriel visible, DIST simplifie les retraits sans vendre de parts.',
      'En finance islamique : même sur un ETF ACC (HIWS), une légère purification (Tathir ~0,8 % des dividendes internes) reste calculable annuellement dans l’onglet Charia.',
    ],
  },
  {
    id: 'physical-vs-synthetic',
    title: 'Réplication Physique vs Synthétique (Swap) : enjeu clé',
    horizon: 'long',
    level: 'Intermédiaire',
    islamicTag: true,
    summary:
      'Un ETF physique achète réellement les actions de l’indice. Un ETF synthétique (comme CW8 ou ESE sur PEA) utilise un contrat de swap avec une banque pour échanger la performance d’un panier européen contre l’indice mondial.',
    keyPoints: [
      'Les ETFs synthétiques permettent de mettre du S&P 500 ou MSCI World dans un PEA français, mais posent un risque de contrepartie bancaire et sont majoritairement considérés non conformes en finance islamique.',
      'HIWS, ISWD, IGDA, SPUS et GOLD.PA sont 100 % à réplication physique : tu détiens indirectement des actifs réels.',
    ],
  },
  {
    id: 'short-horizon',
    title: 'Horizon Court Terme (< 3 ans) : protéger son capital',
    horizon: 'short',
    level: 'Débutant',
    summary:
      'L’argent dont tu as besoin sous 3 ans (matelas de sécurité, apport immobilier proche, impôts) ne doit pas être exposé à une chute de -30 % en bourse.',
    keyPoints: [
      'Conventionnel : Livret A / LDDS (exonéré en France), fonds monétaires ou comptes rémunérés.',
      'Finance Islamique : Liquidités disponibles sans Riba (compte courant dédié) + éventuellement une fraction en Or physique alloué si horizon 2–3 ans.',
    ],
  },
  {
    id: 'medium-horizon',
    title: 'Horizon Moyen Terme (3 – 8 ans) : équilibrer rendement & stabilité',
    horizon: 'medium',
    level: 'Intermédiaire',
    summary:
      'Pour un projet à 5 ans (résidence principale, expatriation, création d’entreprise), combine socle stable et poche croissance progressive.',
    keyPoints: [
      'Évite le 100 % actions/crypto sur un horizon fixe de 4 ans : un krach au mauvais moment bloque ton projet.',
      'Allège progressivement le risque 18 mois avant l’échéance prévue.',
    ],
  },
  {
    id: 'dca-vs-lumpsum',
    title: 'DCA (Investissement programmé) vs Lump Sum & Risque de change',
    horizon: 'all',
    level: 'Intermédiaire',
    summary:
      'Investir une somme fixe chaque mois (DCA) lisse ton prix d’achat (PRU), supprime l’émotion et automatise la discipline. Sur le long terme, la devise de cotation (EUR vs USD) compte beaucoup moins que les devises des entreprises sous-jacentes.',
    keyPoints: [
      'Acheter HIWS en EUR ou en USD expose aux mêmes entreprises mondiales (~72 % US) : inutile de payer cher pour du "EUR Hedged" sur 15+ ans.',
      'Sur IBKR, convertis tes EUR en USD au taux spot interbancaire (~2 $ fixe) ou utilise la cotation EUR si disponible pour minimiser les frais de change.',
    ],
  },
  {
    id: 'ter-vs-td',
    title: 'Frais (TER) vs Tracking Difference & WHT Irlande/Luxembourg',
    horizon: 'long',
    level: 'Avancé',
    summary:
      'Un ETF affiché à 0,20 % de frais au Luxembourg peut coûter plus cher en réel qu’un ETF à 0,30 % en Irlande à cause de la retenue à la source américaine (WHT) de 30 % vs 15 % !',
    keyPoints: [
      'Sur un indice à 2 % de dividendes US : 15 % de WHT économisés grâce au domicile Irlande (IE) = +0,30 % de performance nette gratuite chaque année.',
      'Pour les résidents aux Émirats (AE) ou en Arabie Saoudite (SA), le domicile Irlande (HIWS) est doublement décisif car il divise par deux la WHT US (15 % vs 30 %).',
    ],
  },
];

export const AcademyView: React.FC<AcademyViewProps> = ({ theme, country, islamicMode, hideBalances }) => {
  const [horizonFilter, setHorizonFilter] = useState<'all' | 'short' | 'medium' | 'long'>('all');
  const [onlyIslamic, setOnlyIslamic] = useState(false);
  const [openGuideId, setOpenGuideId] = useState<string>('pea-vs-cto-hiws');

  // Interactive ACC vs DIST simulator
  const [simCap, setSimCap] = useState(20000);
  const [simMonthly, setSimMonthly] = useState(500);
  const [simYears, setSimYears] = useState(15);
  const [simDivYield, setSimDivYield] = useState(2.2);
  const simPriceGrowth = 6.0;

  const divTaxPct = country === 'AE' || country === 'SA' ? 0 : country === 'MA' ? 12.5 : country === 'US' ? 15 : 30;

  const accVsDist = useMemo(() => {
    let accVal = simCap;
    let distVal = simCap;
    const totalRate = (simPriceGrowth + simDivYield) / 100;
    const distEffectiveRate = (simPriceGrowth + simDivYield * (1 - divTaxPct / 100)) / 100;

    for (let y = 0; y < simYears; y++) {
      accVal = (accVal + simMonthly * 12) * (1 + totalRate);
      distVal = (distVal + simMonthly * 12) * (1 + distEffectiveRate);
    }
    return {
      accVal: Math.round(accVal),
      distVal: Math.round(distVal),
      advantage: Math.round(accVal - distVal),
    };
  }, [simCap, simMonthly, simYears, simDivYield, simPriceGrowth, divTaxPct]);

  const filteredGuides = GUIDES.filter((g) => {
    if (horizonFilter !== 'all' && g.horizon !== horizonFilter && g.horizon !== 'all') return false;
    if (onlyIslamic && !g.islamicTag) return false;
    return true;
  });

  const isLight = theme === 'light';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {/* Studio Photography Hero */}
      <section className={`hero-editorial ${isLight ? 'is-ivory-light' : ''}`} style={{ minBlockSize: 190, padding: '26px 30px' }}>
        <VisualSlot
          slot="academy-hero"
          theme={theme}
          scrim={isLight ? 'light-ivory' : 'dark'}
          alt="Bibliothèque Académie Aureo"
        />
        <div className="hero-editorial-content">
          <span className="brand-badge" style={{ alignSelf: 'flex-start' }}>
            <GraduationCap size={12} style={{ marginRight: 4, verticalAlign: 'middle' }} /> Académie Aureo
          </span>
          <h1 style={{ fontSize: 'clamp(1.45rem, 2.5vw, 2rem)', fontWeight: 700 }}>
            Comprendre les enveloppes, horizons & stratégies
          </h1>
          <p
            style={{
              margin: 0,
              fontSize: '0.88rem',
              color: isLight ? '#465249' : 'rgba(244,246,245,0.82)',
              lineHeight: 1.5,
            }}
          >
            PEA vs CTO (IBKR / Trade Republic), ACC vs DIST, réplication physique, fiscalité internationale et finance islamique — expliqué clairement, sans jargon.
          </p>
        </div>
      </section>

      {/* Interactive ACC vs DIST Simulator */}
      <section className="card">
        <div className="card-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Scale size={18} color="var(--emerald)" />
            <h2 className="card-title">Simulateur interactif : ACC (Capitalisant) vs DIST (Distribuant)</h2>
          </div>
          <span className="brand-badge">Fiscalité dividendes ({country}) : {divTaxPct} %</span>
        </div>

        <div className="dashboard-grid" style={{ alignItems: 'center' }}>
          <div className="form-grid">
            <div className="field">
              <label htmlFor="ac-cap">Capital initial (€)</label>
              <input id="ac-cap" type="number" value={simCap} onChange={(e) => setSimCap(Number(e.target.value) || 0)} />
            </div>
            <div className="field">
              <label htmlFor="ac-dca">Versement mensuel (€)</label>
              <input id="ac-dca" type="number" value={simMonthly} onChange={(e) => setSimMonthly(Number(e.target.value) || 0)} />
            </div>
            <div className="field">
              <label htmlFor="ac-yrs">Horizon : {simYears} ans</label>
              <input id="ac-yrs" type="range" min="5" max="30" value={simYears} onChange={(e) => setSimYears(Number(e.target.value))} />
            </div>
            <div className="field">
              <label htmlFor="ac-div">Dividende annuel : {simDivYield} % (+{simPriceGrowth}% cours)</label>
              <input id="ac-div" type="range" min="0.5" max="6" step="0.1" value={simDivYield} onChange={(e) => setSimDivYield(Number(e.target.value))} />
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div className="surface-soft" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <div style={{ fontSize: '0.78rem', color: 'var(--emerald)', fontWeight: 600 }}>ETF ACC (ex: HIWS, IGDA)</div>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Dividendes réinvestis bruts</div>
              </div>
              <strong className="tabular" style={{ fontSize: '1.25rem' }}>{formatEur(accVsDist.accVal, hideBalances)}</strong>
            </div>

            <div className="surface-soft" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', fontWeight: 600 }}>ETF DIST (ex: ISWD, SPUS)</div>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Frottement fiscal annuel {divTaxPct} %</div>
              </div>
              <strong className="tabular" style={{ fontSize: '1.25rem' }}>{formatEur(accVsDist.distVal, hideBalances)}</strong>
            </div>

            <div className="surface-soft" style={{ background: 'var(--green-muted)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--green)' }}>Avantage composé ACC</span>
              <strong className="tabular" style={{ fontSize: '1.2rem', color: 'var(--green)' }}>
                +{formatEur(accVsDist.advantage, hideBalances)}
              </strong>
            </div>
          </div>
        </div>
      </section>

      {/* Visual Envelopes Matrix */}
      <section className="card">
        <div className="card-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Layers size={18} color="var(--gold)" />
            <h2 className="card-title">Quelle enveloppe choisir selon ta manœuvre ?</h2>
          </div>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 12 }}>
          {[
            {
              logo: 'Interactive Brokers',
              title: 'CTO International (IBKR / TR)',
              tag: 'Accès Mondial & HIWS',
              points: 'Accès direct à HIWS, ISWD, SPUS, actions US/Monde, Or physique. Sans plafond. Fiscalité standard du pays (30 % FR, 0 % EAU/KSA/CH PV).',
            },
            {
              logo: 'Fortuneo',
              title: 'PEA (France)',
              tag: '17,2 % après 5 ans',
              points: 'Idéal jusqu’à 150 000 € de versements pour actions européennes conformes ou ETFs éligibles PEA (attention : pas d’ETF Monde Halal physique).',
            },
            {
              logo: 'Linxea',
              title: 'Assurance Vie / ISA / CELI',
              tag: 'Succession & Exonération',
              points: 'En France : abattement après 8 ans + transmission. Au UK (ISA £20k/an) ou Canada (CELI) : 0 % d’impôt à vie même sur HIWS !',
            },
          ].map((env) => (
            <div key={env.title} className="surface-soft" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <BrandLogo name={env.logo} size={30} />
                <div>
                  <div style={{ fontWeight: 700, fontSize: '0.9rem' }}>{env.title}</div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--emerald)', fontWeight: 600 }}>{env.tag}</div>
                </div>
              </div>
              <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--text-secondary)', lineHeight: 1.48 }}>{env.points}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Filterable Horizon Guides */}
      <section className="card">
        <div className="card-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <BookOpen size={18} color="var(--emerald)" />
            <h2 className="card-title">Guides pratiques par horizon ({filteredGuides.length})</h2>
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <div className="pill-group">
              {(
                [
                  ['all', 'Tous horizons'],
                  ['short', '< 3 ans'],
                  ['medium', '3 – 8 ans'],
                  ['long', '8+ ans'],
                ] as const
              ).map(([id, lbl]) => (
                <button key={id} type="button" className={`pill-btn ${horizonFilter === id ? 'active' : ''}`} onClick={() => setHorizonFilter(id)}>
                  {lbl}
                </button>
              ))}
            </div>

            {islamicMode && (
              <button
                type="button"
                className={`btn-secondary ${onlyIslamic ? 'is-active' : ''}`}
                style={onlyIslamic ? { borderColor: 'var(--emerald)', color: 'var(--emerald)', background: 'var(--emerald-muted)' } : undefined}
                onClick={() => setOnlyIslamic((v) => !v)}
              >
                <ShieldCheck size={14} /> Focus Finance Islamique
              </button>
            )}
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {filteredGuides.map((g) => {
            const isOpen = openGuideId === g.id;
            return (
              <div key={g.id} className="surface-soft" style={{ padding: 0, overflow: 'hidden' }}>
                <button
                  type="button"
                  onClick={() => setOpenGuideId(isOpen ? '' : g.id)}
                  style={{
                    width: '100%',
                    padding: '15px 18px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 12,
                    textAlign: 'left',
                  }}
                >
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <strong style={{ fontSize: '0.94rem' }}>{g.title}</strong>
                      <span className="nav-pill" style={{ marginInlineStart: 0 }}>{g.level}</span>
                      {g.islamicTag && <span className="brand-badge">Charia</span>}
                    </div>
                    <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: 4 }}>{g.summary}</div>
                  </div>
                  <ChevronDown
                    size={18}
                    color="var(--text-secondary)"
                    style={{ flexShrink: 0, transform: isOpen ? 'rotate(180deg)' : 'none', transition: 'transform 0.15s ease' }}
                  />
                </button>

                {isOpen && (
                  <div style={{ padding: '0 18px 16px', borderTop: '1px solid var(--border-subtle)', paddingTop: 12 }}>
                    <ul style={{ margin: 0, paddingLeft: 18, display: 'flex', flexDirection: 'column', gap: 7, fontSize: '0.84rem', color: 'var(--text-primary)' }}>
                      {g.keyPoints.map((pt, i) => (
                        <li key={i} style={{ lineHeight: 1.5 }}>{pt}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            );
          })}
        </div>
        <Clock size={0} style={{ display: 'none' }} />
      </section>
    </div>
  );
};
