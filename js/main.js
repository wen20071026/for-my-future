/* tty theme — 冻结/继续 图流 */
(function () {
  var btn = document.querySelector('[data-freeze]');
  if (!btn) return;

  var KEY = 'tty:frozen';
  var frozen = false;

  try {
    frozen = window.sessionStorage.getItem(KEY) === '1';
  } catch (e) {
    frozen = false;
  }

  function paint() {
    document.body.classList.toggle('frozen', frozen);
    btn.setAttribute('aria-pressed', frozen ? 'true' : 'false');
    btn.textContent = frozen ? '继续' : '冻结';
  }

  btn.addEventListener('click', function () {
    frozen = !frozen;
    try {
      window.sessionStorage.setItem(KEY, frozen ? '1' : '0');
    } catch (e) {}
    paint();
  });

  paint();
})();
