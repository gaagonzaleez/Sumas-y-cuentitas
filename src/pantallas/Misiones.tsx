// Misiones del día en el mapa: tres desafíos cortos (dos de aprender, uno de la mascota).
// Cada una se cobra tocándola; con las tres cobradas se abre el cofre sorpresa.
import { useState } from 'react';
import { Icono, Moneda } from '../art/Iconos';
import { config } from '../content';
import { useJugadora } from '../datos/estado';
import { abrirCofre, cobrarMision, misionesDeHoy } from '../datos/juego';
import { sonido } from '../audio/voz';
import { Modal } from '../ui/comunes';

function Cofre({ abierto, size = 120 }: { abierto: boolean; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 120 120" aria-hidden="true" style={{ overflow: 'visible' }}>
      {abierto && (
        <g className="rayos-cofre">
          {Array.from({ length: 12 }, (_, i) => (
            <path key={i} d="M60 60 L54 -4 L66 -4 Z" fill="#ffe596" opacity="0.55" transform={`rotate(${i * 30} 60 60)`} />
          ))}
        </g>
      )}
      <ellipse cx="60" cy="108" rx="40" ry="6" fill="#1a0610" opacity="0.3" />
      <rect x="18" y="58" width="84" height="46" rx="6" fill="#8a4f2a" stroke="#2a1410" strokeWidth="3" />
      <rect x="18" y="58" width="84" height="12" fill="#a8683a" />
      <path d="M18 80 H102" stroke="#f2b53a" strokeWidth="6" />
      <path d="M38 58 V104 M82 58 V104" stroke="#f2b53a" strokeWidth="6" />
      {abierto && <ellipse cx="60" cy="60" rx="38" ry="10" fill="#ffd54a" />}
      <g className={abierto ? 'tapa-abre' : 'tapa'} style={{ transformOrigin: '18px 58px' }}>
        <path d="M18 58 Q18 30 60 30 Q102 30 102 58 Z" fill="#a8683a" stroke="#2a1410" strokeWidth="3" />
        <path d="M38 34 V58 M82 34 V58" stroke="#f2b53a" strokeWidth="6" />
        <rect x="52" y="50" width="16" height="16" rx="3" fill="#ffd54a" stroke="#2a1410" strokeWidth="2.5" />
      </g>
    </svg>
  );
}

export function TarjetaMisiones() {
  const j = useJugadora();
  const [cofre, setCofre] = useState<null | 'cerrado' | number>(null);
  if (!j) return null;
  const m = misionesDeHoy(j);
  async function cobrar(id: string) {
    const n = await cobrarMision(id);
    if (n) sonido('moneda');
  }
  async function abrir() {
    setCofre('cerrado');
    sonido('toque');
    setTimeout(async () => {
      const n = await abrirCofre();
      sonido('festejo');
      setCofre(n);
    }, 900);
  }
  return (
    <section className="tarjeta col" style={{ gap: 10 }} aria-label="Misiones de hoy">
      <div className="fila entre">
        <h2 style={{ fontSize: 22 }}>Misiones de hoy</h2>
        <span className="suave chico">{m.lista.filter((x) => x.cobrada).length} de {m.lista.length}</span>
      </div>
      {m.lista.map((x) => (
        <div key={x.id} className="fila" style={{ gap: 10 }}>
          <span style={{ flex: 'none', width: 34, height: 34, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: x.cobrada ? 'var(--turquesa-oscuro)' : 'var(--bordo-medio)', border: '2px solid var(--oro-borde)' }}>
            {x.cobrada ? <Icono nombre="tilde" size={20} grosor={3} /> : <Icono nombre={x.grupo === 'mascota' ? 'corazon' : 'estrella'} size={18} />}
          </span>
          <div className="col" style={{ gap: 4, flex: 1, minWidth: 0 }}>
            <span style={{ fontWeight: 800, fontSize: 16, lineHeight: 1.2 }}>{x.texto}</span>
            <div className="barra" style={{ height: 10 }} role="progressbar" aria-label={x.texto} aria-valuemin={0} aria-valuemax={x.meta} aria-valuenow={x.hecho}>
              <span style={{ width: `${(x.hecho / x.meta) * 100}%`, background: 'var(--oro)' }} />
            </div>
          </div>
          {x.lista && !x.cobrada ? (
            <button className="boton chico late" style={{ flex: 'none', minHeight: 44, padding: '4px 12px', fontSize: 16 }} onClick={() => cobrar(x.id)}>
              <Moneda size={18} /> +{config.misiones.premioMision}
            </button>
          ) : (
            <span className="suave chico" style={{ flex: 'none', minWidth: 44, textAlign: 'right' }}>{x.cobrada ? '¡Listo!' : `${x.hecho}/${x.meta}`}</span>
          )}
        </div>
      ))}
      <div className="fila" style={{ gap: 10, borderTop: '1px solid rgba(201,154,58,.4)', paddingTop: 10 }}>
        <span className={m.cofreListo ? 'late' : undefined} style={{ flex: 'none', filter: m.cofreAbierto || m.cofreListo ? undefined : 'grayscale(.7) opacity(.7)' }}><Cofre abierto={m.cofreAbierto} size={48} /></span>
        <span className="chico" style={{ flex: 1, fontWeight: 800 }}>
          {m.cofreAbierto ? '¡Abriste el cofre de hoy! Mañana hay otro.' : m.cofreListo ? '¡El cofre sorpresa está listo!' : 'Cumplí las 3 misiones para abrir el cofre sorpresa.'}
        </span>
        {m.cofreListo && <button className="boton chico" style={{ flex: 'none', minHeight: 44, fontSize: 16 }} onClick={abrir}>Abrir</button>}
      </div>
      {cofre !== null && (
        <Modal titulo="Cofre sorpresa" alCerrar={() => typeof cofre === 'number' && setCofre(null)}>
          <div className="col centro" style={{ gap: 10, padding: '10px 0' }}>
            <div className={cofre === 'cerrado' ? 'cofre-tiembla' : 'pop'}><Cofre abierto={cofre !== 'cerrado'} size={150} /></div>
            {typeof cofre === 'number' ? (
              <>
                <h1 style={{ fontSize: 40 }}>¡+{cofre} monedas!</h1>
                <p className="suave">¡Volvé mañana para nuevas misiones!</p>
                <button className="boton ancho" onClick={() => setCofre(null)}>¡Genial!</button>
              </>
            ) : (
              <p className="suave">Abriendo…</p>
            )}
          </div>
        </Modal>
      )}
    </section>
  );
}
