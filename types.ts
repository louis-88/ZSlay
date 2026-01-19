export enum EnemyType {
  MELEE = 'MELEE',
  RANGED = 'RANGED',
  BOSS = 'BOSS'
}

export enum AIState {
  IDLE = 'IDLE',
  ALERT = 'ALERT',
  CHASE = 'CHASE',
  SEARCH = 'SEARCH',
  STAGGER = 'STAGGER'
}

export interface Entity {
  id: string;
  x: number;
  y: number;
  radius: number;
}

export interface Projectile extends Entity {
  vx: number;
  vy: number;
  damage: number;
  pierce: number;
  fromPlayer: boolean;
  life: number;
  color: string;
}

export interface Enemy extends Entity {
  type: EnemyType;
  state: AIState;
  hp: number;
  maxHp: number;
  speed: number;
  damage: number;
  color: string;
  rotation: number;
  shootCooldown?: number;
  
  // Tactical Memory
  spawnPos: { x: number, y: number };
  lastSeenPos: { x: number, y: number } | null;
  stateTimer: number;
  lastAlertTime: number; 
  
  // Personality
  speedVar: number;
  personalSpace: number;
  combatSlotAngle: number; 
  steeringAggression: number;
}

export interface ExperienceGem extends Entity {
  value: number;
  color: string;
}

export interface Particle {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
}

export interface Upgrade {
  id: string;
  name: string;
  description: string;
  icon: string;
  cost?: number; 
  apply: (state: any) => void;
}

export interface GameState {
  player: {
    x: number;
    y: number;
    radius: number;
    hp: number;
    maxHp: number;
    speed: number;
    damage: number;
    fireRate: number;
    projectileSpeed: number;
    projectileSize: number;
    pierce: number;
    regen: number;
    pickupRange: number;
    multishot: number;
    xp: number;
    level: number;
    nextXp: number;
    lastShot: number;
    lastHitTime: number;
    iFrameDuration: number;
  };
  map: number[][];
  pathMap: number[][];
  enemies: Enemy[];
  projectiles: Projectile[];
  gems: ExperienceGem[];
  particles: Particle[];
  camera: { x: number; y: number };
  gameTime: number;
  score: number;
  kills: number;
  levelCount: number; 
  shopPos: { x: number, y: number } | null;
  isGameOver: boolean;
  showUpgradeScreen: boolean;
  showShopScreen: boolean;
  isNearShop: boolean;
  isLevelCleared: boolean;
  availableUpgrades: Upgrade[];
  availableShopItems: Upgrade[];
  screenShake: number;
}