export function setupRuleWindow() {
  const toggle = document.querySelector("#rule-toggle");
  const book = document.querySelector("#rule-panel");
  const handle = document.querySelector("#rule-handle");
  const close = document.querySelector("#rule-close");
  const viewport = document.documentElement;
  let drag;

  function position(x, y) {
    book.style.left = Math.max(8, Math.min(x, viewport.clientWidth - book.offsetWidth - 8)) + "px";
    book.style.top = Math.max(8, Math.min(y, viewport.clientHeight - book.offsetHeight - 8)) + "px";
  }

  function setOpen(open) {
    toggle.setAttribute("aria-expanded", String(open));
    book.hidden = !open;
    if (open) {
      const anchor = toggle.getBoundingClientRect();
      if (book.style.left) position(book.offsetLeft, book.offsetTop);
      else position(anchor.right - book.offsetWidth, anchor.bottom + 12);
      handle.focus({preventScroll:true});
    } else {
      toggle.focus({preventScroll:true});
    }
  }
  toggle.onclick = () => setOpen(book.hidden);
  close.onclick = () => setOpen(false);
  handle.onpointerdown = event => {
    if (event.button !== 0 || !event.isPrimary) return;
    handle.setPointerCapture(event.pointerId);
    drag = { id:event.pointerId, x:event.clientX - book.offsetLeft, y:event.clientY - book.offsetTop };
  };
  handle.onpointermove = event => {
    if (drag?.id === event.pointerId) position(event.clientX - drag.x, event.clientY - drag.y);
  };
  handle.onlostpointercapture = () => { drag = null; };
  handle.onkeydown = event => {
    const delta = {ArrowLeft:[-16,0], ArrowRight:[16,0], ArrowUp:[0,-16], ArrowDown:[0,16]}[event.key];
    if (!delta) return;
    event.preventDefault();
    position(book.offsetLeft + delta[0], book.offsetTop + delta[1]);
  };
  book.onkeydown = event => {
    if (event.key === "Escape") {
      event.stopPropagation();
      setOpen(false);
    }
  };
  window.addEventListener("resize", () => {
    if (!book.hidden) position(book.offsetLeft, book.offsetTop);
  });
}
