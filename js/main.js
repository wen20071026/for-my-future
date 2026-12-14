/* tty · aero — 交互层（无粒子版）
   1. 时钟 / 天气
   2. 滚动入场
   3. 自定义光标
   4. 点击水波
*/
(function () {
  "use strict";

  var reduce =
    window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ---------- 0. 暂停首屏动效 ---------- */
  var freezeBtn = document.querySelector("[data-freeze]");
  if (freezeBtn) {
    var KEY = "tty:frozen";
    var frozen = false;
    try {
      frozen = window.sessionStorage.getItem(KEY) === "1";
    } catch (e) {}

    var paintBtn = function () {
      document.body.classList.toggle("frozen", frozen);
      freezeBtn.setAttribute("aria-pressed", frozen ? "true" : "false");
      var label = frozen ? "继续首屏动效" : "暂停首屏动效";
      freezeBtn.setAttribute("aria-label", label);
      freezeBtn.setAttribute("title", label);
    };

    freezeBtn.addEventListener("click", function () {
      frozen = !frozen;
      try {
        window.sessionStorage.setItem(KEY, frozen ? "1" : "0");
      } catch (e) {}
      paintBtn();
    });

    paintBtn();
  }

  /* ---------- 1. 时钟 ---------- */
  var clockEl = document.querySelector("[data-clock]");
  if (clockEl) {
    var tick = function () {
      var now = new Date();
      var hh = String(now.getHours()).padStart(2, "0");
      var mm = String(now.getMinutes()).padStart(2, "0");
      var ss = String(now.getSeconds()).padStart(2, "0");
      clockEl.textContent = hh + ":" + mm + ":" + ss;
    };
    tick();
    window.setInterval(tick, 1000);
  }

  /* ---------- 2. 天气（Open-Meteo，无 key） ---------- */
  var weatherEl = document.querySelector("[data-weather]");
  var LAT = 32.99;
  var LON = 112.53;

  var WMO = {
    0: "晴", 1: "少云", 2: "多云", 3: "阴",
    45: "雾", 48: "雾凇",
    51: "毛毛雨", 53: "毛毛雨", 55: "密毛毛雨",
    56: "冻雨", 57: "冻雨",
    61: "小雨", 63: "中雨", 65: "大雨",
    66: "冻雨", 67: "冻雨",
    71: "小雪", 73: "中雪", 75: "大雪", 77: "雪粒",
    80: "阵雨", 81: "阵雨", 82: "强阵雨",
    85: "阵雪", 86: "阵雪",
    95: "雷阵雨", 96: "雷暴冰雹", 99: "雷暴冰雹"
  };

  if (weatherEl) {
    var CACHE = "tty:weather";
    var paint = function (t, code) {
      weatherEl.textContent = (WMO[code] || "天气") + " " + Math.round(t) + "°";
    };

    var cached = null;
    try {
      cached = JSON.parse(window.sessionStorage.getItem(CACHE) || "null");
    } catch (e) {}

    if (cached && Date.now() - cached.at < 30 * 60 * 1000) {
      paint(cached.t, cached.code);
    } else if (window.fetch) {
      fetch(
        "https://api.open-meteo.com/v1/forecast?latitude=" + LAT +
          "&longitude=" + LON +
          "&current=temperature_2m,weather_code&timezone=Asia%2FShanghai"
      )
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (data) {
          if (!data || !data.current) return;
          paint(data.current.temperature_2m, data.current.weather_code);
          try {
            window.sessionStorage.setItem(
              CACHE,
              JSON.stringify({
                t: data.current.temperature_2m,
                code: data.current.weather_code,
                at: Date.now()
              })
            );
          } catch (e) {}
        })
        .catch(function () {
          weatherEl.textContent = "--°";
        });
    }
  }

  /* ---------- 2.5 关于页：长胶囊逐条罗列 ---------- */
  var rows = document.querySelector("[data-rows]");
  if (rows) {
    if ("IntersectionObserver" in window) {
      var rowsIO = new IntersectionObserver(
        function (entries) {
          entries.forEach(function (entry) {
            if (entry.isIntersecting) {
              rows.classList.add("in");
              rowsIO.disconnect();
            }
          });
        },
        { threshold: 0.12 }
      );
      rowsIO.observe(rows);
    } else {
      rows.classList.add("in");
    }

    // 兜底：1 秒内必须开始罗列
    window.setTimeout(function () {
      rows.classList.add("in");
    }, 1000);
  }

  /* ---------- 3. 滚动入场 ---------- */
  var reveals = document.querySelectorAll(".reveal");
  if (reveals.length) {
    if ("IntersectionObserver" in window) {
      var io = new IntersectionObserver(
        function (entries) {
          entries.forEach(function (entry) {
            if (entry.isIntersecting) {
              entry.target.classList.add("in");
              io.unobserve(entry.target);
            }
          });
        },
        { rootMargin: "0px 0px -8% 0px", threshold: 0.1 }
      );
      Array.prototype.forEach.call(reveals, function (el) { io.observe(el); });
    } else {
      Array.prototype.forEach.call(reveals, function (el) { el.classList.add("in"); });
    }

    // 兜底：首屏内容无论如何都要出现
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
  }

  /* ---------- 4. 自定义光标 ---------- */
  var fine =
    window.matchMedia && window.matchMedia("(hover: hover) and (pointer: fine)").matches;

  if (fine && !reduce) {
    var dot = document.createElement("div");
    dot.className = "cursor-dot";
    var ring = document.createElement("div");
    ring.className = "cursor-ring";
    document.body.appendChild(ring);
    document.body.appendChild(dot);
    document.documentElement.classList.add("has-cursor");

    var mx = window.innerWidth / 2;
    var my = window.innerHeight / 2;
    var rx = mx;
    var ry = my;
    var shown = false;

    var show = function () {
      if (shown) return;
      shown = true;
      dot.style.opacity = "1";
      ring.style.opacity = "1";
    };

    window.addEventListener(
      "pointermove",
      function (e) {
        mx = e.clientX;
        my = e.clientY;
        dot.style.transform = "translate3d(" + mx + "px," + my + "px,0)";
        show();

        var t = e.target;
        var hot =
          t && t.closest &&
          t.closest("a, button, .pill, .me-row, .post-card, .capsule-item, .link-btn, .card a");
        ring.classList.toggle("is-hot", !!hot);
      },
      { passive: true }
    );

    (function follow() {
      rx += (mx - rx) * 0.18;
      ry += (my - ry) * 0.18;
      ring.style.transform = "translate3d(" + rx + "px," + ry + "px,0)";
      window.requestAnimationFrame(follow);
    })();

    window.addEventListener("pointerdown", function () {
      document.documentElement.classList.add("is-pressing");
    });
    window.addEventListener("pointerup", function () {
      document.documentElement.classList.remove("is-pressing");
    });
    document.addEventListener("pointerleave", function () {
      dot.style.opacity = "0";
      ring.style.opacity = "0";
      shown = false;
    });
  }

  /* ---------- 5. 点击水波 ---------- */
  if (!reduce) {
    window.addEventListener("pointerdown", function (e) {
      var r1 = document.createElement("span");
      r1.className = "ripple";
      r1.style.left = e.clientX + "px";
      r1.style.top = e.clientY + "px";

      var r2 = document.createElement("span");
      r2.className = "ripple late";
      r2.style.left = e.clientX + "px";
      r2.style.top = e.clientY + "px";

      document.body.appendChild(r1);
      document.body.appendChild(r2);

      window.setTimeout(function () {
        if (r1.parentNode) r1.parentNode.removeChild(r1);
        if (r2.parentNode) r2.parentNode.removeChild(r2);
      }, 1200);
    });
  }
})();
