/* PDF Gratis Ya — elementos compartidos: tema claro/nocturno, cookies y año del pie */
(function () {
  var root = document.documentElement;

  var store = {
    get: function (key) {
      try { return localStorage.getItem(key); } catch (e) { return null; }
    },
    set: function (key, value) {
      try { localStorage.setItem(key, value); } catch (e) { /* almacenamiento no disponible en modo local */ }
    }
  };

  var MOON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5z"/></svg>';
  var SUN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';

  var savedTheme = store.get("pg-theme");
  if (savedTheme === "dark" || savedTheme === "light") root.setAttribute("data-theme", savedTheme);

  function updateThemeButton(button) {
    var dark = root.getAttribute("data-theme") === "dark";
    button.innerHTML = dark ? SUN : MOON;
    button.setAttribute("aria-label", dark ? "Cambiar a modo diurno" : "Cambiar a modo nocturno");
    button.title = dark ? "Cambiar a modo diurno" : "Cambiar a modo nocturno";
  }

  var nav = document.querySelector(".nav");
  if (nav) {
    var actions = document.createElement("div");
    actions.className = "nav-actions";
    var themeButton = document.createElement("button");
    themeButton.type = "button";
    themeButton.className = "theme-toggle";
    themeButton.addEventListener("click", function () {
      var dark = root.getAttribute("data-theme") === "dark";
      root.setAttribute("data-theme", dark ? "light" : "dark");
      store.set("pg-theme", dark ? "light" : "dark");
      updateThemeButton(themeButton);
    });
    updateThemeButton(themeButton);
    actions.appendChild(themeButton);
    nav.appendChild(actions);
  }

  var banner = document.getElementById("cookie-banner");
  if (banner && !store.get("pg-cookie-ok")) banner.classList.add("show");
  var cookieBtn = document.getElementById("cookie-accept");
  if (cookieBtn) cookieBtn.addEventListener("click", function () {
    store.set("pg-cookie-ok", "1");
    if (banner) banner.classList.remove("show");
  });

  document.querySelectorAll("[data-year]").forEach(function (el) {
    el.textContent = new Date().getFullYear();
  });
})();
