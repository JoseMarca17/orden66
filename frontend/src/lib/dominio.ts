import { useEffect, useState } from 'react';

export type Vista = 'cartelera' | 'salas' | 'catalogo' | 'evaluacion';
export type Pelicula = { id: string; titulo: string; duracion: number; clasificacion: string; formato: string; tipo: string; semana_cartelera: number; poster?: string | null };
/** P(baja, media, alta) por función, como la envía la API. */
export type Probabilidades = { baja: number; media: number; alta: number };
/**
 * Forma en que la API entrega cada función (`serializar_funcion` en backend/api.py).
 * Las carteleras guardadas antes de este cambio pueden traer `probabilidades` como arreglo o no traerla.
 */
export type Funcion = {
  pelicula: Pelicula; sala: string; dia: number; inicio: number;
  ocupacion_esperada?: number | null; espectadores_esperados?: number | null;
  probabilidades?: Probabilidades | number[] | null; en_riesgo?: boolean; simultanea?: number;
};
export type Catalogo = Pelicula[];
export type SalaInfo = { id: string; capacidad: number; formatos: string[]; filas: number; asientos: number };

export const API = 'http://localhost:8000';
export const DIAS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
export const DIAS_CORTOS = ['LUN', 'MAR', 'MIÉ', 'JUE', 'VIE', 'SÁB', 'DOM'];

/** Salas de backend/core/config.py con su distribución de butacas (filas × asientos). */
export const SALAS: SalaInfo[] = [
  { id: 'S1', capacidad: 80, formatos: ['2D'], filas: 8, asientos: 10 },
  { id: 'S2', capacidad: 80, formatos: ['2D'], filas: 8, asientos: 10 },
  { id: 'S3', capacidad: 140, formatos: ['2D', '3D'], filas: 10, asientos: 14 },
  { id: 'S4', capacidad: 140, formatos: ['2D', '3D'], filas: 10, asientos: 14 },
  { id: 'S5', capacidad: 240, formatos: ['2D', '3D'], filas: 12, asientos: 20 },
  { id: 'S6', capacidad: 200, formatos: ['3D', 'XD'], filas: 10, asientos: 20 },
];
export const salaPorId = (id: string) => SALAS.find((s) => s.id === id);

export const APERTURA = 600;
export const JORNADA = 840; // 10:00 → 24:00
export const LIMPIEZA = 20;
/** Igual que config.UMBRAL_RIESGO del backend: una función está en riesgo si P(baja) > 0.5. */
export const UMBRAL_RIESGO = 0.5;
/** Igual que config.MAX_DIAS_MISMO_HORARIO y config.PENALIZACION_MONOTONIA del backend. */
export const MAX_DIAS_MISMO_HORARIO = 2;
export const PENALIZACION_MONOTONIA = 15;
const VALOR_CLASE = [0.15, 0.45, 0.8]; // igual que config.VALORES_CLASE

export type ResumenVentaRB = { baja: number; media: number; alta: number; espectadores_esperados: number };
export type ResultadoVentaReal = {
  registrada: boolean;
  pelicula: string;
  sala: string;
  dia: number;
  inicio: number;
  espectadores: number;
  ocupacion_real: number;
  clase_aprendida: 'baja' | 'media' | 'alta';
  simultanea: number;
  antes: ResumenVentaRB;
  despues: ResumenVentaRB;
  total_conteos: number;
};

export type DetalleMonotonia = { peliculaId: string; titulo: string; inicio: number; dias: number[]; exceso: number };
export type ResumenMonotonia = {
  totalExcesos: number;
  penalizacion: number;
  bloquesRepetidos: DetalleMonotonia[];
  porPelicula: { id: string; titulo: string; funciones: number; horariosDistintos: number; excesos: number }[];
};

/** Réplica exacta de `monotonia(cartelera)` en backend/core/genetic_algo.py + desglose visual por película. */
export function calcularMonotonia(funciones: Funcion[]): ResumenMonotonia {
  const mapa = new Map<string, { peliculaId: string; titulo: string; inicio: number; dias: Set<number> }>();
  const pelis = new Map<string, { id: string; titulo: string; funciones: number; horarios: Set<number>; excesos: number }>();

  for (const f of funciones) {
    const clave = `${f.pelicula.id}::${f.inicio}`;
    if (!mapa.has(clave)) {
      mapa.set(clave, { peliculaId: f.pelicula.id, titulo: f.pelicula.titulo, inicio: f.inicio, dias: new Set() });
    }
    mapa.get(clave)!.dias.add(f.dia);

    if (!pelis.has(f.pelicula.id)) {
      pelis.set(f.pelicula.id, { id: f.pelicula.id, titulo: f.pelicula.titulo, funciones: 0, horarios: new Set(), excesos: 0 });
    }
    const infoPeli = pelis.get(f.pelicula.id)!;
    infoPeli.funciones += 1;
    infoPeli.horarios.add(f.inicio);
  }

  let totalExcesos = 0;
  const bloquesRepetidos: DetalleMonotonia[] = [];
  for (const item of mapa.values()) {
    const exceso = Math.max(0, item.dias.size - MAX_DIAS_MISMO_HORARIO);
    if (exceso > 0) {
      totalExcesos += exceso;
      bloquesRepetidos.push({
        peliculaId: item.peliculaId,
        titulo: item.titulo,
        inicio: item.inicio,
        dias: [...item.dias].sort((a, b) => a - b),
        exceso,
      });
      const p = pelis.get(item.peliculaId);
      if (p) p.excesos += exceso;
    }
  }

  bloquesRepetidos.sort((a, b) => b.exceso - a.exceso || a.inicio - b.inicio);
  const porPelicula = [...pelis.values()]
    .map((p) => ({ id: p.id, titulo: p.titulo, funciones: p.funciones, horariosDistintos: p.horarios.size, excesos: p.excesos }))
    .sort((a, b) => b.excesos - a.excesos || b.horariosDistintos - a.horariosDistintos);

  return {
    totalExcesos,
    penalizacion: totalExcesos * PENALIZACION_MONOTONIA,
    bloquesRepetidos,
    porPelicula,
  };
}
/** Lo que devuelve la red bayesiana de la API sin entrenar (Laplace con conteos en cero). */
export const PRIOR_UNIFORME = [1 / 3, 1 / 3, 1 / 3];

export type Prediccion = { probs: number[]; ocupacion: number; espectadores: number; capacidad: number; enRiesgo: boolean; estimada: boolean };

function comoArreglo(p: Funcion['probabilidades']): number[] | null {
  if (!p) return null;
  if (Array.isArray(p)) return p.length === 3 ? p : null;
  return [p.baja, p.media, p.alta];
}

/** Predicción de la RB para una función. Usa los campos de la API si llegan; si no, el prior uniforme. */
export function prediccion(f: Funcion): Prediccion {
  const capacidad = salaPorId(f.sala)?.capacidad ?? 0;
  const recibidas = comoArreglo(f.probabilidades);
  const probs = recibidas ?? PRIOR_UNIFORME;
  const ocupacion = f.ocupacion_esperada ?? probs.reduce((acc, p, i) => acc + p * VALOR_CLASE[i], 0);
  const espectadores = f.espectadores_esperados ?? Math.round(capacidad * ocupacion);
  const enRiesgo = f.en_riesgo ?? probs[0] > UMBRAL_RIESGO;
  return { probs, ocupacion, espectadores, capacidad, enRiesgo, estimada: f.ocupacion_esperada == null && !recibidas };
}

export const hora = (minutos: number) => `${String(Math.floor(minutos / 60) % 24).padStart(2, '0')}:${String(minutos % 60).padStart(2, '0')}`;
export const duracionTexto = (minutos: number) => `${Math.floor(minutos / 60)}h ${String(minutos % 60).padStart(2, '0')}m`;
export const fin = (f: Funcion) => f.inicio + f.pelicula.duracion;

export const ETIQUETA_TIPO: Record<string, string> = { familiar_animada: 'Familiar · Animada', superheroes_accion: 'Superhéroes · Acción', otra_extranjera: 'Extranjera', nacional: 'Nacional', terror: 'Terror' };
export const etiquetaTipo = (tipo: string) => ETIQUETA_TIPO[tipo] ?? tipo.replaceAll('_', ' ');

export function gradienteTipo(tipo: string): string {
  if (tipo.includes('familiar')) return 'linear-gradient(160deg, #e8789c 0%, #b8355f 45%, #6b0f24 100%)';
  if (tipo.includes('superheroe')) return 'linear-gradient(160deg, #2f58b8 0%, #3a2a6e 45%, #6b0f24 100%)';
  if (tipo.includes('terror')) return 'linear-gradient(170deg, #6b0f24 0%, #2a040d 55%, #050103 100%)';
  if (tipo.includes('nacional')) return 'linear-gradient(160deg, #1f7a3e 0%, #f5c542 50%, #c8102e 100%)';
  return 'linear-gradient(160deg, #77707c 0%, #4a2a36 50%, #6b0f24 100%)';
}

/** Lunes 00:00 de la semana actual: el día 0 de la cartelera. */
export function inicioSemana(ahora: Date): Date {
  const d = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate());
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d;
}
export function fechaDia(ahora: Date, dia: number): Date {
  const d = inicioSemana(ahora);
  d.setDate(d.getDate() + dia);
  return d;
}
export const indiceHoy = (ahora: Date) => (ahora.getDay() + 6) % 7;

/** Minuto del día seleccionado que corresponde a "ahora": antes de abrir si es futuro, después de cerrar si ya pasó. */
export function minutoReferencia(ahora: Date, dia: number): number {
  const hoy = indiceHoy(ahora);
  if (dia < hoy) return 24 * 60 + 60;
  if (dia > hoy) return -1;
  return ahora.getHours() * 60 + ahora.getMinutes();
}
export const haPasado = (f: Funcion, ahora: Date) => f.inicio <= minutoReferencia(ahora, f.dia);

export type EstadoSala = { tipo: 'funcion' | 'limpieza' | 'libre'; funcion?: Funcion };
export function estadoSala(funciones: Funcion[], minuto: number): EstadoSala {
  const actual = funciones.find((f) => f.inicio <= minuto && minuto < fin(f));
  if (actual) return { tipo: 'funcion', funcion: actual };
  const limpieza = funciones.find((f) => fin(f) <= minuto && minuto < fin(f) + LIMPIEZA);
  if (limpieza) return { tipo: 'limpieza', funcion: limpieza };
  return { tipo: 'libre' };
}

/** Hora actual que se refresca sola (para apagar funciones pasadas y el estado de las salas). */
export function useAhora(intervaloMs = 30_000): Date {
  const [ahora, setAhora] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setAhora(new Date()), intervaloMs);
    return () => window.clearInterval(id);
  }, [intervaloMs]);
  return ahora;
}

export const catalogoInicial: Catalogo = ([
  ['P01', 'La Estrella Perdida', 95, 'TP', '2D', 'familiar_animada', 1], ['P02', 'Guardianes del Bosque', 105, 'TP', '3D', 'familiar_animada', 2], ['P03', 'Planeta de Papel', 100, 'TP', '2D', 'familiar_animada', 3], ['P04', 'Titán Cósmico', 150, '+13', 'XD', 'superheroes_accion', 1],
  ['P05', 'Héroes del Amanecer', 140, '+13', '3D', 'superheroes_accion', 2], ['P06', 'Código Invencible', 125, '+13', '2D', 'superheroes_accion', 3], ['P07', 'La Última Señal', 110, '+18', '2D', 'otra_extranjera', 1], ['P08', 'Ciudad de Niebla', 130, '+13', '2D', 'otra_extranjera', 2],
  ['P09', 'Horizonte Azul', 120, '+13', '3D', 'otra_extranjera', 1], ['P10', 'Ecos de Medianoche', 135, '+18', '2D', 'otra_extranjera', 3], ['P11', 'Voces de Bolivia', 115, '+13', '2D', 'nacional', 2], ['P12', 'El Camino de Sal', 98, 'TP', '2D', 'nacional', 1],
] as const).map(([id, titulo, duracion, clasificacion, formato, tipo, semana_cartelera]) => ({ id, titulo, duracion, clasificacion, formato, tipo, semana_cartelera }));
