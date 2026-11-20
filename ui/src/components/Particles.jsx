import { useEffect, useRef } from 'react';

// Subtle animated background particles (canvas, pointer-events none).
export default function Particles() {
  const ref = useRef(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas.getContext('2d');
    const colors = ['34,211,238', '59,130,246', '168,85,247']; // cyan, blue, purple
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let w = 0;
    let h = 0;
    let raf;
    let dots = [];

    const resize = () => {
      w = canvas.width = window.innerWidth;
      h = canvas.height = window.innerHeight;
      if (reduceMotion && dots.length) draw();
    };

    const draw = () => {
      ctx.clearRect(0, 0, w, h);
      for (const dot of dots) {
        if (!reduceMotion) {
          dot.x += dot.vx;
          dot.y += dot.vy;
          if (dot.x < 0 || dot.x > w) dot.vx *= -1;
          if (dot.y < 0 || dot.y > h) dot.vy *= -1;
        }
        ctx.beginPath();
        ctx.arc(dot.x, dot.y, dot.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${dot.c},0.55)`;
        ctx.fill();
      }
      // Faint links between nearby dots.
      for (let firstIndex = 0; firstIndex < dots.length; firstIndex++) {
        for (let secondIndex = firstIndex + 1; secondIndex < dots.length; secondIndex++) {
          const first = dots[firstIndex];
          const second = dots[secondIndex];
          const dx = first.x - second.x;
          const dy = first.y - second.y;
          const distanceSquared = dx * dx + dy * dy;
          if (distanceSquared < 14400) {
            const distance = Math.sqrt(distanceSquared);
            ctx.strokeStyle = `rgba(34,211,238,${0.08 * (1 - distance / 120)})`;
            ctx.beginPath();
            ctx.moveTo(first.x, first.y);
            ctx.lineTo(second.x, second.y);
            ctx.stroke();
          }
        }
      }
      if (!reduceMotion && !document.hidden) raf = requestAnimationFrame(draw);
    };

    resize();
    const count = Math.min(40, Math.floor((w * h) / 30000));
    dots = Array.from({ length: count }, () => ({
      x: Math.random() * w,
      y: Math.random() * h,
      r: Math.random() * 1.6 + 0.4,
      vx: (Math.random() - 0.5) * 0.25,
      vy: (Math.random() - 0.5) * 0.25,
      c: colors[Math.floor(Math.random() * colors.length)],
    }));

    const onVisibilityChange = () => {
      if (document.hidden) cancelAnimationFrame(raf);
      else if (!reduceMotion) draw();
    };

    window.addEventListener('resize', resize);
    document.addEventListener('visibilitychange', onVisibilityChange);
    draw();

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, []);

  return <canvas ref={ref} className="mk-particles" aria-hidden="true" />;
}
