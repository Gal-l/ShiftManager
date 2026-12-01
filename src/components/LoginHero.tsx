import { useEffect, useRef } from 'react';

/**
 * Animated PickoShifts logo for the login page.
 * The logo is split into layers (public/login/*.png) so each part moves on its own:
 * the tile pops in, the gripper arch comes down, the box is lifted into place, the frog
 * peeks up from behind it and blinks. Afterwards it idles with a gentle "pick" loop.
 */
export function AnimatedLogo() {
  return (
    <div className="logo-anim" aria-label="PickoShifts logo" role="img">
      <div className="la-glow" />
      <div className="la-ring" />
      <div className="la-ring la-ring-2" />
      <div className="la-float">
        <div className="la-tile">
          <img src="/login/tile.png" alt="" draggable={false} />
          <div className="la-shine" />
        </div>
        <div className="la-layer la-arch-move">
          <img className="la-arch" src="/login/arch.png" alt="" draggable={false} />
        </div>
        <div className="la-layer la-cargo">
          <div className="la-frog-clip">
            <div className="la-frog">
              <img src="/login/frog.png" alt="" draggable={false} />
              <span className="la-lid la-lid-left" />
              <span className="la-lid la-lid-right" />
            </div>
          </div>
          <img className="la-box" src="/login/box.png" alt="" draggable={false} />
        </div>
      </div>
    </div>
  );
}

/** Slowly drifting hexagon outlines behind the login card. */
export function HexField() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const colors = ['99, 102, 241', '139, 92, 246', '217, 70, 239', '11, 134, 232', '34, 197, 94'];
    let width = 0;
    let height = 0;
    let raf = 0;

    type Hex = { x: number; y: number; r: number; speed: number; rot: number; spin: number; color: string; alpha: number };
    let hexes: Hex[] = [];

    const makeHex = (anywhere: boolean): Hex => ({
      x: Math.random() * width,
      y: anywhere ? Math.random() * height : height + 60,
      r: 10 + Math.random() * 34,
      speed: 0.12 + Math.random() * 0.35,
      rot: Math.random() * Math.PI,
      spin: (Math.random() - 0.5) * 0.004,
      color: colors[Math.floor(Math.random() * colors.length)],
      alpha: 0.08 + Math.random() * 0.22,
    });

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const count = Math.round(Math.min(38, (width * height) / 26000));
      hexes = Array.from({ length: count }, () => makeHex(true));
    };

    const drawHex = (h: Hex) => {
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = h.rot + (Math.PI / 3) * i;
        const px = h.x + h.r * Math.cos(a);
        const py = h.y + h.r * Math.sin(a);
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.strokeStyle = `rgba(${h.color}, ${h.alpha})`;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    };

    const frame = () => {
      ctx.clearRect(0, 0, width, height);
      hexes.forEach((h, i) => {
        if (!reduceMotion) {
          h.y -= h.speed;
          h.rot += h.spin;
          if (h.y < -60) hexes[i] = makeHex(false);
        }
        drawHex(h);
      });
      if (!reduceMotion) raf = requestAnimationFrame(frame);
    };

    const onVisibility = () => {
      cancelAnimationFrame(raf);
      if (!document.hidden) raf = requestAnimationFrame(frame);
    };

    const onResize = () => {
      resize();
      if (reduceMotion) frame(); // static mode: redraw once after the canvas is cleared
    };

    resize();
    raf = requestAnimationFrame(frame);
    window.addEventListener('resize', onResize);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResize);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  return <canvas ref={canvasRef} className="hex-field" aria-hidden="true" />;
}
