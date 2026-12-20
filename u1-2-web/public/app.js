// Mejoras pequeñas con JavaScript. La app funciona igual sin él:
// todo lo importante lo hace el servidor.
document.querySelectorAll("[data-auto-enviar]").forEach((campo) => {
  campo.addEventListener("change", () => campo.form.requestSubmit());
});
document.querySelectorAll("form[data-confirmar]").forEach((form) => {
  form.addEventListener("submit", (e) => {
    if (!confirm(form.dataset.confirmar)) e.preventDefault();
  });
});
