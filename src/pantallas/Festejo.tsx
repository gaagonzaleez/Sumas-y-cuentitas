// Pantalla 11: festejo al terminar un grado, pasar de nivel o vencer a una jefa.
import { useEffect, useMemo, useState } from 'react';

/** Cuenta de 0 al número, de a poquito (para las monedas ganadas). */
function useCuenta(hasta: number, ms = 1100) {
  const [n, setN] = useState(0);
  useEffect(() => {
    const t0 = performance.now();
    let raf = 0;
    const paso = (t: number) => {
      const k = Math.min(1, (t - t0) / ms);
      setN(Math.round(hasta * (1 - (1 - k) ** 3)));
      if (k < 1) raf = requestAnimationFrame(paso);
    };
    raf = requestAnimationFrame(paso);
    return () => cancelAnimationFrame(raf);
  }, [hasta, ms]);
  return n;
}
import { AvatarSVG, ItemSVG } from '../art/Avatar';
import { Guia } from '../art/Guias';
import { Estrella, Moneda } from '../art/Iconos';
import { mundoPorId, nivelPorId } from '../content';
import { frase, ITEM } from '../content/catalogo';
import { useJugadora } from '../datos/estado';
import { equipar, guardarAvatar } from '../datos/juego';
import { leerFestejo } from '../juego/festejo';
import { decir, sonido } from '../audio/voz';
import { ir } from '../ui/router';
import { Estampita } from '../art/Estampita';

function Confeti() {
  const piezas = useMemo(() => Array.from({ length: 46 }, (_, i) => ({ left: Math.random() * 100, delay: Math.random() * 2.5, dur: 3 + Math.random() * 3, color: ['#FFD54A', '#12B0A8', '#E8505B', '#FFF3CF', '#F29A2E', '#8E4BD8'][i % 6], size: 7 + Math.random() * 9 })), []);
  return (
    <div aria-hidden="true" style={{ position: 'fixed', inset: 0, pointerEvents: 'none', overflow: 'hidden', zIndex: 0 }}>
      {piezas.map((p, i) => (
        <span key={i} style={{ position: 'absolute', top: -20, left: `${p.left}%`, width: p.size, borderRadius: i % 2 ? '50%' : 3, background: p.color, height: i % 3 === 0 ? p.size * 0.45 : p.size, animation: `caer ${p.dur}s linear ${p.delay}s infinite` }} />
      ))}
    </div>
  );
}

export function Festejo() {
  const j = useJugadora();
  const d = leerFestejo();
  const [puesto, setPuesto] = useState(false);
  const monedasVistas = useCuenta(d?.monedas ?? 0);
  // Las estrellas se encienden de a una, con un sonidito cada una.
  useEffect(() => {
    if (!d || d.repaso) return;
    const ts = Array.from({ length: d.estrellasGrado }, (_, i) => setTimeout(() => sonido('moneda'), 700 + i * 350));
    return () => ts.forEach(clearTimeout);
  }, [d]);
  const guia = j?.guia ?? 'chispa';
  const info = d ? nivelPorId(d.nivelId) : undefined;
  const item = d?.items[0];
  const texto = !d ? '' : d.repaso ? '¡Terminaste el repaso! ¡Qué bien!' : d.esJefe && d.primeraVez ? frase(guia, 'festejoJefe') : item ? frase(guia, 'festejoNivel') : frase(guia, 'festejoGrado');
  useEffect(() => {
    sonido('festejo');
    if (texto) decir(texto);
  }, [texto]);
  if (!j || !d) {
    ir('/mapa', true);
    return null;
  }
  const volver = () => ir(d.repaso ? '/mapa' : `/nivel/${d.nivelId}`, true);
  const conItem = item && j.avatar ? equipar(j.avatar, item, ITEM[item].capa) : j.avatar;
  async function ponerlo() {
    if (!conItem) return;
    await guardarAvatar(conItem);
    setPuesto(true);
    sonido('acierto');
  }
  return (
    <main className="pantalla angosta centro col" style={{ position: 'relative', overflow: 'hidden' }}>
      <div aria-hidden="true" style={{ position: 'fixed', inset: 0, pointerEvents: 'none', background: 'radial-gradient(60% 45% at 50% 38%, rgba(255, 225, 150, 0.35), rgba(255, 225, 150, 0) 70%)' }} />
      <div className="reflector" style={{ left: '4%', position: 'fixed' }} />
      <div className="reflector" style={{ right: '4%', position: 'fixed', animationDelay: '-3.5s' }} />
      <Confeti />
      <div className="col centro" style={{ zIndex: 1, gap: 10, width: '100%' }}>
        {info && !d.repaso && (
          <span className="pildora violeta" style={{ fontSize: 16 }}>
            {d.esJefe ? `Gran desafío superado · ${info.mundo.nombre}` : `Grado ${d.grado} completo · ${info.nivel.nombre}`}
          </span>
        )}
        <h1 className="titulo-funcion" style={{ fontSize: 44 }}>{item ? '¡Premio nuevo!' : d.repaso ? '¡Repaso listo!' : '¡Lo lograste!'}</h1>
        <div className="aparece" style={{ position: 'relative' }}>
          {item && conItem ? <AvatarSVG avatar={conItem} size={190} sinFondo titulo="Tu personaje con el premio" /> : <Guia guia={guia} size={150} expr="feliz" />}
        </div>
        {d.items.map((id) => (
          <div key={id} className="tarjeta fila" style={{ width: '100%', gap: 14 }}>
            <div style={{ background: 'var(--amarillo-claro)', borderRadius: 16, padding: 6 }}><ItemSVG id={id} size={56} /></div>
            <div className="col" style={{ gap: 2, textAlign: 'left' }}>
              <h3>{ITEM[id]?.nombre}</h3>
              <span className="suave chico">Premio exclusivo · no se compra</span>
            </div>
          </div>
        ))}
        {d.estampita && (
          <div className="tarjeta fila" style={{ width: '100%', gap: 14 }}>
            <Estampita id={d.estampita} size={60} />
            <div className="col" style={{ gap: 2, textAlign: 'left' }}>
              <h3>¡Estampita nueva!</h3>
              <span className="suave chico">Completaste los 5 grados del nivel.</span>
            </div>
          </div>
        )}
        {(d.mundosNuevos?.length ?? 0) > 1 ? (
          <p className="aviso-caja verde">¡Se abrieron mundos nuevos: {d.mundosNuevos!.map((m) => mundoPorId(m)?.nombre).join(' y ')}!</p>
        ) : d.mundoNuevo && <p className="aviso-caja verde">¡Se abrió un mundo nuevo: {mundoPorId(d.mundoNuevo)?.nombre}!</p>}
        {d.racha && <p className="aviso-caja amarillo">¡3 días seguidos jugando! Ganaste monedas extra.</p>}
        <div className="fila" style={{ justifyContent: 'center', gap: 10 }}>
          <span className="pildora monedas" style={{ fontSize: 22 }}><Moneda size={26} /> +{monedasVistas}</span>
          {!d.repaso && Array.from({ length: 3 }, (_, i) => (
            <span key={i} className={i < d.estrellasGrado ? 'estrella-enciende' : undefined} style={{ animationDelay: `${0.7 + i * 0.35}s`, display: 'inline-flex' }}>
              <Estrella size={42} llena={i < d.estrellasGrado} />
            </span>
          ))}
        </div>
        {d.estrellasNuevas === 0 && !d.primeraVez && !d.repaso && <p className="suave chico">Ya tenías estas estrellas. ¡Igual ganaste monedas!</p>}
      </div>
      <div className="empuja" />
      <div className="col" style={{ width: '100%', zIndex: 1 }}>
        {item && !puesto && <button className="boton ancho" onClick={ponerlo}>Ponérmelo ahora</button>}
        {puesto && <p className="aviso-caja verde centro">¡Ya lo tenés puesto!</p>}
        <button className={item && !puesto ? 'boton blanco ancho' : 'boton ancho'} onClick={volver}>Seguir</button>
      </div>
    </main>
  );
}
