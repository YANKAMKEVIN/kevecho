import type { AbilityId, GameState, NpcId } from '../core/types';

export interface AbilityInfo { name: string; icon: string; text: string }

export const ABILITIES: Record<AbilityId, AbilityInfo> = {
  elan: { name: "Relique de l'Élan", icon: 'r_elan', text: 'Ruée : appuie sur Ruée pour filer comme le vent, même en plein saut.' },
  agrippe: { name: "Relique de l'Agrippe", icon: 'r_agrippe', text: 'Saut mural : agrippe-toi aux parois et saute pour rebondir de mur en mur.' },
  echo: { name: "Relique de l'Écho", icon: 'r_echo', text: "Écho : libère une onde qui brise les Cristaux Sourds et étourdit les ennemis." },
  envol: { name: "Relique de l'Envol", icon: 'r_envol', text: 'Double saut : saute une seconde fois en plein vol.' },
  plongeon: { name: 'Relique du Plongeon', icon: 'r_plongeon', text: 'Plongeon : en l’air, Bas + Ruée pour fracasser le sol fissuré.' },
};

export const ABILITY_ORDER: AbilityId[] = ['elan', 'agrippe', 'echo', 'envol', 'plongeon'];

export const ZONE_NAMES: Record<string, string> = {
  sanctuaire: 'Sanctuaire du Carillon',
  ambre: "Galeries d'Ambre",
  fonge: 'Forêt Fongique',
  aqueduc: 'Aqueducs Noyés',
  fonderie: 'Fonderie des Cloches',
  beffroi: 'Beffroi Céleste',
};

export interface ShopItem { id: string; name: string; text: string; price: number; icon: string }

export const SHOP: ShopItem[] = [
  { id: 'frag1', name: 'Fragment de vitalité', text: 'Une cloche de vie de plus.', price: 90, icon: 'o_fragment' },
  { id: 'lanterne', name: 'Lanterne du cartographe', text: 'Révèle toute la carte de Résonance.', price: 60, icon: 'o_cloche_repos' },
  { id: 'frag2', name: 'Grand fragment', text: 'Encore une cloche de vie.', price: 220, icon: 'o_fragment' },
];

export const NPC_INFO: Record<NpcId, { name: string; portrait: string }> = {
  mere: { name: 'Mère Carillon', portrait: 'mere_carillon' },
  tintin: { name: 'Tintin le colporteur', portrait: 'tintin' },
};

/** Répliques de Mère Carillon selon l'avancée. */
export function npcLines(g: GameState, npc: NpcId): string[] {
  const b = g.progress.bosses;
  const count = Object.keys(b).length;
  if (npc === 'tintin') {
    return ['Tiens, une sonneuse ! Tintin, colporteur de toutes les profondeurs.', 'Mes clochettes contre tes Notes d’écho, ça te dit ?'];
  }
  if (b.sourdine) return ['Écoute… Résonance chante à nouveau. Merci, petite Lio.'];
  if (count >= 4) {
    return ['Les quatre grandes cloches chantent ! La porte du Beffroi s’est ouverte, là-haut.', 'La Sourdine t’attend au sommet. Que ton Diapason ne faiblisse pas.'];
  }
  if (!g.progress.talked.mere) {
    return [
      'Lio… Tu es descendue jusqu’ici ? Alors tu l’as entendu, toi aussi : ce silence.',
      'La Sourdine a étouffé toutes les cloches de Résonance. Sans leur chant, la cité s’éteint.',
      'Quatre grandes cloches dorment dans les profondeurs : à l’ouest les Galeries d’Ambre, à l’est la Forêt Fongique, et plus bas encore…',
      'Frappe avec ton Diapason, sonne les cloches de repos pour reprendre ton souffle. Et reviens me voir.',
    ];
  }
  if (!b.gardien) return ['Commence par les Galeries d’Ambre, à l’ouest. Un vieil automate garde leur cloche.'];
  if (!b.reine) return ['Avec l’Élan, tu pourras franchir le gouffre de l’est, vers la Forêt Fongique.'];
  if (!b.leviathan) return ['Un Cristal Sourd scelle le puits sous nos pieds. Ton Écho saura le briser.'];
  return ['Sous les Aqueducs, le sol est fissuré… La Fonderie est en dessous. Il faudra frapper fort.'];
}
