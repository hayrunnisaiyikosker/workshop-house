// Updates results as filters change; without JS the form still submits normally.
(() => {
  const form = document.querySelector('[data-session-filters]');
  if (!form) return;
  let timer;
  let request;

  async function update() {
    const params = new URLSearchParams(new FormData(form));
    for (const [key, value] of [...params]) if (!value) params.delete(key);
    const url = params.toString() ? `/sessions?${params}` : '/sessions';
    if (request) request.abort();
    request = new AbortController();
    document.querySelector('[data-session-results]').setAttribute('aria-busy', 'true');
    try {
      const res = await fetch(url, { signal: request.signal });
      if (!res.ok) throw new Error(res.statusText);
      const doc = new DOMParser().parseFromString(await res.text(), 'text/html');
      const next = doc.querySelector('[data-session-results]');
      if (!next) throw new Error('missing results');
      document.querySelector('[data-session-results]').replaceWith(next);
      history.replaceState(null, '', url);
    } catch (err) {
      if (err.name !== 'AbortError') window.location.assign(url);
    }
  }

  const schedule = (delay) => {
    clearTimeout(timer);
    timer = setTimeout(update, delay);
  };
  form.addEventListener('input', (e) => {
    if (e.target.name === 'q' || e.target.type === 'number') schedule(350);
  });
  form.addEventListener('change', (e) => {
    if (e.target.name !== 'q') schedule(0);
  });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    schedule(0);
  });
})();
