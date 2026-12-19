// Volumen para el arte plano: un filtro SVG que agrega luz arriba a la izquierda y sombra suave
// abajo a la derecha, siguiendo la silueta de cada pieza (ropa, pelo, cuerpo, mascota, objetos).
// Así todo el arte gana relieve sin redibujar cada pieza. Estética "Gran Carpa": luz cálida.

export interface OpcionesVolumen {
  /** Desenfoque del borde de luz/sombra, en unidades del viewBox. */
  blur: number;
  /** Cuánto se corre la luz (y la sombra) desde el borde. */
  corrimiento: number;
  luz?: number;
  sombra?: number;
}

/** El filtro como texto (para el avatar, que se arma como texto SVG). */
export function filtroVolumen(id: string, o: OpcionesVolumen): string {
  const { blur, corrimiento: d, luz = 0.3, sombra = 0.32 } = o;
  return (
    `<filter id="${id}" x="-8%" y="-8%" width="116%" height="116%" color-interpolation-filters="sRGB">` +
    `<feGaussianBlur in="SourceAlpha" stdDeviation="${blur}" result="b"/>` +
    `<feOffset in="b" dx="${d}" dy="${d * 1.3}" result="abajo"/>` +
    `<feComposite in="SourceAlpha" in2="abajo" operator="out" result="bordeLuz"/>` +
    `<feFlood flood-color="#fff6dc" flood-opacity="${luz}"/>` +
    `<feComposite in2="bordeLuz" operator="in" result="luz"/>` +
    `<feOffset in="b" dx="${-d}" dy="${-d * 1.3}" result="arriba"/>` +
    `<feComposite in="SourceAlpha" in2="arriba" operator="out" result="bordeSombra"/>` +
    `<feFlood flood-color="#2a0712" flood-opacity="${sombra}"/>` +
    `<feComposite in2="bordeSombra" operator="in" result="sombra"/>` +
    `<feMerge><feMergeNode in="SourceGraphic"/><feMergeNode in="sombra"/><feMergeNode in="luz"/></feMerge>` +
    `</filter>`
  );
}

/** El mismo filtro para usar dentro de un <svg> de React. */
export function FiltroVolumen({ id, ...o }: OpcionesVolumen & { id: string }) {
  return <defs dangerouslySetInnerHTML={{ __html: filtroVolumen(id, o) }} />;
}

/** Sombra de contacto (en el piso, debajo de personajes y mascotas). */
export function sombraPiso(cx: number, cy: number, rx: number, ry: number): string {
  return `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="#1a0610" opacity="0.22"/>`;
}
