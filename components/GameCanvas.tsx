import React, { useRef, useEffect } from 'react';
import { GameState, AIState } from '../types';
import { TILE_SIZE, COLORS, MAP_SIZE, ALERT_BROADCAST_RADIUS } from '../constants';

interface GameCanvasProps {
  gameState: GameState;
}

const GameCanvas: React.FC<GameCanvasProps> = ({ gameState }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const render = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      canvas.width = w;
      canvas.height = h;

      ctx.save();
      const camX = w / 2 - gameState.camera.x;
      const camY = h / 2 - gameState.camera.y;
      
      if (gameState.screenShake > 0) {
        ctx.translate((Math.random()-0.5)*gameState.screenShake, (Math.random()-0.5)*gameState.screenShake);
      }
      ctx.translate(camX, camY);

      // Floor
      ctx.fillStyle = COLORS.FLOOR;
      ctx.fillRect(0, 0, MAP_SIZE * TILE_SIZE, MAP_SIZE * TILE_SIZE);
      ctx.strokeStyle = COLORS.FLOOR_GRID;
      ctx.lineWidth = 1;
      for (let x = 0; x <= MAP_SIZE; x++) { ctx.beginPath(); ctx.moveTo(x * TILE_SIZE, 0); ctx.lineTo(x * TILE_SIZE, MAP_SIZE * TILE_SIZE); ctx.stroke(); }
      for (let y = 0; y <= MAP_SIZE; y++) { ctx.beginPath(); ctx.moveTo(0, y * TILE_SIZE); ctx.lineTo(MAP_SIZE * TILE_SIZE, y * TILE_SIZE); ctx.stroke(); }

      // Walls
      gameState.map.forEach((row, gy) => {
        row.forEach((cell, gx) => {
          if (cell === 1) {
            const x = gx * TILE_SIZE; const y = gy * TILE_SIZE;
            ctx.fillStyle = COLORS.WALL;
            ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE);
            ctx.strokeStyle = COLORS.WALL_BORDER;
            ctx.lineWidth = 2;
            ctx.strokeRect(x + 2, y + 2, TILE_SIZE - 4, TILE_SIZE - 4);
          }
        });
      });

      // Supply Cache (Shop)
      if (gameState.shopPos) {
        const { x, y } = gameState.shopPos;
        const pulse = Math.sin(gameState.gameTime / 200) * 0.3 + 0.7;
        const grad = ctx.createRadialGradient(x, y, 0, x, y, 140);
        grad.addColorStop(0, `rgba(245, 158, 11, ${0.4 * pulse})`);
        grad.addColorStop(1, 'transparent');
        ctx.fillStyle = grad;
        ctx.beginPath(); ctx.arc(x, y, 140, 0, Math.PI * 2); ctx.fill();

        ctx.fillStyle = '#0f172a';
        ctx.fillRect(x - 25, y - 50, 50, 70);
        ctx.strokeStyle = COLORS.SHOP;
        ctx.lineWidth = 5;
        ctx.strokeRect(x - 25, y - 50, 50, 70);

        ctx.shadowBlur = 20;
        ctx.fillStyle = COLORS.SHOP;
        ctx.font = 'black 22px monospace';
        ctx.textAlign = 'center';
        ctx.fillText('CACHE', x, y - 80 + Math.sin(gameState.gameTime / 300) * 5);
        ctx.shadowBlur = 0;
      }

      // Horde Alert Ring
      gameState.enemies.forEach(e => {
        if (e.lastAlertTime > 0 && gameState.gameTime - e.lastAlertTime < 700) {
          const t = (gameState.gameTime - e.lastAlertTime) / 700;
          ctx.beginPath();
          ctx.arc(e.x, e.y, ALERT_BROADCAST_RADIUS * t, 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(239, 68, 68, ${1 - t})`;
          ctx.lineWidth = 3;
          ctx.stroke();
        }
      });

      // Bio-XP Gems
      gameState.gems.forEach(g => {
        ctx.fillStyle = g.color; ctx.shadowBlur = 15; ctx.shadowColor = g.color;
        ctx.beginPath(); ctx.arc(g.x, g.y, g.radius, 0, Math.PI * 2); ctx.fill();
        ctx.shadowBlur = 0;
      });

      // Zombies
      gameState.enemies.forEach(e => {
        const isTriggered = e.state === AIState.CHASE || e.state === AIState.SEARCH;
        ctx.save();
        ctx.translate(e.x, e.y);
        ctx.rotate(e.rotation);
        
        if (isTriggered) { ctx.shadowBlur = 25; ctx.shadowColor = e.color; }
        ctx.fillStyle = isTriggered ? e.color : '#334155';
        ctx.beginPath(); ctx.arc(0, 0, e.radius, 0, Math.PI * 2); ctx.fill();
        
        ctx.fillStyle = isTriggered ? '#facc15' : '#475569';
        ctx.beginPath(); ctx.arc(e.radius * 0.55, -e.radius * 0.35, e.radius * 0.3, 0, Math.PI * 2); 
        ctx.arc(e.radius * 0.55, e.radius * 0.35, e.radius * 0.3, 0, Math.PI * 2); ctx.fill();
        ctx.restore();

        if (isTriggered) {
           const hpPercent = e.hp / e.maxHp;
           ctx.fillStyle = '#000'; ctx.fillRect(e.x - 20, e.y - e.radius - 15, 40, 6);
           ctx.fillStyle = '#ef4444'; ctx.fillRect(e.x - 20, e.y - e.radius - 15, 40 * hpPercent, 6);
        }
      });

      // Munition Projectiles
      gameState.projectiles.forEach(p => {
        ctx.fillStyle = p.color; ctx.shadowBlur = 20; ctx.shadowColor = p.color;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2); ctx.fill();
        ctx.shadowBlur = 0;
      });

      // Blood/Sparks Particles
      gameState.particles.forEach(p => {
        ctx.globalAlpha = p.life / p.maxLife; ctx.fillStyle = p.color;
        ctx.fillRect(p.x - p.size/2, p.y - p.size/2, p.size, p.size);
        ctx.globalAlpha = 1.0;
      });

      // Survivor (Player)
      const { player } = gameState;
      const isInvincible = gameState.gameTime - player.lastHitTime < player.iFrameDuration;
      const flash = isInvincible && Math.floor(gameState.gameTime / 100) % 2 === 0;
      if (!flash) {
        ctx.fillStyle = COLORS.PLAYER; ctx.shadowBlur = 40; ctx.shadowColor = COLORS.PLAYER_GLOW;
        ctx.beginPath(); ctx.arc(player.x, player.y, player.radius, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#000'; ctx.beginPath(); ctx.arc(player.x, player.y, player.radius * 0.3, 0, Math.PI * 2); ctx.fill();
      } else {
        ctx.fillStyle = 'rgba(239, 68, 68, 0.6)';
        ctx.beginPath(); ctx.arc(player.x, player.y, player.radius, 0, Math.PI * 2); ctx.fill();
      }
      ctx.shadowBlur = 0;
      ctx.restore();

      // Gritty Vignette
      const vGrad = ctx.createRadialGradient(w/2, h/2, 50, w/2, h/2, 1100);
      vGrad.addColorStop(0, 'transparent'); vGrad.addColorStop(1, 'rgba(0,0,0,0.95)');
      ctx.fillStyle = vGrad; ctx.fillRect(0, 0, w, h);
    };

    render();
  }, [gameState]);

  return <canvas ref={canvasRef} className="absolute inset-0 z-0" />;
};

export default GameCanvas;