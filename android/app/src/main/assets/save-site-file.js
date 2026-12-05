(() => {
  if (window.top !== window || !window.nooklieSaveFile) return;
  const originalClick = HTMLAnchorElement.prototype.click;
  const exportedExtensions = /\.(epub|pdf|md|txt)$/i;
  const maxBytes = 24 * 1024 * 1024;

  function handlesDownload(link) {
    return link instanceof HTMLAnchorElement &&
      exportedExtensions.test(link.download) &&
      link.href.startsWith("blob:" + location.origin + "/");
  }

  async function save(link) {
    const name = new TextEncoder().encode(link.download);
    try {
      const response = await fetch(link.href);
      if (!response.ok) throw Error("Download indisponível");
      const file = await response.blob();
      if (file.size > maxBytes || !name.length || name.length > 1024) {
        alert("Este arquivo precisa ser baixado pelo navegador.");
        return;
      }

      const header = new Uint8Array(2);
      new DataView(header.buffer).setUint16(0, name.length);
      const message = await new Blob([header, name, file]).arrayBuffer();
      window.nooklieSaveFile.postMessage(message);
    } catch {
      alert("Não foi possível preparar o arquivo para salvar.");
    }
  }

  HTMLAnchorElement.prototype.click = function () {
    if (handlesDownload(this)) {
      void save(this);
      return;
    }
    return originalClick.call(this);
  };

  document.addEventListener("click", event => {
    const link = event.target instanceof Element ? event.target.closest("a[download]") : null;
    if (!handlesDownload(link)) return;
    event.preventDefault();
    void save(link);
  }, true);
})();
