/* tty · aero — 交互层
   1. 冻结图流  2. 时钟/天气  3. 滚动入场
   4. 指针倾斜 + 光斑  5. 点击粒子
*/
(function () {
  "use strict";

  var reduce =
    window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ---------- 1. 冻结图流 ---------- */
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
      freezeBtn.textContent = frozen ? "继续" : "冻结";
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

  /* ---------- 2. 时钟 ---------- */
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

  /* ---------- 3. 天气（Open-Meteo，无 key） ---------- */
  var weatherEl = document.querySelector("[data-weather]");
  var CITY = 32.99;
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
    var paintWeather = function (t, code) {
      var label = WMO[code] || "天气";
      weatherEl.textContent = label + " " + Math.round(t) + "°";
    };

    var cached = null;
    try {
      cached = JSON.parse(window.sessionStorage.getItem(CACHE) || "null");
    } catch (e) {}

    if (cached && Date.now() - cached.at < 30 * 60 * 1000) {
      paintWeather(cached.t, cached.code);
    } else if (window.fetch) {
      var url =
        "https://api.open-meteo.com/v1/forecast?latitude=" + CITY +
        "&longitude=" + LON +
        "&current=temperature_2m,weather_code&timezone=Asia%2FShanghai";

      fetch(url)
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (data) {
          if (!data || !data.current) return;
          var t = data.current.temperature_2m;
          var code = data.current.weather_code;
          paintWeather(t, code);
          try {
            window.sessionStorage.setItem(
              CACHE,
              JSON.stringify({ t: t, code: code, at: Date.now() })
            );
          } catch (e) {}
        })
        .catch(function () {
          weatherEl.textContent = "--°";
        });
    }
  }

  /* ---------- 4. 滚动入场 ---------- */
  var reveals = document.querySelectorAll(".reveal");
  if (reveals.length && "IntersectionObserver" in window) {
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

    Array.prototype.forEach.call(reveals, function (el) {
      io.observe(el);
    });

    /* 兜底：首屏与已在视口内的元素无论如何都要出现 */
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

  /* ---------- 4.5 关于页：长胶囊逐条罗列 ---------- */
  var rows = document.querySelector("[data-rows]");
  if (rows) {
    if ("IntersectionObserver" in window) {
      var rio = new IntersectionObserver(
        function (entries) {
          entries.forEach(function (entry) {
            if (entry.isIntersecting) {
              rows.classList.add("in");
              rio.disconnect();
            }
          });
        },
        { threshold: 0.12 }
      );
      rio.observe(rows);
    } else {
      rows.classList.add("in");
    }

    /* 兜底：1 秒内必须开始罗列 */
    window.setTimeout(function () {
      rows.classList.add("in");
    }, 1000);
  }

  /* ---------- 5. 指针倾斜 + 光斑 ---------- */
  var hero = document.querySelector(".hero");
  var stream = document.querySelector(".stream");
  var spot = document.querySelector("[data-spot]");

  if (hero && !reduce) {
    var raf = 0;
    var mx = 0;
    var my = 0;

    hero.addEventListener("pointermove", function (e) {
      var rect = hero.getBoundingClientRect();
      mx = (e.clientX - rect.left) / rect.width - 0.5;
      my = (e.clientY - rect.top) / rect.height - 0.5;

      if (!raf) {
        raf = window.requestAnimationFrame(function () {
          if (stream) {
            stream.style.setProperty("--tx", (mx * 7).toFixed(2) + "deg");
            stream.style.setProperty("--ty", (-my * 5).toFixed(2) + "deg");
          }
          if (spot) {
            spot.style.transform =
              "translate3d(" + (e.clientX - rect.left) + "px," +
              (e.clientY - rect.top) + "px,0) translate(-50%,-50%)";
            spot.style.opacity = "1";
          }
          raf = 0;
        });
      }
    });

    hero.addEventListener("pointerleave", function () {
      if (stream) {
        stream.style.setProperty("--tx", "0deg");
        stream.style.setProperty("--ty", "0deg");
      }
      if (spot) spot.style.opacity = "0";
    });
  }

  /* ---------- 6. 点击粒子 ---------- */
  if (!reduce) {
    var canvas = document.createElement("canvas");
    canvas.className = "fx-canvas";
    document.body.appendChild(canvas);
    var ctx = canvas.getContext("2d");
    var parts = [];
    var dpr = window.devicePixelRatio || 1;
    var drawing = false;

    var resize = function () {
      canvas.width = window.innerWidth * dpr;
      canvas.height = window.innerHeight * dpr;
      canvas.style.width = window.innerWidth + "px";
      canvas.style.height = window.innerHeight + "px";
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener("resize", resize);

    var COLORS = ["#7aa2ff", "#bb8cff", "#ffffff", "#8fd3ff"];

    var burst = function (x, y) {
      for (var i = 0; i < 16; i++) {
        var a = (Math.PI * 2 * i) / 16 + Math.random() * 0.5;
        var v = 1.6 + Math.random() * 3.2;
        parts.push({
          x: x,
          y: y,
          vx: Math.cos(a) * v,
          vy: Math.sin(a) * v - 0.6,
          life: 1,
          size: 1.4 + Math.random() * 2.2,
          color: COLORS[(Math.random() * COLORS.length) | 0]
        });
      }
      if (!drawing) {
        drawing = true;
        window.requestAnimationFrame(step);
      }
    };

    var step = function () {
      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);

      for (var i = parts.length - 1; i >= 0; i--) {
        var p = parts[i];
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.12;
        p.vx *= 0.97;
        p.vy *= 0.97;
        p.life -= 0.028;

        if (p.life <= 0) {
          parts.splice(i, 1);
          continue;
        }

        ctx.globalAlpha = Math.max(p.life, 0);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * p.life, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.globalAlpha = 1;

      if (parts.length) {
        window.requestAnimationFrame(step);
      } else {
        drawing = false;
        ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
      }
    };

    window.addEventListener("pointerdown", function (e) {
      burst(e.clientX, e.clientY);
    });
  }
})();
