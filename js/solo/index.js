// Jogos solo: rodam só no celular/PC de quem joga; o recorde vai pro servidor (perfil e ranking).
import cobra from './cobra.js';

export const SOLO = { cobra };

/** Nome e regra de cada recorde (igual ao servidor). */
export const RECORDES = {
  cobra: { nome: 'Cobrinha', tipo: 'pontos' },
};

export function formatarRecorde(id, v) {
  if (v === undefined || v === null) return '—';
  if (RECORDES[id]?.tipo === 'pontos') return `${v} pts`;
  return v >= 60 ? `${Math.floor(v / 60)}:${String(v % 60).padStart(2, '0')}` : `${v}s`;
}
