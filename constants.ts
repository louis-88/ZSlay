export const TILE_SIZE = 64;
export const MAP_SIZE = 80;

export const VIEWPORT_WIDTH = 1280;
export const VIEWPORT_HEIGHT = 720;

export const INITIAL_PLAYER_STATS = {
  hp: 200,
  maxHp: 200,
  speed: 6.2, 
  radius: 14,
  damage: 42,
  fireRate: 280, 
  projectileSpeed: 15,
  projectileSize: 8,
  pierce: 1,
  regen: 0.8,
  pickupRange: 240,
  multishot: 1,
  iFrameDuration: 400
};

export const COLORS = {
  PLAYER: '#f8fafc',
  PLAYER_GLOW: 'rgba(248, 250, 252, 0.4)',
  ENEMY_MELEE: '#991b1b',
  ENEMY_RANGED: '#166534',
  ENEMY_BOSS: '#facc15',
  XP_GEM: '#84cc16',
  PROJECTILE: '#fbbf24',
  WALL: '#0f172a',
  WALL_BORDER: '#334155',
  WALL_GLOW: '#1e293b',
  FLOOR: '#020617',
  FLOOR_GRID: '#0f172a',
  UI_ACCENT: '#ef4444',
  UI_BG: 'rgba(2, 6, 23, 0.9)',
  SHOP: '#f59e0b', 
  SHOP_GLOW: 'rgba(245, 158, 11, 0.3)'
};

export const ALERT_BROADCAST_RADIUS = 350;

export const ENEMY_STATS: Record<string, { hp: number; speed: number; damage: number; radius: number; range?: number; cooldown?: number }> = {
  MELEE: { hp: 45, speed: 3.8, damage: 20, radius: 18 },
  RANGED: { hp: 35, speed: 2.5, damage: 15, radius: 15, range: 450, cooldown: 1600 },
  BOSS: { hp: 2500, speed: 2.0, damage: 50, radius: 65 }
};