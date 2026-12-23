// Pintura, sol y cielo de cada elección.
import type { Que } from '../content/frase';

export interface Paleta {
  /** Muro izquierdo, muro derecho, suelo y patio del fondo. */
  muros: [string, string, string, string];
  /** Frente y lado de las letras. */
  pieza: [string, string];
  sol: string;
  fuerza: number;
  cielo: string;
  cenit: string;
  /** Con qué frecuencia sopla la brisa. */
  ritmo: number;
}

export const PALETAS: Record<Que, Paleta> = {
  boda: { muros: ['#d9402c', '#ec6b4c', '#d8503a', '#f0a08c'], pieza: ['#1f9bf0', '#ffd9a0'], sol: '#ffe0b0', fuerza: 1.26, cielo: '#8fc3e8', cenit: '#2f7fc9', ritmo: 0.8 },
  club: { muros: ['#9c1a48', '#cf3a4e', '#9d2448', '#f07a55'], pieza: ['#1f97ee', '#ffb08a'], sol: '#ffc191', fuerza: 1.22, cielo: '#7fa9d8', cenit: '#1f5fae', ritmo: 1.7 },
  festa: { muros: ['#ea4f24', '#ff9433', '#e8622e', '#ffc25a'], pieza: ['#1d9cf0', '#ffe07a'], sol: '#ffe3a6', fuerza: 1.29, cielo: '#8fcaf0', cenit: '#2a86d8', ritmo: 1.35 },
  marca: { muros: ['#d42a56', '#ef5f74', '#cf3f58', '#f7a6a0'], pieza: ['#38b4ee', '#ffe3d6'], sol: '#ffe4c4', fuerza: 1.26, cielo: '#9fcbe6', cenit: '#3b8ac8', ritmo: 1 },
  datos: { muros: ['#10708c', '#43b3a8', '#1c8a94', '#a9dcc6'], pieza: ['#ff5226', '#ffe9c4'], sol: '#fff0d2', fuerza: 1.26, cielo: '#a5d4ee', cenit: '#3f8fd0', ritmo: 0.7 },
  web: { muros: ['#1f78ad', '#56aede', '#2f8cc0', '#a6d8ee'], pieza: ['#ff5a24', '#ffe08a'], sol: '#fff2da', fuerza: 1.26, cielo: '#b2daf0', cenit: '#4a9ad8', ritmo: 1.1 },
  integra: { muros: ['#0c7a72', '#86c79a', '#24917f', '#f3c06a'], pieza: ['#ff4a2c', '#ffd873'], sol: '#fff0cc', fuerza: 1.26, cielo: '#a8d6ea', cenit: '#3f8fc8', ritmo: 1 },
  equipo: { muros: ['#2b6f8e', '#6fb9bd', '#3b8798', '#f0c28a'], pieza: ['#ff7a1f', '#fff0d8'], sol: '#fff0d0', fuerza: 1.26, cielo: '#a9d2e6', cenit: '#3f88c2', ritmo: 0.85 },
};
