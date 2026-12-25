/* PDF Gratis Ya — elementos compartidos: cookies y año del pie */
(function () {
  var banner = document.getElementById("cookie-banner");
  if (banner && !localStorage.getItem("pg-cookie-ok")) banner.classList.add("show");
  var btn = document.getElementById("cookie-accept");
  if (btn) btn.addEventListener("click", function () {
    localStorage.setItem("pg-cookie-ok", "1");
    if (banner) banner.classList.remove("show");
  });
  document.querySelectorAll("[data-year]").forEach(function (el) {
    el.textContent = new Date().getFullYear();
  });
})();
