import React, { useRef, useEffect } from 'react';
import { GameState, AIState } from '../types';
import { TILE_SIZE, COLORS, MAP_SIZE } from '../constants';

interface MinimapProps {
  gameState: GameState;
}

const Minimap: React.FC<MinimapProps> = ({ gameState }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const size = 180; 

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = 'rgba(2, 6, 23, 0.85)';
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = 'rgba(0, 242, 255, 0.2)';
    ctx.strokeRect(0, 0, size, size);

    const scale = size / MAP_SIZE;

    ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
    gameState.map.forEach((row, gy) => {
      row.forEach((cell, gx) => {
        if (cell === 1) {
          ctx.fillRect(gx * scale, gy * scale, Math.ceil(scale), Math.ceil(scale));
        }
      });
    });

    if (gameState.shopPos) {
      const sx = (gameState.shopPos.x / TILE_SIZE) * scale;
      const sy = (gameState.shopPos.y / TILE_SIZE) * scale;
      const sPulse = Math.sin(gameState.gameTime / 150) * 1.5 + 2.5;
      ctx.fillStyle = COLORS.SHOP;
      ctx.beginPath();
      ctx.arc(sx, sy, sPulse, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = `rgba(251, 191, 36, 0.4)`;
      ctx.beginPath();
      ctx.arc(sx, sy, sPulse + 2, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.fillStyle = COLORS.ENEMY_MELEE;
    gameState.enemies.forEach(e => {
        const isTriggered = e.state === AIState.CHASE || e.state === AIState.SEARCH;
        if (isTriggered) {
            const ex = (e.x / TILE_SIZE) * scale;
            const ey = (e.y / TILE_SIZE) * scale;
            ctx.fillRect(ex, ey, 1, 1);
        }
    });

    const px = (gameState.player.x / TILE_SIZE) * scale;
    const py = (gameState.player.y / TILE_SIZE) * scale;
    ctx.fillStyle = COLORS.PLAYER;
    ctx.shadowBlur = 5;
    ctx.shadowColor = COLORS.PLAYER;
    ctx.beginPath();
    ctx.arc(px, py, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;

  }, [gameState]);

  return (
    <div className="absolute top-8 left-8 border-4 border-white/10 shadow-[0_0_30px_rgba(0,0,0,0.5)] overflow-hidden backdrop-blur-md">
      <canvas ref={canvasRef} width={size} height={size} />
      <div className="bg-slate-900/90 text-[8px] font-black py-0.5 text-center uppercase tracking-tighter text-cyan-500 border-t border-white/10">
        Nav-Sat Active
      </div>
    </div>
  );
};

export default Minimap;