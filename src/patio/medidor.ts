// Solo en la compilación de pruebas (astro build --mode pruebas): deja el patio a mano de las herramientas
// y, con ?medir en la dirección, enseña en pantalla cómo va en ese dispositivo.
export function medidor(partes: { renderer: { getPixelRatio(): number }; vigia: { nivel: number }; ms: number } & Record<string, unknown>) {
  const fps = { n: 0 };
  Object.assign(window, { __patio: { ...partes, fps } });
  if (new URLSearchParams(location.search).has('medir')) {
    document.getElementById('medidor')?.remove();
    const caja = Object.assign(document.createElement('output'), { id: 'medidor' });
    caja.style.cssText = 'position:fixed;left:50%;top:max(64px,env(safe-area-inset-top));transform:translateX(-50%);z-index:9;padding:6px 10px;background:#000c;color:#fff;font:600 13px/1.3 system-ui;white-space:nowrap;pointer-events:none';
    document.body.append(caja);
    let n = 0;
    let t = performance.now();
    let peor = 0;
    setInterval(() => {
      const ahora = performance.now();
      const v = ((fps.n - n) / (ahora - t)) * 1000;
      n = fps.n;
      t = ahora;
      caja.textContent = `${v.toFixed(0)} fps · nivel ${partes.vigia.nivel} · x${partes.renderer.getPixelRatio().toFixed(2)} · prueba ${partes.ms.toFixed(1)} ms · peor ${peor.toFixed(0)} ms`;
      peor = 0;
    }, 1000);
    let antes = 0;
    requestAnimationFrame(function mirar(a) {
      if (antes) peor = Math.max(peor, a - antes);
      antes = a;
      requestAnimationFrame(mirar);
    });
  }
  return () => void fps.n++;
}
