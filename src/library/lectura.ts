import type { Lectura } from "../types";

/** Cuenta secciones leídas únicas dentro del rango real [1, total] de una clase. */
export function contarLeidas(lectura: Lectura | undefined, total: number): number {
  const max = Math.max(1, total);
  if (!lectura) return 0;
  return new Set(lectura.leidas.filter((n) => Number.isInteger(n) && n >= 1 && n <= max)).size;
}

/** Devuelve `raw` si es un número de sección entero dentro de [1, total], o undefined si excede el rango. */
export function seccionValida(raw: number | undefined, total: number): number | undefined {
  const max = Math.max(1, total);
  return typeof raw === "number" && Number.isInteger(raw) && raw >= 1 && raw <= max ? raw : undefined;
}

/**
 * Regla única para resolver la sección de retoma de una clase:
 * usa `ultima` si está dentro del total real; si no, la primera sección aún no leída (o 1 si ya está completa).
 */
export function seccionDeRetoma(lectura: Lectura | undefined, total: number): number {
  const max = Math.max(1, total);
  if (!lectura) return 1;
  const ultimaValida = seccionValida(lectura.ultima, max);
  if (ultimaValida !== undefined) return ultimaValida;
  const leidas = new Set(lectura.leidas.filter((n) => Number.isInteger(n) && n >= 1 && n <= max));
  for (let i = 1; i <= max; i++) {
    if (!leidas.has(i)) return i;
  }
  return 1;
}
