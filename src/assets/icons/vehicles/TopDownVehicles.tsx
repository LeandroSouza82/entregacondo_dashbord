import React from 'react';

/**
 * Veículos vistos de cima (estilo Uber/99/iFood): sem selo, sem moldura.
 * Desenhados apontando para o norte; o componente gira conforme o rumo.
 */
type Tipo = 'moto' | 'carro' | 'caminhao';

export function normalizarTipoVeiculo(tipo?: string | null): Tipo {
  const t = String(tipo || '').toLowerCase();
  if (/(caminh|vuc|truck|pesado)/.test(t)) return 'caminhao';
  if (/(carro|van|utilit|fiorino|strada|auto)/.test(t)) return 'carro';
  return 'moto';
}

const Sombra = ({ id, cx, cy, rx, ry }: { id: string; cx: number; cy: number; rx: number; ry: number }) => (
  <>
    <filter id={id} x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="2.2" /></filter>
    <ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill="#0F172A" opacity=".32" filter={`url(#${id})`} />
  </>
);

function Carro({ uid }: { uid: string }) {
  return (
    <svg viewBox="0 0 48 90" width="100%" height="100%" aria-hidden>
      <defs>
        <linearGradient id={`${uid}c`} x1="0" x2="1"><stop offset="0" stopColor="#111827" /><stop offset=".5" stopColor="#374151" /><stop offset="1" stopColor="#111827" /></linearGradient>
        <linearGradient id={`${uid}v`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#64748B" /><stop offset="1" stopColor="#0B1220" /></linearGradient>
      </defs>
      <Sombra id={`${uid}s`} cx={24} cy={47} rx={19} ry={40} />
      <g transform="translate(2 3)">
        <ellipse cx="1.6" cy="27" rx="2.4" ry="1.6" fill="#111827" />
        <ellipse cx="42.4" cy="27" rx="2.4" ry="1.6" fill="#111827" />
        <path d="M10 6Q22 0 34 6Q40 9 40 20L40 66Q40 78 32 80L12 80Q4 78 4 66L4 20Q4 9 10 6Z" fill={`url(#${uid}c)`} stroke="#030712" strokeWidth=".8" />
        <path d="M14 8Q22 5 30 8" stroke="#fff" strokeOpacity=".22" strokeWidth="1.2" fill="none" />
        <rect x="8.5" y="6.5" width="6" height="2.6" rx="1.3" fill="#FDE68A" />
        <rect x="29.5" y="6.5" width="6" height="2.6" rx="1.3" fill="#FDE68A" />
        <path d="M9 26Q22 20 35 26L33 37Q22 34 11 37Z" fill={`url(#${uid}v)`} />
        <path d="M12 27Q17 24.5 22 24" stroke="#fff" strokeOpacity=".45" strokeWidth="1.1" fill="none" strokeLinecap="round" />
        <rect x="11" y="37.5" width="22" height="21" rx="4" fill="#4B5563" />
        <rect x="13" y="39.5" width="18" height="2" rx="1" fill="#fff" opacity=".12" />
        <path d="M6.6 38L9.4 38L9.4 58L6.6 57Z" fill={`url(#${uid}v)`} />
        <path d="M37.4 38L34.6 38L34.6 58L37.4 57Z" fill={`url(#${uid}v)`} />
        <path d="M11 60Q22 62 33 60L34 68Q22 71 10 68Z" fill={`url(#${uid}v)`} />
        <rect x="7.5" y="76.6" width="6.5" height="2.4" rx="1.2" fill="#EF4444" />
        <rect x="30" y="76.6" width="6.5" height="2.4" rx="1.2" fill="#EF4444" />
      </g>
    </svg>
  );
}

function Moto({ uid }: { uid: string }) {
  return (
    <svg viewBox="0 0 36 72" width="100%" height="100%" aria-hidden>
      <defs>
        <linearGradient id={`${uid}b`} x1="0" x2="1"><stop offset="0" stopColor="#C2410C" /><stop offset=".5" stopColor="#F97316" /><stop offset="1" stopColor="#C2410C" /></linearGradient>
        <radialGradient id={`${uid}h`} cx=".4" cy=".35" r=".7"><stop offset="0" stopColor="#FFFFFF" /><stop offset="1" stopColor="#CBD5E1" /></radialGradient>
      </defs>
      <Sombra id={`${uid}s`} cx={18} cy={38} rx={11} ry={31} />
      <rect x="15.5" y="2.5" width="5" height="13" rx="2.5" fill="#0B0F19" />
      <rect x="15.5" y="55" width="5" height="14" rx="2.5" fill="#0B0F19" />
      <path d="M12.5 13.5Q18 8.5 23.5 13.5L23 24L13 24Z" fill={`url(#${uid}b)`} />
      <rect x="16.5" y="11" width="3" height="2" rx="1" fill="#FDE68A" />
      <rect x="4.5" y="18" width="27" height="2.8" rx="1.4" fill="#1F2937" />
      <rect x="3.5" y="17.6" width="4" height="3.6" rx="1.6" fill="#0B0F19" />
      <rect x="28.5" y="17.6" width="4" height="3.6" rx="1.6" fill="#0B0F19" />
      <rect x="12.5" y="24" width="11" height="20" rx="4.5" fill={`url(#${uid}b)`} />
      <path d="M10 31L7 20.5M26 31L29 20.5" stroke="#1E293B" strokeWidth="3.6" strokeLinecap="round" />
      <ellipse cx="18" cy="33" rx="10" ry="6.5" fill="#1E293B" />
      <path d="M11 34Q18 37.5 25 34" stroke="#fff" strokeOpacity=".15" strokeWidth="1" fill="none" />
      <rect x="8.5" y="41" width="19" height="16" rx="2.8" fill={`url(#${uid}b)`} stroke="#9A3412" strokeWidth=".8" />
      <rect x="10.5" y="43" width="15" height="12" rx="1.8" fill="none" stroke="#fff" strokeOpacity=".35" strokeWidth=".8" />
      <rect x="12" y="47.3" width="12" height="3.4" rx="1.2" fill="#fff" opacity=".92" />
      <circle cx="18" cy="29.5" r="5.8" fill={`url(#${uid}h)`} stroke="#0F172A" strokeWidth=".9" />
      <path d="M13.6 27.3Q18 23.6 22.4 27.3" stroke="#0F172A" strokeWidth="2.4" fill="none" strokeLinecap="round" />
      <path d="M18 31V35" stroke="#EA580C" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

function Caminhao({ uid }: { uid: string }) {
  return (
    <svg viewBox="0 0 48 100" width="100%" height="100%" aria-hidden>
      <defs>
        <linearGradient id={`${uid}k`} x1="0" x2="1"><stop offset="0" stopColor="#CBD5E1" /><stop offset=".5" stopColor="#F8FAFC" /><stop offset="1" stopColor="#CBD5E1" /></linearGradient>
      </defs>
      <Sombra id={`${uid}s`} cx={24} cy={52} rx={20} ry={45} />
      <ellipse cx="4" cy="16" rx="2.4" ry="1.6" fill="#111827" />
      <ellipse cx="44" cy="16" rx="2.4" ry="1.6" fill="#111827" />
      <path d="M9 7Q24 2 39 7Q42 9 42 14L42 30L6 30L6 14Q6 9 9 7Z" fill="#1F2937" stroke="#030712" strokeWidth=".8" />
      <rect x="9" y="5.5" width="6" height="2.4" rx="1.2" fill="#FDE68A" />
      <rect x="33" y="5.5" width="6" height="2.4" rx="1.2" fill="#FDE68A" />
      <path d="M10 13Q24 9.5 38 13L37 20Q24 18 11 20Z" fill="#475569" />
      <rect x="4" y="31" width="40" height="65" rx="3" fill={`url(#${uid}k)`} stroke="#94A3B8" strokeWidth=".9" />
      <rect x="4" y="58" width="40" height="5" fill="#EA580C" />
      <path d="M8 36H40M8 90H40" stroke="#94A3B8" strokeWidth=".7" />
      <rect x="6" y="93.5" width="6" height="2" rx="1" fill="#EF4444" />
      <rect x="36" y="93.5" width="6" height="2" rx="1" fill="#EF4444" />
    </svg>
  );
}

const PROPORCAO: Record<Tipo, number> = { moto: 36 / 72, carro: 48 / 90, caminhao: 48 / 100 };
const ALTURA: Record<Tipo, number> = { moto: 52, carro: 52, caminhao: 60 };

export function VeiculoVistoDeCima({ tipo, rumo = 0, escala = 1, apagado = false, destaque = false }: {
  tipo?: string | null; rumo?: number; escala?: number; apagado?: boolean; destaque?: boolean;
}) {
  const uid = React.useId().replace(/:/g, '');
  const t = normalizarTipoVeiculo(tipo);
  const h = ALTURA[t] * escala;
  const w = h * PROPORCAO[t];
  const Corpo = t === 'carro' ? Carro : t === 'caminhao' ? Caminhao : Moto;
  return (
    <div style={{ width: h, height: h }} className="flex items-center justify-center">
      <div
        style={{
          width: w, height: h,
          transform: `rotate(${rumo}deg)`,
          transition: 'transform 900ms cubic-bezier(.25,1,.5,1)',
          filter: `${apagado ? 'grayscale(1) opacity(.55)' : ''} ${destaque ? 'drop-shadow(0 0 6px rgba(234,88,12,.85))' : ''}`.trim() || undefined,
        }}
      >
        <Corpo uid={uid} />
      </div>
    </div>
  );
}

/** Rumo em graus (0 = norte) entre dois pontos. */
export function rumoEntre(a: { latitude: number; longitude: number }, b: { latitude: number; longitude: number }) {
  const dy = b.latitude - a.latitude;
  const dx = (b.longitude - a.longitude) * Math.cos((a.latitude * Math.PI) / 180);
  return ((Math.atan2(dx, dy) * 180) / Math.PI + 360) % 360;
}
