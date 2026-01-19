import React, { useState, useEffect, useRef, useCallback } from 'react';
import { GameState, EnemyType, AIState, Projectile, Enemy, ExperienceGem, Upgrade, Particle } from './types';
import { 
  TILE_SIZE, MAP_SIZE, COLORS, INITIAL_PLAYER_STATS, 
  ENEMY_STATS, ALERT_BROADCAST_RADIUS 
} from './constants';
import GameCanvas from './components/GameCanvas';
import UIOverlay from './components/UIOverlay';
import Minimap from './components/Minimap';
import { v4 as uuidv4 } from 'uuid';

const FOV_ANGLE = Math.PI * 0.8; 
const HEARING_RADIUS = 160;
const DETECTION_RADIUS = 500;

const App: React.FC = () => {
  const [gameState, setGameState] = useState<GameState | null>(null);
  const keysPressed = useRef<Set<string>>(new Set());
  const requestRef = useRef<number>(0);
  const lastTime = useRef<number>(0);
  const pathUpdateCounter = useRef<number>(0);

  const generateDungeon = () => {
    const map = Array(MAP_SIZE).fill(0).map(() => Array(MAP_SIZE).fill(1));
    const rooms: { x: number; y: number; w: number; h: number }[] = [];

    for (let i = 0; i < 45; i++) {
      const w = Math.floor(Math.random() * 8) + 6;
      const h = Math.floor(Math.random() * 8) + 6;
      const x = Math.floor(Math.random() * (MAP_SIZE - w - 2)) + 1;
      const y = Math.floor(Math.random() * (MAP_SIZE - h - 2)) + 1;

      const overlap = rooms.some(r => x < r.x + r.w + 2 && x + w + 2 > r.x && y < r.y + r.h + 2 && y + h + 2 > r.y);
      if (!overlap) {
        rooms.push({ x, y, w, h });
        for (let ry = y; ry < y + h; ry++) {
          for (let rx = x; rx < x + w; rx++) map[ry][rx] = 0;
        }
      }
    }

    for (let i = 0; i < rooms.length - 1; i++) {
      let x1 = Math.floor(rooms[i].x + rooms[i].w / 2);
      let y1 = Math.floor(rooms[i].y + rooms[i].h / 2);
      let x2 = Math.floor(rooms[i+1].x + rooms[i+1].w / 2);
      let y2 = Math.floor(rooms[i+1].y + rooms[i+1].h / 2);
      while (x1 !== x2) { map[y1][x1] = 0; x1 += x1 < x2 ? 1 : -1; }
      while (y1 !== y2) { map[y1][x1] = 0; y1 += y1 < y2 ? 1 : -1; }
    }
    return { map, rooms };
  };

  const calculatePathMap = (map: number[][], targetX: number, targetY: number) => {
    const distMap = Array(MAP_SIZE).fill(0).map(() => Array(MAP_SIZE).fill(9999));
    const tx = Math.floor(targetX / TILE_SIZE);
    const ty = Math.floor(targetY / TILE_SIZE);
    if (tx < 0 || tx >= MAP_SIZE || ty < 0 || ty >= MAP_SIZE) return distMap;
    const queue: [number, number, number][] = [[tx, ty, 0]];
    distMap[ty][tx] = 0;
    const dirs = [[0,1],[0,-1],[1,0],[-1,0],[1,1],[1,-1],[-1,1],[-1,-1]];
    
    let head = 0;
    while (head < queue.length) {
      const [cx, cy, d] = queue[head++];
      for (const [dx, dy] of dirs) {
        const nx = cx + dx;
        const ny = cy + dy;
        if (nx >= 0 && nx < MAP_SIZE && ny >= 0 && ny < MAP_SIZE && map[ny][nx] === 0) {
          const weight = (dx !== 0 && dy !== 0) ? 1.41 : 1;
          const totalCost = d + weight;
          if (distMap[ny][nx] > totalCost) {
            distMap[ny][nx] = totalCost;
            queue.push([nx, ny, totalCost]);
          }
        }
      }
    }
    return distMap;
  };

  const hasLineOfSight = (map: number[][], x1: number, y1: number, x2: number, y2: number) => {
    const dist = Math.hypot(x2 - x1, y2 - y1);
    const steps = Math.ceil(dist / 20);
    for (let i = 0; i <= steps; i++) {
      const gx = Math.floor((x1 + (x2 - x1) * (i / steps)) / TILE_SIZE);
      const gy = Math.floor((y1 + (y2 - y1) * (i / steps)) / TILE_SIZE);
      if (gx < 0 || gx >= MAP_SIZE || gy < 0 || gy >= MAP_SIZE || map[gy][gx] === 1) return false;
    }
    return true;
  };

  const spawnEnemy = (map: number[][], playerPos?: {x: number, y: number}, minPlayerDist = 700, levelBoost = 1): Enemy | null => {
    let attempts = 0;
    while (attempts < 100) {
      const gx = Math.floor(Math.random() * MAP_SIZE);
      const gy = Math.floor(Math.random() * MAP_SIZE);
      if (map[gy][gx] === 0) {
        const ex = gx * TILE_SIZE + TILE_SIZE / 2;
        const ey = gy * TILE_SIZE + TILE_SIZE / 2;
        if (playerPos && Math.hypot(ex - playerPos.x, ey - playerPos.y) < minPlayerDist) { attempts++; continue; }
        const isRanged = Math.random() < 0.25;
        const stats = isRanged ? ENEMY_STATS.RANGED : ENEMY_STATS.MELEE;
        return {
          id: uuidv4(), x: ex, y: ey, radius: stats.radius, type: isRanged ? EnemyType.RANGED : EnemyType.MELEE,
          hp: stats.hp * levelBoost, maxHp: stats.hp * levelBoost, speed: stats.speed + (levelBoost * 0.1), damage: stats.damage * levelBoost, color: isRanged ? COLORS.ENEMY_RANGED : COLORS.ENEMY_MELEE,
          shootCooldown: isRanged ? stats.cooldown : undefined,
          state: AIState.IDLE, rotation: Math.random() * Math.PI * 2,
          spawnPos: { x: ex, y: ey }, lastSeenPos: null, stateTimer: Math.random() * 2000, lastAlertTime: 0,
          speedVar: 0.85 + Math.random() * 0.3, 
          personalSpace: 1.1 + Math.random() * 0.4,
          combatSlotAngle: Math.random() * Math.PI * 2,
          steeringAggression: 1.0
        };
      }
      attempts++;
    }
    return null;
  };

  const initGame = useCallback((level = 1, carryOver?: Partial<GameState>) => {
    const { map, rooms } = generateDungeon();
    const startPos = { x: (rooms[0].x + rooms[0].w / 2) * TILE_SIZE, y: (rooms[0].y + rooms[0].h / 2) * TILE_SIZE };
    
    const shopRoomIdx = Math.floor(Math.random() * (rooms.length - 2)) + 2;
    const shopPos = { 
      x: (rooms[shopRoomIdx].x + rooms[shopRoomIdx].w / 2) * TILE_SIZE, 
      y: (rooms[shopRoomIdx].y + rooms[shopRoomIdx].h / 2) * TILE_SIZE 
    };

    const initialEnemies: Enemy[] = [];
    const enemyCount = 120 + (level * 30);
    for (let i = 0; i < enemyCount; i++) {
      const e = spawnEnemy(map, startPos, 800, 1 + (level - 1) * 0.3);
      if (e) initialEnemies.push(e);
    }

    setGameState(prev => {
      const basePlayer = carryOver?.player 
        ? { ...carryOver.player, lastShot: 0, lastHitTime: 0 }
        : { ...INITIAL_PLAYER_STATS, xp: 0, level: 1, nextXp: 12, lastShot: 0, lastHitTime: 0 };

      return {
        player: { ...basePlayer, ...startPos },
        map, pathMap: calculatePathMap(map, startPos.x, startPos.y),
        enemies: initialEnemies, projectiles: [], gems: [], particles: [],
        camera: { ...startPos }, gameTime: 0, score: carryOver?.score || 0, kills: carryOver?.kills || 0,
        levelCount: level, shopPos,
        isGameOver: false, showUpgradeScreen: false, showShopScreen: false, isNearShop: false, isLevelCleared: false,
        availableUpgrades: [], 
        availableShopItems: [
          { id: 'shop_hp', name: 'Trauma Kit', description: 'Max Vitality +50', icon: '💉', cost: 20, apply: (s) => { s.player.maxHp += 50; s.player.hp += 50; } },
          { id: 'shop_pierce', name: 'Sabot Rounds', description: 'Pierce +2', icon: '💀', cost: 40, apply: (s) => s.player.pierce += 2 },
          { id: 'shop_multi', name: 'Auto-Loader', description: 'Multishot +1', icon: '🔫', cost: 65, apply: (s) => s.player.multishot += 1 },
          { id: 'shop_regen', name: 'Adrenaline Pump', description: 'Regen +2', icon: '💓', cost: 30, apply: (s) => s.player.regen += 2 },
        ],
        screenShake: 0
      };
    });
  }, []);

  useEffect(() => {
    initGame();
    const handleDown = (e: KeyboardEvent) => keysPressed.current.add(e.code);
    const handleUp = (e: KeyboardEvent) => keysPressed.current.delete(e.code);
    window.addEventListener('keydown', handleDown);
    window.addEventListener('keyup', handleUp);
    return () => {
      window.removeEventListener('keydown', handleDown);
      window.removeEventListener('keyup', handleUp);
      cancelAnimationFrame(requestRef.current);
    };
  }, [initGame]);

  const resolveWallCollision = (entity: { x: number, y: number, radius: number }, map: number[][]) => {
    const physicalRadius = entity.radius * 0.85;
    const gx = Math.floor(entity.x / TILE_SIZE);
    const gy = Math.floor(entity.y / TILE_SIZE);
    let resolvedX = entity.x;
    let resolvedY = entity.y;
    for (let i = gy - 1; i <= gy + 1; i++) {
      for (let j = gx - 1; j <= gx + 1; j++) {
        if (i < 0 || i >= MAP_SIZE || j < 0 || j >= MAP_SIZE || map[i][j] === 1) {
          const closestX = Math.max(j * TILE_SIZE, Math.min(resolvedX, (j + 1) * TILE_SIZE));
          const closestY = Math.max(i * TILE_SIZE, Math.min(resolvedY, (i + 1) * TILE_SIZE));
          const dx = resolvedX - closestX;
          const dy = resolvedY - closestY;
          const distance = Math.sqrt(dx * dx + dy * dy);
          if (distance < physicalRadius && distance > 0) {
            const overlap = physicalRadius - distance;
            resolvedX += (dx / distance) * overlap;
            resolvedY += (dy / distance) * overlap;
          }
        }
      }
    }
    return { x: resolvedX, y: resolvedY };
  };

  const gameLoop = (time: number) => {
    const dt = time - lastTime.current;
    lastTime.current = time;

    setGameState(prev => {
      if (!prev || prev.isGameOver || prev.showUpgradeScreen || prev.showShopScreen) return prev;
      const next = { ...prev };
      next.gameTime += dt;
      next.screenShake = Math.max(0, next.screenShake - 0.5);

      if (pathUpdateCounter.current++ > 12) {
        next.pathMap = calculatePathMap(next.map, next.player.x, next.player.y);
        pathUpdateCounter.current = 0;
      }

      let pdx = 0, pdy = 0;
      if (keysPressed.current.has('KeyW')) pdy -= 1;
      if (keysPressed.current.has('KeyS')) pdy += 1;
      if (keysPressed.current.has('KeyA')) pdx -= 1;
      if (keysPressed.current.has('KeyD')) pdx += 1;
      if (pdx !== 0 || pdy !== 0) {
        const mag = Math.sqrt(pdx * pdx + pdy * pdy);
        next.player.x += (pdx / mag) * next.player.speed;
        next.player.y += (pdy / mag) * next.player.speed;
      }
      const resP = resolveWallCollision(next.player, next.map);
      next.player.x = resP.x; next.player.y = resP.y;

      next.isNearShop = false;
      if (next.shopPos) {
        const dist = Math.hypot(next.player.x - next.shopPos.x, next.player.y - next.shopPos.y);
        if (dist < 100) {
          next.isNearShop = true;
          if (keysPressed.current.has('KeyE')) {
            next.showShopScreen = true;
            keysPressed.current.delete('KeyE');
          }
        }
      }

      next.camera.x += (next.player.x - next.camera.x) * 0.15;
      next.camera.y += (next.player.y - next.camera.y) * 0.15;
      next.player.hp = Math.min(next.player.maxHp, next.player.hp + (next.player.regen * dt / 1000));

      const isPlayerInvincible = next.gameTime - next.player.lastHitTime < next.player.iFrameDuration;

      const newlyTriggered: Enemy[] = [];
      next.enemies.forEach(e => {
        if (e.state === AIState.CHASE) return;
        const distToPlayer = Math.hypot(e.x - next.player.x, e.y - next.player.y);
        if (distToPlayer > 850) return;

        const hasLOS = hasLineOfSight(next.map, e.x, e.y, next.player.x, next.player.y);
        if (hasLOS && distToPlayer < DETECTION_RADIUS) {
          e.state = AIState.CHASE;
          e.lastAlertTime = next.gameTime;
          newlyTriggered.push(e);
        }
      });

      let alertBroadcasters = [...newlyTriggered];
      while (alertBroadcasters.length > 0) {
        const broadcaster = alertBroadcasters.pop()!;
        next.enemies.forEach(e => {
          if (e.state === AIState.IDLE || e.state === AIState.SEARCH) {
            const dist = Math.hypot(e.x - broadcaster.x, e.y - broadcaster.y);
            if (dist < ALERT_BROADCAST_RADIUS) {
              e.state = AIState.CHASE;
              e.lastAlertTime = next.gameTime;
              alertBroadcasters.push(e);
            }
          }
        });
      }

      next.enemies = next.enemies.filter(e => {
        const distToPlayer = Math.hypot(e.x - next.player.x, e.y - next.player.y);
        if (e.state === AIState.CHASE) {
          e.lastSeenPos = { x: next.player.x, y: next.player.y };
          if (!hasLineOfSight(next.map, e.x, e.y, next.player.x, next.player.y) && distToPlayer > 380) {
             e.state = AIState.SEARCH;
             e.stateTimer = 5000;
          }
        }

        let moveX = 0, moveY = 0;
        e.stateTimer -= dt;

        switch (e.state) {
          case AIState.IDLE:
            if (e.stateTimer <= 0) {
              e.rotation += (Math.random() - 0.5) * Math.PI;
              e.stateTimer = 3000 + Math.random() * 4000;
            }
            break;
          case AIState.CHASE:
            const targetX = next.player.x + Math.cos(e.combatSlotAngle) * (next.player.radius + 12);
            const targetY = next.player.y + Math.sin(e.combatSlotAngle) * (next.player.radius + 12);
            const gx = Math.floor(e.x / TILE_SIZE);
            const gy = Math.floor(e.y / TILE_SIZE);
            if (gx >= 0 && gx < MAP_SIZE && gy >= 0 && gy < MAP_SIZE) {
               if (next.pathMap[gy][gx] > 20) {
                 moveX = next.pathMap[gy][gx-1] - next.pathMap[gy][gx+1];
                 moveY = next.pathMap[gy-1][gx] - next.pathMap[gy+1][gx];
               } else {
                 moveX = targetX - e.x;
                 moveY = targetY - e.y;
               }
            }
            break;
          case AIState.SEARCH:
            if (e.lastSeenPos) {
              const dx = e.lastSeenPos.x - e.x;
              const dy = e.lastSeenPos.y - e.y;
              if (Math.hypot(dx, dy) > 20) { moveX = dx; moveY = dy; }
              else { e.rotation += 0.12; if (e.stateTimer <= 0) e.state = AIState.IDLE; }
            }
            break;
        }

        const mag = Math.sqrt(moveX * moveX + moveY * moveY);
        if (mag > 0) {
          e.x += (moveX / mag) * e.speed * e.speedVar;
          e.y += (moveY / mag) * e.speed * e.speedVar;
          e.rotation = Math.atan2(moveY, moveX);
        }

        for (const other of next.enemies) {
          if (other.id === e.id) continue;
          const dsq = Math.pow(e.x - other.x, 2) + Math.pow(e.y - other.y, 2);
          const minD = (e.radius + other.radius) * 0.95;
          if (dsq < minD * minD && dsq > 0) {
            const dist = Math.sqrt(dsq);
            const overlap = (minD - dist);
            e.x += ((e.x - other.x) / dist) * overlap * 0.55;
            e.y += ((e.y - other.y) / dist) * overlap * 0.55;
          }
        }

        const resE = resolveWallCollision(e, next.map);
        e.x = resE.x; e.y = resE.y;

        if (distToPlayer < e.radius + next.player.radius && !isPlayerInvincible) {
          next.player.hp -= e.damage;
          next.player.lastHitTime = next.gameTime;
          next.screenShake = 15;
        }

        if (e.type === EnemyType.RANGED && e.shootCooldown !== undefined) {
          e.shootCooldown -= dt;
          if (e.shootCooldown <= 0 && e.state === AIState.CHASE && distToPlayer < 480) {
            e.shootCooldown = ENEMY_STATS.RANGED.cooldown ?? 1600;
            const sa = Math.atan2(next.player.y - e.y, next.player.x - e.x);
            next.projectiles.push({ id: uuidv4(), x: e.x, y: e.y, radius: 6, vx: Math.cos(sa)*8.5, vy: Math.sin(sa)*8.5, damage: e.damage, pierce: 0, fromPlayer: false, life: 3500, color: COLORS.ENEMY_RANGED });
          }
        }

        if (e.hp <= 0) { 
          next.kills++; next.score += 250; 
          next.gems.push({ id: uuidv4(), x: e.x, y: e.y, radius: 8, color: COLORS.XP_GEM, value: 1 }); 
          return false; 
        }
        return true;
      });

      if (next.enemies.length === 0 && !next.isLevelCleared) {
        next.isLevelCleared = true;
      }

      next.projectiles = next.projectiles.filter(p => {
        p.x += p.vx; p.y += p.vy; p.life -= dt;
        const gx = Math.floor(p.x / TILE_SIZE), gy = Math.floor(p.y / TILE_SIZE);
        if (gx < 0 || gx >= MAP_SIZE || gy < 0 || gy >= MAP_SIZE || next.map[gy][gx] === 1) return false;
        if (p.fromPlayer) {
          for (const e of next.enemies) {
            if (Math.hypot(p.x - e.x, p.y - e.y) < p.radius + e.radius) {
              e.hp -= p.damage; e.state = AIState.CHASE;
              next.particles.push({ id: uuidv4(), x: e.x, y: e.y, vx: (Math.random()-0.5)*15, vy: (Math.random()-0.5)*15, life: 600, maxLife: 600, color: COLORS.ENEMY_MELEE, size: 4 });
              if (p.pierce <= 0) return false; p.pierce--;
            }
          }
        } else if (Math.hypot(p.x - next.player.x, p.y - next.player.y) < p.radius + next.player.radius && !isPlayerInvincible) {
          next.player.hp -= p.damage; next.player.lastHitTime = next.gameTime; next.screenShake = 20; return false;
        }
        return p.life > 0;
      });

      next.gems = next.gems.filter(g => {
        const d = Math.hypot(g.x - next.player.x, g.y - next.player.y);
        if (d < next.player.pickupRange) {
          const ang = Math.atan2(next.player.y - g.y, next.player.x - g.x);
          g.x += Math.cos(ang) * 20; g.y += Math.sin(ang) * 20;
        }
        if (d < next.player.radius + g.radius) {
          next.player.xp += g.value;
          if (next.player.xp >= next.player.nextXp) {
            next.player.xp -= next.player.nextXp; next.player.level++;
            next.player.nextXp = Math.floor(next.player.nextXp * 1.5 + 15);
            next.showUpgradeScreen = true;
            next.availableUpgrades = [
              { id: 'dmg', name: 'HOLLOW POINTS', description: 'Bullet Damage +50%', icon: '💀', apply: (s) => s.player.damage *= 1.5 },
              { id: 'fire', name: 'HAIR TRIGGER', description: 'Fire Rate +30%', icon: '⚡', apply: (s) => s.player.fireRate *= 0.7 },
              { id: 'multi', name: 'DOUBLE TAP', description: 'Multishot +1', icon: '🔫', apply: (s) => s.player.multishot += 1 },
              { id: 'size', name: 'FRAG-SHELLS', description: 'Bullet Radius +40%', icon: '☄️', apply: (s) => s.player.projectileSize *= 1.4 },
            ].sort(() => Math.random() - 0.5).slice(0, 3);
          }
          return false;
        }
        return true;
      });

      if (next.gameTime - next.player.lastShot > next.player.fireRate) {
        let nearest: Enemy | null = null;
        let minDist = 750;
        next.enemies.forEach(e => { if (e.state === AIState.CHASE) { const d = Math.hypot(e.x - next.player.x, e.y - next.player.y); if (d < minDist) { minDist = d; nearest = e; } } });
        if (nearest) {
          next.player.lastShot = next.gameTime;
          const angle = Math.atan2(nearest.y - next.player.y, nearest.x - next.player.x);
          for (let i = 0; i < next.player.multishot; i++) {
            const spread = (i - (next.player.multishot - 1) / 2) * 0.18;
            next.projectiles.push({
              id: uuidv4(), x: next.player.x, y: next.player.y, radius: next.player.projectileSize,
              vx: Math.cos(angle + spread) * next.player.projectileSpeed, 
              vy: Math.sin(angle + spread) * next.player.projectileSpeed,
              damage: next.player.damage, pierce: next.player.pierce, fromPlayer: true, life: 3000, color: COLORS.PROJECTILE
            });
          }
        }
      }

      next.particles = next.particles.filter(p => { p.x += p.vx; p.y += p.vy; p.life -= dt; return p.life > 0; });
      if (next.player.hp <= 0) next.isGameOver = true;
      return next;
    });

    requestRef.current = requestAnimationFrame(gameLoop);
  };

  useEffect(() => {
    requestRef.current = requestAnimationFrame(gameLoop);
    return () => cancelAnimationFrame(requestRef.current);
  }, []);

  const healthPercentage = gameState ? Math.round((gameState.player.hp / gameState.player.maxHp) * 100) : 0;

  return (
    <div className="relative w-screen h-screen bg-[#020617] text-white font-mono overflow-hidden">
      {gameState && (
        <>
          <GameCanvas gameState={gameState} />
          <Minimap gameState={gameState} />
          
          <div className="absolute top-8 left-64 pointer-events-none w-96">
            <div className="bg-slate-900/95 p-4 border-l-8 border-red-600 backdrop-blur-md mb-3 shadow-[0_0_30px_rgba(220,38,38,0.3)]">
              <div className="flex justify-between items-end mb-1">
                <span className="text-[11px] text-red-500 uppercase font-black tracking-widest">Vitality Matrix</span>
                <span className="text-[14px] text-white font-black">{healthPercentage}%</span>
              </div>
              <div className="h-3 bg-slate-800 rounded-sm overflow-hidden border border-red-900/50">
                <div className="h-full bg-gradient-to-r from-red-800 to-red-500 transition-all duration-300" style={{ width: `${healthPercentage}%` }} />
              </div>
            </div>
            <div className="bg-slate-900/95 p-4 border-l-8 border-lime-600 backdrop-blur-md shadow-[0_0_30px_rgba(132,204,22,0.2)]">
              <div className="flex justify-between items-end mb-1">
                <span className="text-[11px] text-lime-500 uppercase font-black tracking-widest">Evolution Level {gameState.player.level}</span>
                <span className="text-[10px] text-lime-300 uppercase font-black">{gameState.player.xp}/{gameState.player.nextXp} BIOMASS</span>
              </div>
              <div className="h-2.5 bg-slate-800 rounded-sm overflow-hidden border border-lime-900/50">
                <div className="h-full bg-lime-500 transition-all duration-300 shadow-[0_0_15px_#84cc16]" style={{ width: `${(gameState.player.xp / gameState.player.nextXp) * 100}%` }} />
              </div>
            </div>
          </div>

          <div className="absolute top-8 right-8 text-right pointer-events-none">
            <div className="text-8xl font-black italic tracking-tighter drop-shadow-[0_0_20px_rgba(239,68,68,0.5)] text-white">{gameState.score.toLocaleString()}</div>
            <div className="flex flex-col gap-1 mt-6">
               <div className="text-3xl font-black text-red-500 flex items-center justify-end gap-3">
                 <span className="text-xs uppercase opacity-70 tracking-widest">Z-SLAUGHTERED:</span> {gameState.kills}
               </div>
               <div className="text-xl font-bold text-slate-400 flex items-center justify-end gap-2">
                 <span className="text-xs uppercase opacity-50">FLOOR:</span> {gameState.levelCount}
               </div>
            </div>
          </div>

          {gameState.isNearShop && !gameState.showShopScreen && (
            <div className="absolute bottom-32 left-1/2 -translate-x-1/2 text-center animate-pulse">
              <div className="bg-red-600 text-white px-10 py-5 font-black text-3xl shadow-[0_0_50px_rgba(220,38,38,0.7)] skew-x-[-15deg] border-4 border-white">
                PRESS [E] ACCESS CACHE
              </div>
            </div>
          )}

          {gameState.showUpgradeScreen && (
            <UIOverlay>
              <div className="bg-slate-950 border-8 border-red-600 p-12 max-w-5xl w-full shadow-[0_0_120px_rgba(220,38,38,0.4)]">
                <h2 className="text-7xl font-black italic uppercase text-center mb-16 text-red-500 tracking-tighter">Evolution Mutator</h2>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
                  {gameState.availableUpgrades.map(u => (
                    <button key={u.id} onClick={() => setGameState(p => { if(!p) return null; const n={...p}; u.apply(n); n.showUpgradeScreen=false; return n; })} className="group p-10 bg-slate-900 border-4 border-white/5 hover:border-red-600 hover:bg-red-900/20 transition-all text-center flex flex-col items-center gap-6">
                      <div className="text-8xl group-hover:scale-110 transition-transform">{u.icon}</div>
                      <div className="font-black uppercase text-2xl text-red-400">{u.name}</div>
                      <div className="text-sm text-slate-400 font-bold">{u.description}</div>
                    </button>
                  ))}
                </div>
              </div>
            </UIOverlay>
          )}

          {gameState.showShopScreen && (
            <UIOverlay>
              <div className="bg-slate-950 border-8 border-amber-600 p-12 max-w-4xl w-full shadow-[0_0_100px_rgba(245,158,11,0.3)]">
                <div className="flex justify-between items-center mb-10">
                  <h2 className="text-7xl font-black italic uppercase text-amber-500 tracking-tighter">Supply Cache</h2>
                  <div className="text-3xl font-black bg-red-600 text-white px-6 py-2 skew-x-[-10deg]">SLAUGHTERED: {gameState.kills}</div>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-10">
                  {gameState.availableShopItems.map(u => (
                    <button 
                      key={u.id} 
                      disabled={gameState.kills < (u.cost || 0)}
                      onClick={() => setGameState(p => { 
                        if(!p || p.kills < (u.cost || 0)) return p; 
                        const n={...p}; u.apply(n); n.kills -= (u.cost || 0); return n; 
                      })} 
                      className={`p-6 border-4 transition-all text-left flex items-center gap-6 ${gameState.kills >= (u.cost || 0) ? 'bg-slate-900 border-amber-500/40 hover:bg-amber-500/20' : 'bg-slate-900/50 border-white/5 opacity-40 grayscale'}`}
                    >
                      <div className="text-6xl">{u.icon}</div>
                      <div className="flex-1">
                        <div className="font-black uppercase text-2xl text-amber-400">{u.name}</div>
                        <div className="text-xs text-slate-300 font-bold">{u.description}</div>
                      </div>
                      <div className="text-2xl font-black text-amber-500">{u.cost} Z-HEADS</div>
                    </button>
                  ))}
                </div>
                <button onClick={() => setGameState(p => p ? {...p, showShopScreen: false} : null)} className="w-full py-6 bg-slate-800 hover:bg-white hover:text-black transition-all text-white font-black uppercase tracking-widest text-2xl">Exit Cache</button>
              </div>
            </UIOverlay>
          )}

          {gameState.isLevelCleared && (
            <UIOverlay>
              <div className="bg-slate-950 p-12 text-center border-4 border-red-600 shadow-[0_0_80px_rgba(220,38,38,0.4)] max-w-2xl w-full">
                <h1 className="text-5xl font-black italic uppercase mb-6 text-white animate-pulse tracking-tighter">Sector Sanitized</h1>
                <div className="grid grid-cols-2 gap-4 mb-10 text-left bg-slate-900/50 p-6 border border-white/10">
                   <div>
                     <div className="text-[10px] text-slate-500 uppercase">Sector Index</div>
                     <div className="text-2xl font-black text-red-500">{gameState.levelCount}</div>
                   </div>
                   <div>
                     <div className="text-[10px] text-slate-500 uppercase">Current Score</div>
                     <div className="text-2xl font-black text-white">{gameState.score.toLocaleString()}</div>
                   </div>
                </div>
                <button 
                  onClick={() => initGame(gameState.levelCount + 1, gameState)} 
                  className="w-full py-6 bg-red-600 text-white font-black text-2xl hover:bg-white hover:text-black transition-all uppercase italic tracking-tighter shadow-[0_0_30px_#dc2626]"
                >
                  Enter Next Sector
                </button>
              </div>
            </UIOverlay>
          )}

          {gameState.isGameOver && (
            <UIOverlay>
              <div className="bg-slate-950 p-12 text-center border-4 border-red-900 shadow-[0_0_80px_rgba(153,27,27,0.6)] max-w-2xl w-full">
                <h1 className="text-5xl font-black italic tracking-tighter uppercase mb-6 text-red-600">Bio-Hazard Failure</h1>
                <div className="text-xl font-bold text-slate-400 mb-10">YOU WERE CONSUMED IN SECTOR {gameState.levelCount}</div>
                <div className="bg-slate-900/50 p-6 border border-white/10 mb-10 text-center">
                   <div className="text-[10px] text-slate-500 uppercase mb-1">Final Score</div>
                   <div className="text-4xl font-black text-white">{gameState.score.toLocaleString()}</div>
                </div>
                <button 
                  onClick={() => initGame()} 
                  className="w-full py-6 bg-red-600 text-white font-black text-2xl hover:bg-white hover:text-black transition-all uppercase tracking-tighter shadow-[0_0_30px_#dc2626]"
                >
                  Re-Initiate Protocol
                </button>
              </div>
            </UIOverlay>
          )}
        </>
      )}
    </div>
  );
};

export default App;