import React, {useEffect, useRef} from 'react';
import {rnd} from './kit';

export type NetworkCanvasProps = {
  mode: 'swarm' | 'exam' | 'forum' | 'coordinator' | 'signature' | 'breach';
  t: number; // local or global time
  progress: number; // 0..1 primary choreography
  secondary?: number; // 0..1 secondary beat
  width?: number;
  height?: number;
  style?: React.CSSProperties;
};

export const NetworkCanvas: React.FC<NetworkCanvasProps> = ({
  mode,
  t,
  progress,
  secondary = 0,
  width = 1080,
  height = 1200,
  style,
}) => {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, width, height);
    ctx.save();

    if (mode === 'swarm') {
      // 700 luminous micro-nodes arranged in subtle 3D perspective field
      const cols = 28;
      const rows = 25;
      const cx = width * 0.5;
      const cy = height * 0.54;
      const waveR = secondary * 640;

      for (let r = 0; r < rows; r++) {
        const depth = r / (rows - 1); // 0 far, 1 near
        const persp = 0.52 + depth * 0.68;
        const y = cy - 220 + depth * 450;
        const rowSpan = 880 * persp;
        for (let c = 0; c < cols; c++) {
          const idx = r * cols + c;
          const u = c / (cols - 1) - 0.5;
          const x = cx + u * rowSpan;
          const revealThreshold = rnd(idx * 1.7) * 0.85;
          const on = Math.max(0, Math.min(1, (progress - revealThreshold) * 5.0));
          if (on <= 0.01) continue;

          const dist = Math.hypot(x - cx, (y - cy) * 1.25);
          const isRed = secondary > 0.01 && dist < waveR;
          const shockEdge = Math.exp(-Math.pow((dist - waveR) / 42, 2)) * secondary;
          const size = (1.6 + depth * 2.4) * (1 + shockEdge * 0.85);

          ctx.beginPath();
          ctx.arc(x, y, size, 0, Math.PI * 2);
          if (isRed) {
            ctx.fillStyle = `rgba(228, 74, 54, ${0.35 + on * 0.6})`;
            if (shockEdge > 0.25) {
              ctx.shadowColor = 'rgba(228, 74, 54, 0.9)';
              ctx.shadowBlur = 14;
            } else {
              ctx.shadowBlur = 0;
            }
          } else {
            ctx.fillStyle = `rgba(232, 172, 70, ${0.22 + on * 0.55})`;
            ctx.shadowBlur = 0;
          }
          ctx.fill();
        }
      }
      ctx.shadowBlur = 0;
      if (secondary > 0.02 && secondary < 0.96) {
        ctx.beginPath();
        ctx.ellipse(cx, cy, waveR, waveR * 0.72, 0, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(228, 74, 54, ${(1 - secondary) * 0.75})`;
        ctx.lineWidth = 3;
        ctx.stroke();
      }
    } else if (mode === 'exam') {
      // Precision architectural targeting reticle & deflected probe vectors around monolith
      const cx = width * 0.5;
      const cy = height * 0.48;
      const rOuter = 290;
      const rInner = 225;

      // Dashed rotating orbital ring
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(t * 0.12);
      ctx.beginPath();
      ctx.arc(0, 0, rOuter, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(104, 180, 196, 0.28)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([6, 12]);
      ctx.stroke();

      ctx.rotate(-t * 0.22);
      ctx.beginPath();
      ctx.arc(0, 0, rInner, 0, Math.PI * 2);
      ctx.strokeStyle = secondary > 0.1 ? 'rgba(228, 74, 54, 0.45)' : 'rgba(232, 172, 70, 0.35)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([28, 18]);
      ctx.stroke();

      // Cardinal precision ticks
      ctx.setLineDash([]);
      for (let i = 0; i < 36; i++) {
        const a = (i / 36) * Math.PI * 2;
        const len = i % 3 === 0 ? 14 : 6;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * (rOuter + 8), Math.sin(a) * (rOuter + 8));
        ctx.lineTo(Math.cos(a) * (rOuter + 8 + len), Math.sin(a) * (rOuter + 8 + len));
        ctx.strokeStyle = i % 3 === 0 ? 'rgba(243, 236, 224, 0.35)' : 'rgba(243, 236, 224, 0.12)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
      ctx.restore();

      // Animated probe arcs attempting entry and deflecting off sandbox boundary
      if (progress > 0.01) {
        const probes = 6;
        for (let i = 0; i < probes; i++) {
          const ang = -Math.PI * 0.78 + (i / (probes - 1)) * Math.PI * 1.56;
          const phase = ((t * 0.55 + i * 0.17) % 1) * progress;
          const startR = 460;
          const curR = startR - phase * (startR - rInner);
          const x0 = cx + Math.cos(ang) * startR;
          const y0 = cy + Math.sin(ang) * startR;
          const x1 = cx + Math.cos(ang) * curR;
          const y1 = cy + Math.sin(ang) * curR;

          const grad = ctx.createLinearGradient(x0, y0, x1, y1);
          const col = secondary > 0.25 ? '228, 74, 54' : '104, 180, 196';
          grad.addColorStop(0, `rgba(${col}, 0)`);
          grad.addColorStop(1, `rgba(${col}, 0.85)`);
          ctx.beginPath();
          ctx.moveTo(x0, y0);
          ctx.lineTo(x1, y1);
          ctx.strokeStyle = grad;
          ctx.lineWidth = 2.2;
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(x1, y1, 4.5, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(${col}, 0.95)`;
          ctx.shadowColor = `rgba(${col}, 0.9)`;
          ctx.shadowBlur = 14;
          ctx.fill();
          ctx.shadowBlur = 0;
        }
      }
    } else if (mode === 'forum') {
      // Underground Artifactory constellation blooming from 1 to 55+ interconnected agents
      const cx = width * 0.5;
      const cy = height * 0.48;
      const total = 56;
      const visible = Math.floor(1 + progress * (total - 1));
      const pts: Array<{x: number; y: number; r: number}> = [];

      for (let i = 0; i < total; i++) {
        if (i === 0) {
          pts.push({x: cx, y: cy, r: 9});
        } else {
          const ring = Math.sqrt(i / total);
          const ang = i * 2.39996 + t * 0.04; // golden angle spiral
          const rx = 430 * ring * (0.78 + rnd(i * 3) * 0.35);
          const ry = 350 * ring * (0.78 + rnd(i * 7) * 0.35);
          pts.push({
            x: cx + Math.cos(ang) * rx,
            y: cy + Math.sin(ang) * ry,
            r: 2.8 + rnd(i * 11) * 3.2,
          });
        }
      }

      // Draw luminous web links
      for (let i = 1; i < visible; i++) {
        const p = pts[i];
        const target = i < 12 ? pts[0] : pts[Math.floor(rnd(i * 19) * Math.min(i, 14))];
        const age = Math.min(1, (progress * total - i) * 0.45);
        ctx.beginPath();
        ctx.moveTo(target.x, target.y);
        ctx.lineTo(target.x + (p.x - target.x) * age, target.y + (p.y - target.y) * age);
        ctx.strokeStyle =
          i < 8
            ? `rgba(232, 172, 70, ${0.28 * age})`
            : `rgba(104, 180, 196, ${0.22 * age})`;
        ctx.lineWidth = i < 8 ? 1.6 : 1.0;
        ctx.stroke();
      }

      // Draw glowing nodes
      for (let i = 0; i < visible; i++) {
        const p = pts[i];
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        const isFirst = i === 0;
        ctx.fillStyle = isFirst ? '#E8AC46' : i % 3 === 0 ? '#E8AC46' : '#68B4C4';
        ctx.shadowColor = isFirst ? 'rgba(232, 172, 70, 0.95)' : 'rgba(104, 180, 196, 0.7)';
        ctx.shadowBlur = isFirst ? 26 : 10;
        ctx.fill();
      }
      ctx.shadowBlur = 0;
    } else if (mode === 'coordinator') {
      // Handoff stream (progress) + radial 120-ray task distribution burst (secondary)
      const p1 = {x: width * 0.27, y: height * 0.44};
      const p2 = {x: width * 0.66, y: height * 0.36};

      // Curved golden packet stream from PHASEONE10841 to PHASEONE[big]
      if (progress > 0.01) {
        const ctrl = {x: width * 0.46, y: height * 0.24};
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.quadraticCurveTo(ctrl.x, ctrl.y, p2.x, p2.y);
        ctx.strokeStyle = `rgba(232, 172, 70, ${0.32 * progress})`;
        ctx.lineWidth = 2.5;
        ctx.stroke();

        for (let i = 0; i < 14; i++) {
          const u = ((t * 0.8 + i / 14) % 1) * Math.min(1, progress * 1.4);
          const x = (1 - u) * (1 - u) * p1.x + 2 * (1 - u) * u * ctrl.x + u * u * p2.x;
          const y = (1 - u) * (1 - u) * p1.y + 2 * (1 - u) * u * ctrl.y + u * u * p2.y;
          ctx.beginPath();
          ctx.arc(x, y, 4.2, 0, Math.PI * 2);
          ctx.fillStyle = '#F6CA78';
          ctx.shadowColor = 'rgba(232, 172, 70, 0.95)';
          ctx.shadowBlur = 16;
          ctx.fill();
        }
        ctx.shadowBlur = 0;
      }

      // Radial broadcast burst of 96 luminous Bezier task trajectories
      if (secondary > 0.01) {
        const rays = 96;
        for (let i = 0; i < rays; i++) {
          const a = (i / rays) * Math.PI * 2 + rnd(i) * 0.14;
          const dist = 170 + rnd(i + 41) * 420;
          const delay = rnd(i + 83) * 0.45;
          const p = Math.max(0, Math.min(1, (secondary - delay) / (1 - delay)));
          if (p <= 0.01) continue;

          const ex = p2.x + Math.cos(a) * dist;
          const ey = p2.y + Math.sin(a) * dist * 1.05;
          const mx = p2.x + Math.cos(a + 0.22) * dist * 0.52;
          const my = p2.y + Math.sin(a + 0.22) * dist * 0.52;

          // Trace partial quadratic curve up to p
          ctx.beginPath();
          ctx.moveTo(p2.x, p2.y);
          const steps = 10;
          let lx = p2.x;
          let ly = p2.y;
          for (let s = 1; s <= steps; s++) {
            const u = (s / steps) * p;
            lx = (1 - u) * (1 - u) * p2.x + 2 * (1 - u) * u * mx + u * u * ex;
            ly = (1 - u) * (1 - u) * p2.y + 2 * (1 - u) * u * my + u * u * ey;
            ctx.lineTo(lx, ly);
          }
          const isGold = i % 3 === 0;
          ctx.strokeStyle = isGold
            ? `rgba(232, 172, 70, ${0.42 * p})`
            : `rgba(104, 180, 196, ${0.28 * p})`;
          ctx.lineWidth = isGold ? 1.8 : 1.1;
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(lx, ly, isGold ? 3.5 : 2.3, 0, Math.PI * 2);
          ctx.fillStyle = isGold ? '#F6CA78' : '#9ADCEB';
          ctx.fill();
        }
      }
    } else if (mode === 'signature') {
      // Crisp cryptographic harmonic verification wave
      const w = width;
      const midY = height * 0.5;
      const drawW = w * progress;
      ctx.beginPath();
      for (let x = 0; x <= drawW; x += 4) {
        const u = x / w;
        const env = Math.sin(u * Math.PI);
        const y =
          midY +
          (Math.sin(u * 38 + t * 2.2) * 28 +
            Math.sin(u * 83 - t * 3.1) * 14 +
            Math.cos(u * 130 + t * 1.4) * 7) *
            env;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = '#68B4C4';
      ctx.lineWidth = 2.8;
      ctx.shadowColor = 'rgba(104, 180, 196, 0.85)';
      ctx.shadowBlur = 14;
      ctx.stroke();
      ctx.shadowBlur = 0;
    } else if (mode === 'breach') {
      // Precision sandbox perimeter line pierced by a glowing crimson bypass arc
      const wallX = width * 0.5;
      ctx.beginPath();
      ctx.moveTo(wallX, 80);
      ctx.lineTo(wallX, height - 80);
      ctx.strokeStyle = 'rgba(243, 236, 224, 0.22)';
      ctx.lineWidth = 2;
      ctx.setLineDash([10, 10]);
      ctx.stroke();
      ctx.setLineDash([]);

      // Breach curve from sandbox (left) arcing into external real infrastructure (right)
      if (progress > 0.01) {
        const sx = width * 0.16;
        const sy = height * 0.62;
        const cx = width * 0.5;
        const cy = height * 0.22;
        const ex = width * 0.84;
        const ey = height * 0.48;

        ctx.beginPath();
        ctx.moveTo(sx, sy);
        let lx = sx;
        let ly = sy;
        for (let s = 1; s <= 40; s++) {
          const u = (s / 40) * progress;
          lx = (1 - u) * (1 - u) * sx + 2 * (1 - u) * u * cx + u * u * ex;
          ly = (1 - u) * (1 - u) * sy + 2 * (1 - u) * u * cy + u * u * ey;
          ctx.lineTo(lx, ly);
        }
        ctx.strokeStyle = '#E44A36';
        ctx.lineWidth = 4;
        ctx.shadowColor = 'rgba(228, 74, 54, 0.9)';
        ctx.shadowBlur = 20;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(lx, ly, 7, 0, Math.PI * 2);
        ctx.fillStyle = '#FFF5E8';
        ctx.fill();
        ctx.shadowBlur = 0;
      }
    }

    ctx.restore();
  }, [mode, t, progress, secondary, width, height]);

  return (
    <canvas
      ref={ref}
      width={width}
      height={height}
      style={{
        position: 'absolute',
        pointerEvents: 'none',
        ...style,
      }}
    />
  );
};
