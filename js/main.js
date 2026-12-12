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


  /* ---------- 粒 子 场 ---------- */
  var fieldCanvas = document.querySelector("[data-field]");
  var field = null;

  if (fieldCanvas) {
    field = (function (canvas) {
      var ctx = canvas.getContext("2d");
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      var N = 720;
      var pts = [];
      var angle = 0;
      var tx = 0;
      var ty = 0;
      var px = 0;
      var py = 0;
      var w = 0;
      var h = 0;
      var running = false;
      var raf = 0;

      for (var i = 0; i < N; i++) {
        var y = 1 - (i / (N - 1)) * 2;
        var r = Math.sqrt(Math.max(0, 1 - y * y));
        var phi = i * 2.399963229728653;
        pts.push({
          x: Math.cos(phi) * r,
          y: y,
          z: Math.sin(phi) * r,
          t: Math.random()
        });
      }

      function resize() {
        var rect = canvas.getBoundingClientRect();
        w = rect.width;
        h = rect.height;
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }

      function draw() {
        ctx.clearRect(0, 0, w, h);

        var cx = w / 2;
        var cy = h * 0.5;
        var scale = Math.min(w, h) * 0.55;
        var ca = Math.cos(angle);
        var sa = Math.sin(angle);
        var angX = 0.42 + ty;
        var ct = Math.cos(angX);
        var st = Math.sin(angX);

        ctx.globalCompositeOperation = "lighter";

        for (var i = 0; i < N; i++) {
          var p = pts[i];

          // 绕 Y 轴旋转
          var x1 = p.x * ca - p.z * sa;
          var z1 = p.x * sa + p.z * ca;

          // 轻微的 X 轴倾斜（跟随鼠标）
          var y1 = p.y * ct - z1 * st;
          var z2 = p.y * st + z1 * ct;

          var persp = 2.1;
          var zz = z2 + persp;
          if (zz < 0.15) continue;

          var k = scale / zz;
          var sx = cx + (x1 + px) * k;
          var sy = cy + (y1 + py) * k;

          var size = (1.9 / zz) * (0.55 + p.t * 0.95);
          var alpha = Math.min(0.95, (1.75 / zz) * 0.8);

          ctx.beginPath();
          ctx.arc(sx, sy, size, 0, 6.2832);

          if (p.t > 0.86) {
            ctx.fillStyle = "rgba(187, 140, 255, " + (alpha * 0.95).toFixed(3) + ")";
          } else if (p.t > 0.62) {
            ctx.fillStyle = "rgba(122, 162, 255, " + alpha.toFixed(3) + ")";
          } else {
            ctx.fillStyle = "rgba(255, 255, 255, " + (alpha * 0.55).toFixed(3) + ")";
          }

          ctx.fill();
        }

        ctx.globalCompositeOperation = "source-over";
      }

      function frame() {
        if (!running) return;
        angle += 0.0016;
        // 鼠标影响的倾角缓慢回中，避免"一甩就飞"
        tx += (pxx - tx) * 0.045;
        ty += (pyy - ty) * 0.045;
        px = tx * 0.22;
        py = -ty * 0.18;
        draw();
        raf = window.requestAnimationFrame(frame);
      }

      var pxx = 0;
      var pyy = 0;

      function start() {
        if (running) return;
        running = true;
        raf = window.requestAnimationFrame(frame);
      }

      function stop() {
        running = false;
        if (raf) window.cancelAnimationFrame(raf);
        raf = 0;
      }

      resize();
      window.addEventListener("resize", function () {
        resize();
        draw();
      });

      if (reduce) {
        draw();
      } else if ("IntersectionObserver" in window) {
        var io2 = new IntersectionObserver(
          function (entries) {
            entries.forEach(function (e) {
              if (e.isIntersecting) start();
              else stop();
            });
          },
          { threshold: 0 }
        );
        io2.observe(canvas);
      } else {
        start();
      }

      return {
        pointer: function (nx, ny) {
          pxx = nx * 0.45;
          pyy = ny * 0.35;
        }
      };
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
          if (field) field.pointer(mx, my);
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
      if (field) field.pointer(0, 0);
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
