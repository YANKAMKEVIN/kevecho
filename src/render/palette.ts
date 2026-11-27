import type { ZoneId } from '../core/types';

export interface ZonePalette {
  skyTop: string;
  skyBottom: string;
  rock: string;
  rockDark: string;
  rockLight: string;
  lip: string; // liseré sur les surfaces (mousse, cristaux…)
  lipGlow: string;
  accent: string; // lumière dominante
  liquid: string;
  liquidGlow: string;
  darkness: number; // 0 (clair) à 1 (très sombre)
  mote: 'dust' | 'spore' | 'bubble' | 'ember' | 'sparkle' | 'ash';
}

export const PALETTES: Record<ZoneId, ZonePalette> = {
  sanctuaire: {
    skyTop: '#1a1830', skyBottom: '#3a2d3f', rock: '#4a4554', rockDark: '#221f2c', rockLight: '#8a8296',
    lip: '#9aa0a8', lipGlow: '#ffd38a', accent: '#ffc46b', liquid: '#3b6c8a', liquidGlow: '#7fd6ff', darkness: 0.35, mote: 'ash',
  },
  ambre: {
    skyTop: '#1d1210', skyBottom: '#4a2a14', rock: '#5c3a22', rockDark: '#2a170c', rockLight: '#b07a44',
    lip: '#d99a3e', lipGlow: '#ffcf6a', accent: '#ffb54a', liquid: '#7a4a1a', liquidGlow: '#ffb54a', darkness: 0.45, mote: 'dust',
  },
  fonge: {
    skyTop: '#0b1024', skyBottom: '#1e1a44', rock: '#352a52', rockDark: '#150f28', rockLight: '#6a5a9a',
    lip: '#46e0d0', lipGlow: '#9effef', accent: '#46e0d0', liquid: '#2a5a6a', liquidGlow: '#46e0d0', darkness: 0.55, mote: 'spore',
  },
  aqueduc: {
    skyTop: '#0a1a2a', skyBottom: '#14344a', rock: '#2f4a62', rockDark: '#0f1e2c', rockLight: '#6f97b8',
    lip: '#5fae9a', lipGlow: '#a8fff0', accent: '#7fd6ff', liquid: '#2d77a8', liquidGlow: '#9fe6ff', darkness: 0.4, mote: 'bubble',
  },
  fonderie: {
    skyTop: '#1a0a08', skyBottom: '#4a160c', rock: '#3c2420', rockDark: '#180c0a', rockLight: '#8a4a32',
    lip: '#c9873a', lipGlow: '#ffb070', accent: '#ff7a3a', liquid: '#ff6a1a', liquidGlow: '#ffd27a', darkness: 0.4, mote: 'ember',
  },
  beffroi: {
    skyTop: '#2a2a5a', skyBottom: '#f0b07a', rock: '#c8b48a', rockDark: '#6a5a3e', rockLight: '#fff0c8',
    lip: '#ffd77a', lipGlow: '#fff4c0', accent: '#ffe08a', liquid: '#7aa0ff', liquidGlow: '#ffffff', darkness: 0.05, mote: 'sparkle',
  },
};
