// Display only: the server decides when a hold has expired.
(() => {
  const el = document.querySelector('[data-deadline]');
  if (!el) return;
  const end = Date.parse(el.dataset.deadline);
  const pad = (n) => String(n).padStart(2, '0');
  const tick = () => {
    const s = Math.max(0, Math.floor((end - Date.now()) / 1000));
    const h = Math.floor(s / 3600);
    el.textContent = `${h ? `${h} h ` : ''}${pad(Math.floor(s / 60) % 60)} min ${pad(s % 60)} s left`;
    if (s === 0) {
      clearInterval(timer);
      window.location.reload();
    }
  };
  const timer = setInterval(tick, 1000);
  if (end > Date.now()) tick();
  else clearInterval(timer);
})();
