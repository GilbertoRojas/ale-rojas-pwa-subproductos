// Bitácora compartida entre la página y el service worker.
// Se guarda en IndexedDB para que los eventos "install" y "activate",
// que ocurren cuando todavía no hay página escuchando, no se pierdan.
(function (global) {
  const BD = "ar-bitacora-push";
  const ALMACEN = "eventos";
  const MAXIMO = 150;
  const canal = "BroadcastChannel" in global ? new BroadcastChannel("bitacora-push") : null;

  function abrir() {
    return new Promise((resolver, rechazar) => {
      const peticion = indexedDB.open(BD, 1);
      peticion.onupgradeneeded = () => peticion.result.createObjectStore(ALMACEN, { keyPath: "id", autoIncrement: true });
      peticion.onsuccess = () => resolver(peticion.result);
      peticion.onerror = () => rechazar(peticion.error);
    });
  }

  async function agregar(evento) {
    const bd = await abrir();
    await new Promise((resolver, rechazar) => {
      const tx = bd.transaction(ALMACEN, "readwrite");
      const almacen = tx.objectStore(ALMACEN);
      almacen.add({ t: Date.now(), ...evento });
      // recorta lo más viejo para no crecer sin límite
      const conteo = almacen.count();
      conteo.onsuccess = () => {
        let sobran = conteo.result - MAXIMO;
        if (sobran <= 0) return;
        almacen.openCursor().onsuccess = (e) => {
          const cursor = e.target.result;
          if (cursor && sobran-- > 0) { cursor.delete(); cursor.continue(); }
        };
      };
      tx.oncomplete = resolver;
      tx.onerror = () => rechazar(tx.error);
    });
    bd.close();
    if (canal) canal.postMessage({ tipo: "nuevo-evento" });
  }

  async function leer() {
    const bd = await abrir();
    const datos = await new Promise((resolver, rechazar) => {
      const peticion = bd.transaction(ALMACEN).objectStore(ALMACEN).getAll();
      peticion.onsuccess = () => resolver(peticion.result);
      peticion.onerror = () => rechazar(peticion.error);
    });
    bd.close();
    return datos.reverse();
  }

  async function limpiar() {
    const bd = await abrir();
    await new Promise((resolver) => {
      const tx = bd.transaction(ALMACEN, "readwrite");
      tx.objectStore(ALMACEN).clear();
      tx.oncomplete = resolver;
    });
    bd.close();
    if (canal) canal.postMessage({ tipo: "nuevo-evento" });
  }

  global.Bitacora = { agregar, leer, limpiar, canal };
})(self);
