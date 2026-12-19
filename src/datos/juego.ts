// Acciones del juego que cambian a la jugadora: comprar, equipar, cuidar la mascota,
// terminar un grado y repartir premios. Los errores nunca restan monedas ni estrellas.
import { config, nivelPorId } from '../content';
import { AVATAR_INICIAL, ITEM, MASCOTAS, mascotaPorId, PREMIOS, precioDe } from '../content/catalogo';
import * as M from '../engine/mascota';
import { clave, completado, mundoDesbloqueado } from '../engine/progreso';
import { diaArgentina, lunesDeLaSemana, numeroDeSemana } from '../engine/semana';
import { actualizar, jugadoraActual } from './estado';
import { guardarIntento } from './db';
import type { Avatar, CapaAvatar, Intento, Jugadora } from './tipos';
import { crearAzar } from '../engine/azar';
import { ITEMS } from '../content/catalogo';

// ---------- Tienda ----------
export function ofertasDeLaSemana(fecha = new Date()): string[] {
  const az = crearAzar(numeroDeSemana(fecha) * 7919);
  const comprables = ITEMS.filter((i) => i.desbloqueo === 'tienda');
  return az.mezclar(comprables).slice(0, config.economia.tienda.ofertasPorSemana).map((i) => i.id);
}

export function precioFinal(itemId: string, fecha = new Date()): number {
  const base = precioDe(ITEM[itemId]);
  if (!ofertasDeLaSemana(fecha).includes(itemId)) return base;
  return Math.round(base * (1 - config.economia.tienda.descuentoOferta));
}

export type ResultadoCompra = 'ok' | 'sin-monedas' | 'ya-lo-tenes' | 'no-se-vende';

/** Monedas que hacen falta para comprar un ítem: si es la meta de la alcancía, lo guardado cuenta. */
export function faltaParaComprar(j: Jugadora, itemId: string): number {
  const ahorrado = j.alcancia?.itemId === itemId ? j.alcancia.guardado : 0;
  return Math.max(0, precioFinal(itemId) - ahorrado);
}

export async function comprarItem(itemId: string): Promise<ResultadoCompra> {
  const j = jugadoraActual();
  const it = ITEM[itemId];
  if (!j || !it) return 'no-se-vende';
  if (j.items.includes(itemId)) return 'ya-lo-tenes';
  if (it.desbloqueo !== 'tienda') return 'no-se-vende';
  const paga = faltaParaComprar(j, itemId);
  if (j.monedas < paga) return 'sin-monedas';
  // Si era la meta de la alcancía, lo ahorrado se usa para pagar (nunca se pierde).
  await actualizar((x) => {
    if (x.items.includes(itemId) || x.monedas < paga) return x;
    return { ...liquidarAlcancia({ ...x, monedas: x.monedas - paga, items: [...x.items, itemId] }), alcancia: x.alcancia?.itemId === itemId ? undefined : x.alcancia };
  });
  return 'ok';
}

export async function comprarMascota(id: string): Promise<ResultadoCompra> {
  const j = jugadoraActual();
  const m = MASCOTAS.find((x) => x.id === id);
  if (!j || !m) return 'no-se-vende';
  if (m.precio === 0 || j.mascotasCompradas.includes(id)) return 'ya-lo-tenes';
  if (j.monedas < m.precio) return 'sin-monedas';
  await actualizar((x) => ({ ...x, monedas: x.monedas - m.precio, mascotasCompradas: [...x.mascotasCompradas, id] }));
  return 'ok';
}

export function tieneMascota(j: Jugadora, id: string): boolean {
  const m = MASCOTAS.find((x) => x.id === id);
  return Boolean(m && (m.precio === 0 || j.mascotasCompradas.includes(id) || j.mascota?.especie === id));
}

// ---------- Avatar ----------
export const CAPAS_OPCIONALES: CapaAvatar[] = ['cabeza', 'cara', 'cuello', 'mano', 'espalda', 'detalle', 'marco', 'vestido'];

export function equipar(a: Avatar, itemId: string | undefined, capa: string): Avatar {
  const n: Avatar = { ...a };
  if (capa === 'colorPelo') return itemId ? { ...n, colorPelo: itemId } : n;
  if (capa === 'vestido') {
    n.vestido = itemId;
    return n;
  }
  if (capa === 'arriba' || capa === 'abajo') {
    n.vestido = undefined;
    n[capa] = itemId ?? n[capa];
    return n;
  }
  (n as unknown as Record<string, string | undefined>)[capa] = itemId;
  return n;
}

/**
 * En el probador se puede poner cualquier cosa de la tienda para ver cómo queda; al guardar,
 * lo que no se compró vuelve a lo que tenía antes (o se saca).
 */
export function sinLoNoComprado(a: Avatar, items: string[], antes?: Avatar | null): Avatar {
  const n = { ...a } as unknown as Record<string, string | undefined>;
  const previo = (antes ?? {}) as unknown as Record<string, string | undefined>;
  for (const [k, v] of Object.entries(n)) {
    if (!v || !ITEM[v] || items.includes(v) || ITEM[v].desbloqueo === 'gratis') continue;
    const p = previo[k];
    n[k] = p && (!ITEM[p] || items.includes(p)) ? p : k === 'pelo' || k === 'colorPelo' ? (AVATAR_INICIAL as unknown as Record<string, string>)[k] : undefined;
  }
  return n as unknown as Avatar;
}

export async function guardarAvatar(a: Avatar) {
  await actualizar((x) => ({ ...x, avatar: sinLoNoComprado(a, x.items, x.avatar) }));
}

export async function guardarEnRopero(i: number, a: Avatar) {
  await actualizar((x) => ({ ...x, ropero: x.ropero.map((r, k) => (k === i ? sinLoNoComprado(a, x.items, x.avatar) : r)) }));
}

// ---------- Mascota ----------
export async function elegirMascota(especie: string, nombre: string) {
  // Cambiar de mascota o de nombre no le quita lo que creció: solo cambia la especie y el nombre.
  await actualizar((x) => ({ ...x, mascota: x.mascota ? { ...x.mascota, especie, nombre } : M.nuevaMascota(especie, nombre, diaArgentina()) }));
}

export type ResultadoComida = ResultadoCompra | 'llena';

export async function alimentarMascota(comidaId = 'manzana'): Promise<ResultadoComida> {
  const j = jugadoraActual();
  if (!j?.mascota) return 'no-se-vende';
  if (M.panzaLlena(j.mascota)) return 'llena';
  const precio = M.comidaPorId(comidaId).precio;
  if (j.monedas < precio) return 'sin-monedas';
  const favorita = mascotaPorId(j.mascota.especie).favorita;
  await actualizar((x) => ({ ...x, monedas: x.monedas - precio, mascota: M.alimentar(x.mascota!, diaArgentina(), comidaId, favorita) }));
  return 'ok';
}

/** Bañar es gratis; devuelve si sumó puntos de crecimiento (una vez por día). */
export async function banarMascota(): Promise<boolean> {
  const j = jugadoraActual();
  if (!j?.mascota) return false;
  const sumo = j.mascota.ultimoBano !== diaArgentina();
  await actualizar((x) => ({ ...x, mascota: M.banar(x.mascota!, diaArgentina()) }));
  return sumo;
}

export async function limpiarCacaMascota() {
  await actualizar((x) => (x.mascota ? { ...x, mascota: M.limpiarCaca(x.mascota) } : x));
}

/** El remedio cuesta unas monedas y la cura enseguida. */
export async function darRemedio(): Promise<ResultadoCompra> {
  const j = jugadoraActual();
  if (!j?.mascota) return 'no-se-vende';
  const precio = config.mascota.enfermedad.precioRemedio;
  if (j.monedas < precio) return 'sin-monedas';
  await actualizar((x) => ({ ...x, monedas: x.monedas - precio, mascota: M.curar(x.mascota!) }));
  return 'ok';
}

/** Se fija si se enfermó (mucha caca, sucia o con hambre) y lo guarda. */
export async function revisarSalud() {
  const j = jugadoraActual();
  if (j?.mascota && M.debeEnfermarse(j.mascota)) await actualizar((x) => (x.mascota ? { ...x, mascota: { ...x.mascota, enferma: true } } : x));
}

export async function mimarMascota() {
  await actualizar((x) => (x.mascota ? { ...x, mascota: M.mimar(x.mascota) } : x));
}

export async function jugarConMascota(): Promise<boolean> {
  const j = jugadoraActual();
  if (!j?.mascota) return false;
  const sumo = M.puedeJugar(j.mascota, diaArgentina());
  await actualizar((x) => ({ ...x, mascota: M.jugar(x.mascota!, diaArgentina()) }));
  return sumo;
}

export async function vestirMascota(accesorio: string) {
  await actualizar((x) => {
    if (!x.mascota) return x;
    const tiene = x.mascota.accesorios.includes(accesorio);
    return { ...x, mascota: { ...x.mascota, accesorios: tiene ? x.mascota.accesorios.filter((a) => a !== accesorio) : [...x.mascota.accesorios, accesorio] } };
  });
}

// ---------- Jugar ----------
export async function registrarIntento(i: Omit<Intento, 'jugadoraId' | 'creadoEn'>) {
  const j = jugadoraActual();
  if (!j) return;
  await guardarIntento({ ...i, jugadoraId: j.id, creadoEn: Date.now() });
}

/** Suma monedas por aciertos (y estrellas, que hacen crecer a la mascota y suman en la tabla). */
export async function ganar(monedas: number, estrellas = 0) {
  const hoy = diaArgentina();
  const semana = lunesDeLaSemana();
  await actualizar((x) => ({
    ...x,
    monedas: x.monedas + monedas,
    estrellas: x.estrellas + estrellas,
    estrellasPorSemana: estrellas ? { ...x.estrellasPorSemana, [semana]: (x.estrellasPorSemana[semana] ?? 0) + estrellas } : x.estrellasPorSemana,
    mascota: estrellas && x.mascota ? M.porEstrellas(x.mascota, estrellas, hoy) : x.mascota,
  }));
}

/**
 * Decisión de Ga: equivocarse resta monedas (config.economia.errores). Nunca baja de 0
 * y nunca toca las estrellas. Devuelve cuántas monedas restó de verdad.
 */
export async function perderMonedas(n: number): Promise<number> {
  const j = jugadoraActual();
  if (!j || n <= 0) return 0;
  const resta = Math.min(n, j.monedas);
  if (resta > 0) await actualizar((x) => ({ ...x, monedas: Math.max(0, x.monedas - resta) }));
  return resta;
}

export async function anotarError(tag: string, nivelId?: string) {
  const hoy = diaArgentina();
  await actualizar((x) => ({ ...x, errores: [...x.errores, { tag, dia: hoy, nivelId }].slice(-400) }));
}

export async function sumarTiempoDeJuego(segundos: number) {
  if (segundos <= 0) return;
  const hoy = diaArgentina();
  await actualizar((x) => ({ ...x, tiempoPorDia: { ...x.tiempoPorDia, [hoy]: (x.tiempoPorDia[hoy] ?? 0) + segundos } }));
}

export interface Premios {
  monedas: number;
  estrellas: number;
  estrellasNuevas: number;
  items: string[];
  estampita?: string;
  esJefe: boolean;
  primeraVez: boolean;
  mundoNuevo?: string;
  /** Todos los mundos que se abrieron (vencer a una jefa puede abrir más de uno). */
  mundosNuevos?: string[];
  racha: boolean;
}

/** Al completar un grado: guarda el progreso y entrega monedas, estrellas y premios únicos. */
export async function completarGrado(nivelId: string, grado: number, estrellas: number, mejorRango: number, segundos: number): Promise<Premios> {
  const j = jugadoraActual()!;
  const info = nivelPorId(nivelId)!;
  const k = clave(nivelId, grado);
  const previo = j.progreso[k];
  const primeraVez = !previo?.completadoEn;
  const eco = config.economia;
  const estrellasNuevas = Math.max(0, estrellas - (previo?.estrellas ?? 0));
  let monedas = primeraVez ? eco.monedas.completarGrado : eco.monedas.repetirGrado;
  let estrellasJefe = 0;
  const items: string[] = [];
  let estampita: string | undefined;
  const progreso = {
    ...j.progreso,
    [k]: {
      estrellas: Math.max(estrellas, previo?.estrellas ?? 0),
      completadoEn: previo?.completadoEn ?? Date.now(),
      veces: (previo?.veces ?? 0) + 1,
      mejorRango: Math.max(mejorRango, previo?.mejorRango ?? 0),
      tiempoActivoS: (previo?.tiempoActivoS ?? 0) + segundos,
    },
  };
  const todosLos5 = (p: typeof progreso) => [1, 2, 3, 4, 5].every((g) => completado(p, nivelId, g));
  if (primeraVez) {
    if (info.esJefe) {
      monedas += eco.monedas.vencerJefe;
      estrellasJefe = grado === 1 ? eco.estrellas.vencerJefe : 0;
      const pj = PREMIOS.jefes[info.mundo.id];
      items.push(...(pj?.grados[String(grado)] ?? []));
      if (todosLos5(progreso)) items.push(...(pj?.todos ?? []));
    } else {
      const pn = PREMIOS.niveles[nivelId];
      if (pn && grado === 1) items.push(pn.grado1);
      if (pn && todosLos5(progreso)) {
        items.push(pn.todos);
        estampita = pn.estampita;
      }
    }
  }
  // Racha: 3 días seguidos jugando (se cobra una vez cada 3 días).
  const hoy = diaArgentina();
  const dias = new Set(j.diasJugados);
  const racha =
    [0, 1, 2].every((d) => dias.has(M.sumarDias(hoy, -d))) &&
    (!j.ultimaRachaPremiada || M.diasEntre(j.ultimaRachaPremiada, hoy) >= 3);
  if (racha) monedas += eco.monedas.racha3Dias;
  const nuevosItems = items.filter((i) => !j.items.includes(i));
  const totalEstrellas = estrellasNuevas + estrellasJefe;
  const semana = lunesDeLaSemana();
  let mundoNuevo: string | undefined;
  let mundosNuevos: string[] = [];
  await actualizar((x) => ({
    ...x,
    progreso,
    monedas: x.monedas + monedas,
    estrellas: x.estrellas + totalEstrellas,
    estrellasPorSemana: totalEstrellas ? { ...x.estrellasPorSemana, [semana]: (x.estrellasPorSemana[semana] ?? 0) + totalEstrellas } : x.estrellasPorSemana,
    items: [...x.items, ...nuevosItems],
    estampitas: estampita && !x.estampitas.includes(estampita) ? [...x.estampitas, estampita] : x.estampitas,
    mascota: totalEstrellas && x.mascota ? M.porEstrellas(x.mascota, totalEstrellas, hoy) : x.mascota,
    ultimaRachaPremiada: racha ? hoy : x.ultimaRachaPremiada,
  }));
  // El nivel 4 de un mundo abre los mundos que siguen.
  if (!info.esJefe && grado === 1 && primeraVez && info.indice === config.progreso.nivelQueAbreSiguiente - 1) {
    const desbloqueados = Object.entries(config.progreso.desbloqueoMundos)
      .filter(([m, req]) => req === info.mundo.id && !mundoDesbloqueado(j.progreso, m))
      .map(([m]) => m);
    mundoNuevo = desbloqueados[0];
    mundosNuevos = desbloqueados;
  }
  return { monedas, estrellas: totalEstrellas, estrellasNuevas, items: nuevosItems, estampita, esJefe: info.esJefe, primeraVez, mundoNuevo, mundosNuevos, racha };
}

// ---------- Alcancía ----------
/**
 * Si la meta ya está cumplida (se guardó todo lo que cuesta, bajó de precio con una oferta) o la nena
 * ya tiene el ítem (lo ganó de premio), la cierra: entrega el ítem y devuelve lo que sobre.
 */
export function liquidarAlcancia(x: Jugadora): Jugadora {
  const a = x.alcancia;
  if (!a) return x;
  if (!ITEM[a.itemId] || x.items.includes(a.itemId)) return { ...x, alcancia: undefined, monedas: x.monedas + a.guardado };
  const precio = precioFinal(a.itemId);
  if (a.guardado < precio) return x;
  const bono = Math.round(precio * config.economia.alcancia.bonoAlLlegar);
  return { ...x, alcancia: undefined, items: [...x.items, a.itemId], monedas: x.monedas + (a.guardado - precio) + bono };
}

export async function elegirMeta(itemId: string | undefined) {
  // Lo ya guardado nunca se pierde: pasa a la nueva meta o vuelve a la billetera.
  await actualizar((x) => {
    const guardado = x.alcancia?.guardado ?? 0;
    if (!itemId) return { ...x, alcancia: undefined, monedas: x.monedas + guardado };
    return liquidarAlcancia({ ...x, alcancia: { itemId, guardado } });
  });
}

/** Pasa monedas a la alcancía. Al llegar a la meta suma un bono y compra el ítem. */
export async function guardarEnAlcancia(cuanto: number): Promise<'ok' | 'meta' | 'nada'> {
  const j = jugadoraActual();
  if (!j?.alcancia) return 'nada';
  let resultado: 'ok' | 'meta' | 'nada' = 'nada';
  await actualizar((x) => {
    if (!x.alcancia) return x;
    const falta = Math.max(0, precioFinal(x.alcancia.itemId) - x.alcancia.guardado);
    const pone = Math.min(cuanto, x.monedas, falta);
    const nueva = liquidarAlcancia({ ...x, monedas: x.monedas - pone, alcancia: { ...x.alcancia, guardado: x.alcancia.guardado + pone } });
    resultado = !nueva.alcancia ? 'meta' : pone > 0 ? 'ok' : 'nada';
    return nueva;
  });
  return resultado;
}

/** Errores repetidos en la semana que conviene repasar (3 o más del mismo tipo). */
export function erroresParaRepasar(j: Jugadora, hoy = diaArgentina()): { tag: string; veces: number }[] {
  const { erroresParaSugerir, dias } = config.progreso.repaso;
  const cuenta: Record<string, number> = {};
  for (const e of j.errores) if (M.diasEntre(e.dia, hoy) < dias) cuenta[e.tag] = (cuenta[e.tag] ?? 0) + 1;
  return Object.entries(cuenta)
    .filter(([, v]) => v >= erroresParaSugerir)
    .sort((a, b) => b[1] - a[1])
    .map(([tag, veces]) => ({ tag, veces }));
}

// ---------- Misiones del día y cofre sorpresa ----------
type Mision = (typeof config.misiones.lista)[number];
export type TipoMision = Mision['tipo'];

/** Elige las misiones del día: siempre las mismas para ese día y ese perfil. */
export function elegirMisiones(jugadoraId: string, dia: string): string[] {
  const az = crearAzar(Array.from(jugadoraId + dia).reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7));
  const elegidas: string[] = [];
  for (const [grupo, n] of Object.entries(config.misiones.porDia)) {
    const tipos = new Set<string>();
    for (const m of az.mezclar(config.misiones.lista.filter((x) => x.grupo === grupo))) {
      if (tipos.size >= n || tipos.has(m.tipo)) continue;
      tipos.add(m.tipo);
      elegidas.push(m.id);
    }
  }
  return elegidas;
}

export function misionesDeHoy(j: Jugadora, hoy = diaArgentina()) {
  const m = j.misiones?.dia === hoy ? j.misiones : { dia: hoy, elegidas: elegirMisiones(j.id, hoy), progreso: {}, cobradas: [], cofre: false };
  const lista = m.elegidas.map((id) => {
    const def = config.misiones.lista.find((x) => x.id === id)!;
    const hecho = Math.min(def.meta, m.progreso[id] ?? 0);
    return { ...def, texto: def.texto.replace('{n}', String(def.meta)), hecho, lista: hecho >= def.meta, cobrada: m.cobradas.includes(id) };
  });
  return { estado: m, lista, cofreListo: lista.every((x) => x.cobrada) && !m.cofre, cofreAbierto: m.cofre };
}

/** Suma avance a las misiones de ese tipo (el combo guarda el mejor del día). */
export async function avanzarMision(tipo: TipoMision, valor = 1) {
  const hoy = diaArgentina();
  await actualizar((x) => {
    const { estado } = misionesDeHoy(x, hoy);
    const progreso = { ...estado.progreso };
    for (const id of estado.elegidas) {
      const def = config.misiones.lista.find((d) => d.id === id)!;
      if (def.tipo !== tipo) continue;
      progreso[id] = tipo === 'combo' ? Math.max(progreso[id] ?? 0, valor) : (progreso[id] ?? 0) + valor;
    }
    return { ...x, misiones: { ...estado, progreso } };
  });
}

export async function cobrarMision(id: string): Promise<number> {
  const j = jugadoraActual();
  if (!j) return 0;
  const m = misionesDeHoy(j);
  const it = m.lista.find((x) => x.id === id);
  if (!it || !it.lista || it.cobrada) return 0;
  const premio = config.misiones.premioMision;
  await actualizar((x) => ({ ...x, monedas: x.monedas + premio, misiones: { ...m.estado, cobradas: [...m.estado.cobradas, id] } }));
  return premio;
}

/** Abre el cofre (con las 3 misiones cobradas): monedas sorpresa. */
export async function abrirCofre(): Promise<number> {
  const j = jugadoraActual();
  if (!j) return 0;
  const m = misionesDeHoy(j);
  if (!m.cofreListo) return 0;
  const { minimo, maximo } = config.misiones.premioCofre;
  const premio = minimo + Math.floor(Math.random() * (maximo - minimo + 1));
  await actualizar((x) => ({ ...x, monedas: x.monedas + premio, misiones: { ...m.estado, cofre: true } }));
  return premio;
}
