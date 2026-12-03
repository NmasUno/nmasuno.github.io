// Se carga antes que la página.
// 1) Nadie puede mostrar este sitio dentro de otra página (evita engaños tipo "clickjacking").
if (window.top !== window.self) { try { window.top.location = window.self.location.href; } catch (e) { document.documentElement.style.display = 'none'; } }
// 2) La intro animada se ve cada vez que se abre la web (salvo que la persona pida menos movimiento).
try { if (matchMedia('(prefers-reduced-motion: reduce)').matches) document.documentElement.classList.add('no-intro'); } catch (e) {}
// 3) En el dominio oficial, siempre por conexión segura (HTTPS).
if (location.protocol === 'http:' && /(^|\.)nmasuno\.com\.py$/.test(location.hostname)) location.replace('https://nmasuno.com.py' + location.pathname + location.search + location.hash);
