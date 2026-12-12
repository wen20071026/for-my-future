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


  /* ---------- 粒 子 场：可拖动、跟随光标 ---------- */
  var fieldCanvas = document.querySelector("[data-field]");

  if (fieldCanvas) {
    (function (canvas) {
      var ctx = canvas.getContext("2d");
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      var W = 0;
      var H = 0;
      var parts = [];
      var running = false;
      var raf = 0;
      var clock = 0;
      var inView = true;

      var ptr = { x: -9999, y: -9999, active: false, down: false };

      function build() {
        var count = Math.round(Math.min(2800, Math.max(600, (W * H) / 850)));
        parts = [];

        var cols = Math.ceil(Math.sqrt((count * W) / Math.max(1, H)));
        var rows = Math.ceil(count / cols);
        var cw = W / cols;
        var ch = H / rows;

        for (var i = 0; i < cols; i++) {
          for (var k = 0; k < rows; k++) {
            if (parts.length >= count) break;

            var hx = (i + 0.5) * cw + (Math.random() - 0.5) * cw * 0.95;
            var hy = (k + 0.5) * ch + (Math.random() - 0.5) * ch * 0.95;

            parts.push({
              hx: hx,
              hy: hy,
              x: hx,
              y: hy,
              vx: 0,
              vy: 0,
              r: 0.5 + Math.pow(Math.random(), 2.2) * 2.2,
              a: 0.22 + Math.random() * 0.74,
              hue: 210 + Math.random() * 58,
              hot: Math.random() > 0.9,
              ph: Math.random() * 6.283
            });
          }
        }
      }

      function fit() {
        var rect = canvas.getBoundingClientRect();
        if (rect.width < 40 || rect.height < 40) return false;
        if (Math.abs(rect.width - W) < 2 && Math.abs(rect.height - H) < 2 && parts.length) return true;

        W = rect.width;
        H = rect.height;
        canvas.width = Math.round(W * dpr);
        canvas.height = Math.round(H * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        build();
        return true;
      }

      function paintStatic() {
        ctx.clearRect(0, 0, W, H);
        ctx.globalCompositeOperation = "lighter";
        for (var n = 0; n < parts.length; n++) {
          var q = parts[n];
          ctx.beginPath();
          ctx.arc(q.hx, q.hy, q.r, 0, 6.2832);
          ctx.fillStyle =
            "hsla(" + q.hue.toFixed(0) + ", 90%, 70%, " + (q.a * 0.8).toFixed(3) + ")";
          ctx.fill();
        }
        ctx.globalCompositeOperation = "source-over";
      }

      function step() {
        if (!running) return;
        clock += 0.016;

        var radius = ptr.down ? 320 : 200;
        var force = ptr.down ? 0.9 : 0.38;
        var r2 = radius * radius;

        ctx.clearRect(0, 0, W, H);
        ctx.globalCompositeOperation = "lighter";

        for (var i = 0; i < parts.length; i++) {
          var p = parts[i];

          if (ptr.active) {
            var dx = ptr.x - p.x;
            var dy = ptr.y - p.y;
            var d2 = dx * dx + dy * dy;

            if (d2 < r2) {
              var d = Math.sqrt(d2) || 1;
              var f = (1 - d / radius) * force;
              p.vx += (dx / d) * f - (dy / d) * f * 0.45;
              p.vy += (dy / d) * f + (dx / d) * f * 0.45;
            }
          }

          p.vx += (p.hx - p.x) * 0.0055;
          p.vy += (p.hy - p.y) * 0.0055;
          p.vx *= 0.935;
          p.vy *= 0.935;
          p.x += p.vx;
          p.y += p.vy;

          var floatY = Math.sin(clock * 0.6 + p.ph) * 0.35;
          var speed = Math.min(1, (Math.abs(p.vx) + Math.abs(p.vy)) * 0.16);
          var alpha = Math.min(1, p.a * (0.78 + speed * 0.9));

          ctx.beginPath();
          ctx.arc(p.x, p.y + floatY, p.r * (1 + speed * 0.35), 0, 6.2832);

          if (p.hot) {
            ctx.fillStyle =
              "hsla(" + p.hue.toFixed(0) + ", 100%, 84%, " + alpha.toFixed(3) + ")";
          } else {
            ctx.fillStyle =
              "hsla(" + p.hue.toFixed(0) + ", 90%, " + (62 + speed * 16).toFixed(0) + "%, " + alpha.toFixed(3) + ")";
          }

          ctx.fill();
        }

        ctx.globalCompositeOperation = "source-over";
        raf = window.requestAnimationFrame(step);
      }

      function start() {
        if (running || !inView) return;
        running = true;
        raf = window.requestAnimationFrame(step);
      }

      function stop() {
        running = false;
        if (raf) window.cancelAnimationFrame(raf);
        raf = 0;
      }

      function boot() {
        if (!fit()) {
          window.requestAnimationFrame(boot);
          return;
        }
        if (reduce) {
          paintStatic();
          return;
        }
        start();
      }

      // 尺寸会变的场景（字体加载、窗口缩放、手机转屏）全部重建
      if ("ResizeObserver" in window) {
        new ResizeObserver(function () {
          if (fit() && !running && !reduce) start();
        }).observe(canvas);
      } else {
        window.addEventListener("resize", function () {
          if (fit() && !running && !reduce) start();
        });
      }

      window.addEventListener("load", boot);
      boot();

      window.addEventListener(
        "pointermove",
        function (e) {
          var rect = canvas.getBoundingClientRect();
          var x = e.clientX - rect.left;
          var y = e.clientY - rect.top;
          if (x < -40 || y < -40 || x > rect.width + 40 || y > rect.height + 40) {
            ptr.active = false;
            return;
          }
          ptr.x = x;
          ptr.y = y;
          ptr.active = true;
        },
        { passive: true }
      );

      window.addEventListener("pointerdown", function () {
        ptr.down = true;
      });
      window.addEventListener("pointerup", function () {
        ptr.down = false;
      });
      window.addEventListener("pointercancel", function () {
        ptr.down = false;
      });
      document.addEventListener("pointerleave", function () {
        ptr.active = false;
      });

      // 滚出视口就停，回来再开
      if ("IntersectionObserver" in window) {
        new IntersectionObserver(
          function (entries) {
            entries.forEach(function (en) {
              inView = en.isIntersecting;
              if (inView) start();
              else stop();
            });
          },
          { threshold: 0 }
        ).observe(canvas);
      }
    })(fieldCanvas);
  }

  /* ---------- 5. 指针倾斜 + 光斑 ---------- */
  var hero = document.querySelector(".hero");
  var wrap = document.querySelector("[data-stream-wrap]");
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
          if (wrap) {
            // 灵敏度调低：位移只有 12px，比之前的 26px 收敛一半
            wrap.style.setProperty("--px", (mx * 12).toFixed(2) + "px");
            wrap.style.setProperty("--py", (my * 9).toFixed(2) + "px");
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
      if (wrap) {
        wrap.style.setProperty("--px", "0px");
        wrap.style.setProperty("--py", "0px");
      }
      if (spot) spot.style.opacity = "0";
    });
  }

  /* ---------- 6. 点击水波 ---------- */
  if (!reduce) {
    window.addEventListener("pointerdown", function (e) {
      var ring = document.createElement("span");
      ring.className = "ripple";
      ring.style.left = e.clientX + "px";
      ring.style.top = e.clientY + "px";
      document.body.appendChild(ring);

      var ring2 = document.createElement("span");
      ring2.className = "ripple late";
      ring2.style.left = e.clientX + "px";
      ring2.style.top = e.clientY + "px";
      document.body.appendChild(ring2);

      window.setTimeout(function () {
        if (ring.parentNode) ring.parentNode.removeChild(ring);
        if (ring2.parentNode) ring2.parentNode.removeChild(ring2);
      }, 1200);
    });
  }

  /* ---------- 7. 图流离开视口就暂停 ---------- */
  var heroBox = document.querySelector(".hero");
  if (heroBox && "IntersectionObserver" in window) {
    var heroIO = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          heroBox.classList.toggle("offstage", !entry.isIntersecting);
        });
      },
      { threshold: 0 }
    );
    heroIO.observe(heroBox);
  }

  /* ---------- 8. 阅读进度 + 目录高亮 ---------- */
  var content = document.getElementById("post-content");
  if (content) {
    var bar = document.createElement("div");
    bar.className = "read-progress";
    document.body.appendChild(bar);

    var ticking = false;
    var paint = function () {
      var rect = content.getBoundingClientRect();
      var total = rect.height - window.innerHeight * 0.4;
      var passed = -rect.top + 80;
      var ratio = total > 0 ? passed / total : 0;
      ratio = Math.max(0, Math.min(1, ratio));
      bar.style.width = (ratio * 100).toFixed(2) + "%";
      ticking = false;
    };

    window.addEventListener(
      "scroll",
      function () {
        if (!ticking) {
          ticking = true;
          window.requestAnimationFrame(paint);
        }
      },
      { passive: true }
    );
    paint();

    var links = document.querySelectorAll(".toc a");
    if (links.length && "IntersectionObserver" in window) {
      var map = {};
      Array.prototype.forEach.call(links, function (a) {
        var id = decodeURIComponent((a.getAttribute("href") || "").slice(1));
        if (id) map[id] = a;
      });

      var heads = content.querySelectorAll("h2, h3");
      var spy = new IntersectionObserver(
        function (entries) {
          entries.forEach(function (entry) {
            if (!entry.isIntersecting) return;
            Array.prototype.forEach.call(links, function (a) {
              a.classList.remove("active");
            });
            var hit = map[entry.target.id];
            if (hit) hit.classList.add("active");
          });
        },
        { rootMargin: "-90px 0px -70% 0px", threshold: 0 }
      );

      Array.prototype.forEach.call(heads, function (h) {
        if (h.id && map[h.id]) spy.observe(h);
      });
    }
  }

  /* ---------- 9. 自定义光标 ---------- */
  var fine = window.matchMedia && window.matchMedia("(hover: hover) and (pointer: fine)").matches;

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
          t &&
          t.closest &&
          t.closest("a, button, .pill, .me-row, .post-card, .capsule-item, .motion-toggle, .link-btn, .card a");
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

    window.addEventListener("blur", function () {
      dot.style.opacity = "0";
      ring.style.opacity = "0";
      shown = false;
    });
  }
})();
