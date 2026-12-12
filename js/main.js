/* tty · aero — 交互：简介胶囊 / 滚动入场 / 指针视差 / 冻结 */
(function () {
  "use strict";

  /* ---------- 1. 冻结图流 ---------- */
  var freezeBtn = document.querySelector("[data-freeze]");
  if (freezeBtn) {
    var KEY = "tty:frozen";
    var frozen = false;
    try {
      frozen = window.sessionStorage.getItem(KEY) === "1";
    } catch (e) {}

    var paint = function () {
      document.body.classList.toggle("frozen", frozen);
      freezeBtn.setAttribute("aria-pressed", frozen ? "true" : "false");
      freezeBtn.textContent = frozen ? "继续" : "冻结";
    };

    freezeBtn.addEventListener("click", function () {
      frozen = !frozen;
      try {
        window.sessionStorage.setItem(KEY, frozen ? "1" : "0");
      } catch (e) {}
      paint();
    });

    paint();
  }

  /* ---------- 2. 简介胶囊 ---------- */
  var pill = document.querySelector("[data-profile]");
  var sheet = document.getElementById("profile");
  if (pill && sheet) {
    var open = false;

    var scrollToCard = function () {
      window.setTimeout(function () {
        var rect = sheet.getBoundingClientRect();
        var top = rect.top + window.pageYOffset - 90;
        window.scrollTo({ top: top, behavior: "smooth" });
      }, 880); // 等 grid-rows 展开动画走完，否则拿到的高度是 0
    };

    var setOpen = function (next, scroll) {
      open = next;
      sheet.classList.toggle("is-open", open);
      document.body.classList.toggle("profile-open", open);
      pill.setAttribute("aria-expanded", open ? "true" : "false");
      var label = pill.querySelector(".pill-text");
      if (label) label.textContent = open ? "收起" : "这个人在干嘛";
      if (open && scroll) scrollToCard();
    };

    pill.addEventListener("click", function () {
      setOpen(!open, true);
    });

    // 直接用 /#profile 进站时，简介默认展开并滚到卡片
    if (window.location.hash === "#profile") {
      setOpen(true, false);
      scrollToCard();
    }

    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && open) setOpen(false, false);
    });
  }

  /* ---------- 3. 滚动入场 ---------- */
  var reveals = document.querySelectorAll(".reveal");
  if (!reveals.length) return;

  if (!("IntersectionObserver" in window)) {
    Array.prototype.forEach.call(reveals, function (el) {
      el.classList.add("in");
    });
    return;
  }

  var io = new IntersectionObserver(
    function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add("in");
          io.unobserve(entry.target);
        }
      });
    },
    { rootMargin: "0px 0px -8% 0px", threshold: 0.12 }
  );

  Array.prototype.forEach.call(reveals, function (el) {
    io.observe(el);
  });

  /* 兜底：首屏内容无论如何都要出现（IO 在某些环境/锚点跳转下不可靠） */
  window.setTimeout(function () {
    Array.prototype.forEach.call(
      document.querySelectorAll(".hero .reveal"),
      function (el) { el.classList.add("in"); }
    );
    Array.prototype.forEach.call(reveals, function (el) {
      if (el.classList.contains("in")) return;
      var r = el.getBoundingClientRect();
      if (r.top < window.innerHeight && r.bottom > 0) el.classList.add("in");
    });
  }, 600);

  /* ---------- 4. 指针视差 ---------- */
  var hero = document.querySelector(".hero");
  var wrap = document.querySelector("[data-stream-wrap]");
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  if (hero && wrap && !reduce) {
    var raf = 0;
    var tx = 0;
    var ty = 0;

    hero.addEventListener("mousemove", function (e) {
      var rect = hero.getBoundingClientRect();
      tx = (e.clientX - rect.left) / rect.width - 0.5;
      ty = (e.clientY - rect.top) / rect.height - 0.5;

      if (!raf) {
        raf = window.requestAnimationFrame(function () {
          wrap.style.setProperty("--px", (tx * 26).toFixed(2) + "px");
          wrap.style.setProperty("--py", (ty * 18).toFixed(2) + "px");
          raf = 0;
        });
      }
    });

    hero.addEventListener("mouseleave", function () {
      wrap.style.setProperty("--px", "0px");
      wrap.style.setProperty("--py", "0px");
    });
  }
})();
