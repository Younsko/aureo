import React from 'react';

interface BrandLogoProps {
  name: string;
  size?: number;
}

interface BrandSpec {
  bg: string;
  fg: string;
  render: (size: number) => React.ReactNode;
}

function resolveBrand(rawName: string): BrandSpec | null {
  const n = rawName.toLowerCase();

  if (n.includes('interactive brokers') || n.includes('ibkr')) {
    return {
      bg: '#D92D20',
      fg: '#FFFFFF',
      render: (s) => (
        <svg width={s * 0.62} height={s * 0.62} viewBox="0 0 24 24" fill="none">
          <path d="M5 19L15 5H19L9 19H5Z" fill="currentColor" />
          <circle cx="16.5" cy="16.5" r="3" fill="currentColor" />
        </svg>
      ),
    };
  }
  if (n.includes('trade republic')) {
    return {
      bg: '#111315',
      fg: '#FFFFFF',
      render: (s) => (
        <svg width={s * 0.62} height={s * 0.62} viewBox="0 0 24 24" fill="none">
          <path d="M4 7H20V10H13.5V19H10.5V10H4V7Z" fill="currentColor" />
          <rect x="16" y="13" width="4" height="6" rx="1" fill="#10B981" />
        </svg>
      ),
    };
  }
  if (n.includes('revolut')) {
    return {
      bg: '#14171A',
      fg: '#FFFFFF',
      render: (s) => (
        <span style={{ fontWeight: 800, fontSize: s * 0.52, fontFamily: 'Plus Jakarta Sans, sans-serif', letterSpacing: '-0.04em' }}>
          R
        </span>
      ),
    };
  }
  if (n.includes('bourso')) {
    return {
      bg: '#D91A60',
      fg: '#FFFFFF',
      render: (s) => <span style={{ fontWeight: 800, fontSize: s * 0.48 }}>B</span>,
    };
  }
  if (n.includes('fortuneo')) {
    return {
      bg: '#00875A',
      fg: '#FFFFFF',
      render: (s) => <span style={{ fontWeight: 800, fontSize: s * 0.48 }}>F</span>,
    };
  }
  if (n.includes('bourse direct')) {
    return {
      bg: '#1D4ED8',
      fg: '#FFFFFF',
      render: (s) => <span style={{ fontWeight: 800, fontSize: s * 0.4 }}>BD</span>,
    };
  }
  if (n.includes('degiro')) {
    return {
      bg: '#009FDF',
      fg: '#FFFFFF',
      render: (s) => <span style={{ fontWeight: 800, fontSize: s * 0.46 }}>D</span>,
    };
  }
  if (n.includes('trading 212')) {
    return {
      bg: '#00A8E8',
      fg: '#FFFFFF',
      render: (s) => <span style={{ fontWeight: 800, fontSize: s * 0.36 }}>212</span>,
    };
  }
  if (n.includes('scalable')) {
    return {
      bg: '#5E35B1',
      fg: '#FFFFFF',
      render: (s) => <span style={{ fontWeight: 800, fontSize: s * 0.46 }}>S</span>,
    };
  }
  if (n.includes('binance')) {
    return {
      bg: '#F0B90B',
      fg: '#111111',
      render: (s) => (
        <svg width={s * 0.6} height={s * 0.6} viewBox="0 0 24 24" fill="currentColor">
          <path d="M12 3L16 7L14 9L12 7L10 9L8 7L12 3ZM12 21L8 17L10 15L12 17L14 15L16 17L12 21ZM3 12L7 8L9 10L7 12L9 14L7 16L3 12ZM21 12L17 16L15 14L17 12L15 10L17 8L21 12ZM12 9.5L14.5 12L12 14.5L9.5 12L12 9.5Z" />
        </svg>
      ),
    };
  }
  if (n.includes('kraken')) {
    return {
      bg: '#5741D9',
      fg: '#FFFFFF',
      render: (s) => <span style={{ fontWeight: 800, fontSize: s * 0.48 }}>K</span>,
    };
  }
  if (n.includes('ledger') || n.includes('wallet') || n.includes('metamask')) {
    return {
      bg: '#18181B',
      fg: '#E6C27A',
      render: (s) => (
        <svg width={s * 0.56} height={s * 0.56} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4">
          <path d="M4 9V4H9M15 4H20V9M20 15V20H15M9 20H4V15" />
        </svg>
      ),
    };
  }
  if (n.includes('wise')) {
    return {
      bg: '#9FE870',
      fg: '#163300',
      render: (s) => <span style={{ fontWeight: 800, fontSize: s * 0.48 }}>W</span>,
    };
  }
  if (n.includes('n26')) {
    return {
      bg: '#36A18B',
      fg: '#FFFFFF',
      render: (s) => <span style={{ fontWeight: 800, fontSize: s * 0.36 }}>N26</span>,
    };
  }
  if (n.includes('linxea')) {
    return {
      bg: '#E11D48',
      fg: '#FFFFFF',
      render: (s) => <span style={{ fontWeight: 800, fontSize: s * 0.46 }}>L</span>,
    };
  }
  if (n.includes('hsbc') || n.includes('hiws')) {
    return {
      bg: '#DB0011',
      fg: '#FFFFFF',
      render: (s) => (
        <svg width={s * 0.62} height={s * 0.62} viewBox="0 0 24 24" fill="currentColor">
          <path d="M2 12L7 7V17L2 12ZM22 12L17 7V17L22 12ZM12 7L7 12H17L12 7ZM12 17L7 12H17L12 17Z" />
        </svg>
      ),
    };
  }
  if (n.includes('ishares') || n.includes('iswd') || n.includes('isus') || n.includes('isde')) {
    return {
      bg: '#111315',
      fg: '#34D399',
      render: (s) => <span style={{ fontWeight: 800, fontSize: s * 0.44 }}>iS</span>,
    };
  }
  if (n.includes('amundi') || n.includes('cw8') || n.includes('gold')) {
    return {
      bg: '#00205B',
      fg: '#E6C27A',
      render: (s) => <span style={{ fontWeight: 800, fontSize: s * 0.46 }}>A</span>,
    };
  }
  if (n.includes('bitcoin') || n === 'btc') {
    return {
      bg: '#F7931A',
      fg: '#FFFFFF',
      render: (s) => <span style={{ fontWeight: 800, fontSize: s * 0.54 }}>₿</span>,
    };
  }
  if (n.includes('ethereum') || n === 'eth') {
    return {
      bg: '#627EEA',
      fg: '#FFFFFF',
      render: (s) => <span style={{ fontWeight: 800, fontSize: s * 0.52 }}>Ξ</span>,
    };
  }
  if (n.includes('solana') || n === 'sol') {
    return {
      bg: 'linear-gradient(135deg, #9945FF, #14F195)',
      fg: '#FFFFFF',
      render: (s) => <span style={{ fontWeight: 800, fontSize: s * 0.42 }}>SOL</span>,
    };
  }
  if (n.includes('invesco') || n.includes('igda')) {
    return {
      bg: '#0038A8',
      fg: '#FFFFFF',
      render: (s) => <span style={{ fontWeight: 800, fontSize: s * 0.42 }}>IN</span>,
    };
  }
  if (n.includes('wahed') || n.includes('hlal') || n.includes('umma') || n.includes('spus') || n.includes('spsk')) {
    return {
      bg: '#16794B',
      fg: '#FFFFFF',
      render: (s) => <span style={{ fontWeight: 800, fontSize: s * 0.42 }}>{rawName.slice(0, 2).toUpperCase()}</span>,
    };
  }

  return null;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({ name, size = 28 }) => {
  const brand = resolveBrand(name);
  const initials = name
    .split(/\s+/)
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <span
      aria-hidden="true"
      style={{
        width: size,
        height: size,
        borderRadius: Math.round(size * 0.3),
        background: brand ? brand.bg : 'var(--emerald-muted)',
        color: brand ? brand.fg : 'var(--emerald)',
        display: 'inline-grid',
        placeItems: 'center',
        flexShrink: 0,
        boxShadow: 'inset 0 0 0 1px rgba(255,255,255,0.12)',
      }}
    >
      {brand ? brand.render(size) : <span style={{ fontWeight: 700, fontSize: size * 0.38 }}>{initials || 'AU'}</span>}
    </span>
  );
};
