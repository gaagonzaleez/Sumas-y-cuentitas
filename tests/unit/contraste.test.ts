import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// Contraste de texto 4,5:1 como mínimo para todas las combinaciones de texto de la interfaz.
const css = readFileSync('src/styles.css', 'utf8');
const token = (n: string) => (n.startsWith('#') ? n : css.match(new RegExp(`--${n}:\\s*(#[0-9a-fA-F]{6})`))![1]);

function lum(hex: string) {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
function contraste(a: string, b: string) {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

// Tema Gran Carpa: texto crema sobre bordó y noche; texto bordó sobre papel crema y sobre oro.
const PARES: [string, string][] = [
  ['crema', 'fondo'], ['crema', 'bordo'], ['crema', 'bordo-oscuro'], ['crema', 'bordo-medio'], ['crema', 'blanco'], ['crema', 'lavanda'],
  ['tinta-suave', 'fondo'], ['tinta-suave', 'bordo'], ['tinta-suave', 'blanco'], ['tinta-suave', 'lavanda'],
  ['oro', 'fondo'], ['oro', 'bordo-oscuro'], ['oro', 'blanco'], ['oro-claro', 'bordo'],
  ['texto-papel', 'crema-papel'], ['texto-papel-suave', 'crema-papel'], ['texto-papel', 'amarillo-claro'], ['texto-papel', 'turquesa-claro'], ['texto-papel', 'coral-claro'],
  ['texto-papel', 'oro'], ['texto-papel', 'oro-claro'], ['texto-papel', 'amarillo'],
  ['#ffffff', 'turquesa-oscuro'], ['crema', 'rojo-carpa'], ['naranja-texto', 'fondo'], ['coral-oscuro', 'bordo'],
];

describe('contraste de colores (WCAG AA)', () => {
  it.each(PARES)('%s sobre %s ≥ 4,5:1', (t, f) => {
    expect(contraste(token(t), token(f))).toBeGreaterThanOrEqual(4.5);
  });
});
