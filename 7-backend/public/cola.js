// ------------------------------------------------------------------
// Cola de envíos pendientes (IndexedDB).
// Si te anotas en la lista de espera sin conexión, la petición se
// guarda aquí y se envía después: con Background Sync desde el
// service worker, o al volver la red desde la propia página.
// La usan la página y el service worker (por eso es un script clásico).
// ------------------------------------------------------------------
(function (global) {
  const BD = "ar-cola-espera";
  const ALMACEN = "pendientes";

  function abrir() {
    return new Promise((resolver, rechazar) => {
      const p = indexedDB.open(BD, 1);
      p.onupgradeneeded = () => p.result.createObjectStore(ALMACEN, { keyPath: "id", autoIncrement: true });
      p.onsuccess = () => resolver(p.result);
      p.onerror = () => rechazar(p.error);
    });
  }

  async function operar(modo, fn) {
    const bd = await abrir();
    try {
      return await new Promise((resolver, rechazar) => {
        const tx = bd.transaction(ALMACEN, modo);
        const resultado = fn(tx.objectStore(ALMACEN));
        tx.oncomplete = () => resolver(resultado && "result" in resultado ? resultado.result : undefined);
        tx.onerror = () => rechazar(tx.error);
      });
    } finally {
      bd.close();
    }
  }

  const agregar = (op) => operar("readwrite", (a) => a.add({ ...op, creada: Date.now(), intentos: 0 }));
  const leer = () => operar("readonly", (a) => a.getAll());
  const borrar = (id) => operar("readwrite", (a) => a.delete(id));
  const actualizar = (op) => operar("readwrite", (a) => a.put(op));

  /** Envía todo lo pendiente. Se detiene si sigue sin haber red. */
  async function enviarTodo() {
    const pendientes = await leer();
    const resultados = [];
    for (const op of pendientes) {
      let respuesta;
      try {
        respuesta = await fetch(op.url, {
          method: op.metodo,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(op.cuerpo),
        });
      } catch {
        break; // sin red: se queda en la cola para el siguiente intento
      }
      const datos = await respuesta.json().catch(() => ({}));
      if (respuesta.ok || (respuesta.status >= 400 && respuesta.status < 500)) {
        await borrar(op.id);  // 4xx no se arregla reintentando
        resultados.push({ op, ok: respuesta.ok, estado: respuesta.status, datos });
      } else {
        await actualizar({ ...op, intentos: op.intentos + 1 });
      }
    }
    return resultados;
  }

  global.Cola = { agregar, leer, borrar, enviarTodo };
})(self);
