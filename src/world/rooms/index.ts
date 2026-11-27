import type { RoomDef } from '../types';
import { AMBRE, SANCTUAIRE } from './ambre';
import { AQUEDUC } from './aqueduc';
import { BEFFROI, FONDERIE } from './fonderie';
import { FONGE } from './fonge';

export const ROOMS: RoomDef[] = [...SANCTUAIRE, ...AMBRE, ...FONGE, ...AQUEDUC, ...FONDERIE, ...BEFFROI];
