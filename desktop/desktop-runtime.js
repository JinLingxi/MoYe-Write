(() => {
  const channel = window.chrome?.webview;
  if (!channel) return;
  let sequence = 0;
  const pending = new Map();
  channel.addEventListener("message", (event) => {
    const match = /^MOYE-ACK (\d+) ([01])$/.exec(String(event.data));
    if (!match) return;
    const finish = pending.get(Number(match[1]));
    if (finish) finish(match[2] === "1");
  });
  window.MoyeDesktop = Object.freeze({
    copy(html, plain) {
      const id = ++sequence;
      return new Promise((resolve) => {
        const finish = (copied) => {
          clearTimeout(timer);
          pending.delete(id);
          resolve(copied);
        };
        const timer = setTimeout(() => finish(false), 2600);
        pending.set(id, finish);
        try {
          channel.postMessage("MOYE-COPY " + id + "\n" + html.length + "\n" + html + plain);
        } catch {
          finish(false);
        }
      });
    },
  });
})();
