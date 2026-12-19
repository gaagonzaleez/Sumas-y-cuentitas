// Escenarios en miniatura de los 7 mundos (arte original).
import type { ReactNode } from 'react';

const T = '#2B2350';
const s = { stroke: T, strokeWidth: 3, strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const };

const E: Record<string, ReactNode> = {
  isla: <><ellipse cx="40" cy="62" rx="34" ry="10" fill="#FFE6A8" {...s} /><path d="M42 60c2-14 0-26-4-34" fill="none" stroke="#8A5A3B" strokeWidth="6" strokeLinecap="round" /><path d="M38 26c-10-8-22-4-26 2 10-2 18 0 26-2zM38 26c4-12 18-14 24-10-10 2-16 6-24 10zM38 26c12-4 24 2 26 10-8-6-18-6-26-10z" fill="#3DBE7A" {...s} /><circle cx="36" cy="30" r="4" fill="#8A5A3B" {...s} strokeWidth={2} /><circle cx="44" cy="30" r="4" fill="#8A5A3B" {...s} strokeWidth={2} /></>,
  valle: <><path d="M4 66c10-20 30-24 36-16 8-12 26-10 36 16z" fill="#B7E8A0" {...s} /><g>{[[22, 44, '#F28FB8'], [40, 36, '#FFC93C'], [58, 46, '#9A7BF0']].map(([x, y, c]) => <g key={String(x)}><path d={`M${x} ${Number(y) + 6}v14`} {...s} /><circle cx={Number(x)} cy={Number(y)} r="7" fill={String(c)} {...s} /><circle cx={Number(x)} cy={Number(y)} r="2.5" fill="#FFF4D1" /></g>)}</g></>,
  montana: <><path d="M4 66L28 22l14 22 10-14 24 36z" fill="#C9C3E6" {...s} /><path d="M22 33l6-11 6 10-6 4zM48 34l4-4 6 8-5 2z" fill="#fff" {...s} strokeWidth={2} /><path d="M28 22V8l12 5-12 4" fill="#E8505B" {...s} strokeWidth={2} /></>,
  bosque: <>{[16, 40, 64].map((x) => <g key={x}><path d={`M${x} 50v14`} stroke="#8A5A3B" strokeWidth="5" strokeLinecap="round" /><circle cx={x} cy="40" r="13" fill="#3DBE7A" {...s} /></g>)}<circle cx="40" cy="24" r="4" fill="#E8505B" {...s} strokeWidth={2} /></>,
  mercado: <><rect x="12" y="34" width="56" height="30" rx="3" fill="#FFF4D1" {...s} /><path d="M8 34l6-16h52l6 16z" fill="#E8505B" {...s} /><path d="M22 18l-4 16M34 18l-2 16M46 18l2 16M58 18l4 16" stroke="#fff" strokeWidth="4" /><circle cx="28" cy="48" r="5" fill="#FFC93C" {...s} strokeWidth={2} /><circle cx="44" cy="50" r="5" fill="#3DBE7A" {...s} strokeWidth={2} /></>,
  pueblo: <><path d="M8 64V38l14-12 14 12v26z" fill="#CDE9FF" {...s} /><path d="M40 64V30l16-14 16 14v34z" fill="#FFE3E6" {...s} /><rect x="17" y="48" width="9" height="16" fill="#5B3FE0" {...s} strokeWidth={2} /><rect x="51" y="44" width="10" height="20" fill="#0FA88F" {...s} strokeWidth={2} /><circle cx="64" cy="20" r="0" /></>,
  tesoro: <><ellipse cx="40" cy="64" rx="34" ry="8" fill="#FFE6A8" {...s} /><rect x="18" y="36" width="44" height="24" rx="3" fill="#C98A5C" {...s} /><path d="M18 36c0-14 44-14 44 0z" fill="#E7B36A" {...s} /><rect x="35" y="38" width="10" height="10" rx="2" fill="#FFC93C" {...s} strokeWidth={2} /><path d="M58 18l2 5 5 1-4 3 1 5-4-3-4 3 1-5-4-3 5-1z" fill="#FFC93C" {...s} strokeWidth={1.5} /></>,
};

export function EscenaMundo({ id, size = 64 }: { id: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 80 72" aria-hidden="true">
      {E[id]}
    </svg>
  );
}

/** Camino de puntitos que une los nodos (coordenadas en % del contenedor). */
export function Camino({ puntos, alto }: { puntos: { x: number; y: number }[]; alto: number }) {
  if (puntos.length < 2) return null;
  let d = `M${puntos[0].x} ${puntos[0].y}`;
  for (let i = 1; i < puntos.length; i++) {
    const a = puntos[i - 1];
    const b = puntos[i];
    const my = (a.y + b.y) / 2;
    d += ` C${a.x} ${my} ${b.x} ${my} ${b.x} ${b.y}`;
  }
  return (
    <svg viewBox={`0 0 100 ${alto}`} preserveAspectRatio="none" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }} aria-hidden="true">
      <path d={d} fill="none" stroke="rgba(255,214,120,0.18)" strokeWidth="18" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      <path d={d} fill="none" stroke="#3a1a12" strokeWidth="11" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      <path className="camino-anda" d={d} fill="none" stroke="#FFC93C" strokeWidth="4" strokeDasharray="2 14" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

/**
 * Islita flotante con volumen: la escena del mundo arriba de un pedazo de tierra con pasto,
 * luz de arriba, costado más oscuro y sombra en el piso. Bloqueada, se ve apagada.
 */
export function IslaMundo({ id, suelo, acento, size = 96, abierta = true }: { id: string; suelo: string; acento: string; size?: number; abierta?: boolean }) {
  const g = `isla-${id}`;
  return (
    <svg width={size} height={size} viewBox="0 0 120 120" aria-hidden="true" style={{ overflow: 'visible', filter: abierta ? undefined : 'grayscale(0.85) opacity(0.75)' }}>
      <defs>
        <linearGradient id={`${g}-tierra`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#C98A5C" />
          <stop offset="1" stopColor="#7E4F31" />
        </linearGradient>
        <radialGradient id={`${g}-pasto`} cx="0.35" cy="0.3" r="0.9">
          <stop offset="0" stopColor="#fff" stopOpacity="0.55" />
          <stop offset="0.35" stopColor={suelo} />
          <stop offset="1" stopColor={acento} />
        </radialGradient>
      </defs>
      <ellipse cx="60" cy="116" rx="34" ry="5" fill="#2B2350" opacity="0.14" />
      <path d="M14 72 Q60 62 106 72 L94 90 Q80 104 60 108 Q40 104 26 90 Z" fill={`url(#${g}-tierra)`} />
      <path d="M40 98 Q46 103 52 100 M70 101 Q76 98 80 92" stroke="#5A3825" strokeWidth="3" fill="none" strokeLinecap="round" opacity="0.6" />
      <ellipse cx="60" cy="72" rx="47" ry="14" fill={`url(#${g}-pasto)`} />
      <ellipse cx="46" cy="68" rx="18" ry="4" fill="#fff" opacity="0.35" />
      <g transform="translate(20 6)">
        <svg width="80" height="72" viewBox="0 0 80 72">{E[id]}</svg>
      </g>
    </svg>
  );
}

/** Fondo del mapa: noche de circo bajo la carpa, con estrellas, reflectores, guirnaldas y aserrín. */
export function CieloMapa({ alto }: { alto: number }) {
  const estrellas = Array.from({ length: 40 }, (_, i) => ({ x: (i * 37) % 100, y: ((i * 53) % 100) * 0.8, r: i % 3 ? 1 : 1.8 }));
  return (
    <div aria-hidden="true" style={{ position: 'absolute', inset: 0, overflow: 'hidden', borderRadius: 24 }}>
      <div style={{ position: 'absolute', inset: 0, background: 'radial-gradient(120% 60% at 50% 0%, #3a1030 0%, #1c0a1c 45%, #14070a 100%)' }} />
      <div style={{ position: 'absolute', inset: 0, opacity: 0.35, background: 'repeating-conic-gradient(from 0deg at 50% -6%, #8e1823 0deg 6deg, #d9c8a2 6deg 12deg)', WebkitMaskImage: 'linear-gradient(180deg, #000 0%, transparent 22%)', maskImage: 'linear-gradient(180deg, #000 0%, transparent 22%)' }} />
      <svg width="100%" height="100%" style={{ position: 'absolute', inset: 0 }}>
        {estrellas.map((e, i) => (
          <circle key={i} className={i % 4 === 0 ? 'titila' : undefined} cx={`${e.x}%`} cy={`${e.y}%`} r={e.r} fill="#fff6dc" opacity={0.55} style={{ animationDelay: `${(i % 7) * 0.6}s` }} />
        ))}
      </svg>
      <div className="reflector" style={{ left: '8%' }} />
      <div className="reflector" style={{ right: '8%', animationDelay: '-3.5s' }} />
      {[0.18, 0.5, 0.82].map((y) => (
        <svg key={y} viewBox="0 0 400 40" preserveAspectRatio="none" style={{ position: 'absolute', left: 0, right: 0, top: y * alto - 20, width: '100%', height: 40, opacity: 0.85 }}>
          <path d="M0 4 Q200 44 400 4" fill="none" stroke="#2a1410" strokeWidth="2" />
          {Array.from({ length: 11 }, (_, i) => {
            const t = i / 10;
            const cx = t * 400;
            const cy = 4 + 4 * 40 * t * (1 - t) * 0.5 + 4;
            return (
              <g key={i}>
                <circle cx={cx} cy={cy} r="9" fill={['#ffd27a', '#ff9d6b', '#fff0b8'][i % 3]} opacity="0.35" />
                <circle cx={cx} cy={cy} r="2.6" fill="#fffbe8" />
              </g>
            );
          })}
        </svg>
      ))}
      <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 120, background: 'linear-gradient(180deg, #cfa970 0%, #80602f 100%)' }}>
        <div style={{ position: 'absolute', left: 0, right: 0, top: -10, height: 12, background: 'repeating-linear-gradient(90deg, #b3202a 0 30px, #f1e6cc 30px 60px)', boxShadow: '0 -3px 0 #e8c46a, 0 6px 10px rgba(0,0,0,.45)' }} />
      </div>
    </div>
  );
}
