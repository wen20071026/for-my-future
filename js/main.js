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
      window.dispatchEvent(new CustomEvent("tty:frozen", { detail: frozen }));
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


  /* ---------- 星场：绘制时朝光标偏移，天然稳定 ---------- */
  var fieldCanvas = document.querySelector("[data-field]");

  if (fieldCanvas) {
    (function (canvas) {
      var ctx = canvas.getContext("2d");
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      var W = 0;
      var H = 0;
      var stars = [];
      var running = false;
      var raf = 0;
      var clock = 0;
      var inView = true;
      var TAU = 6.2832;
      var frames = 0;
      var lastCheck = 0;

      // 真实光标
      var ptr = { x: -9999, y: -9999, active: false, down: false };
      // 平滑后的光标（绘制用）
      var cur = { x: -9999, y: -9999, w: 0 };
      // 光标影响权重：0 无影响 → 1 完全生效
      var influence = 0;

      var budget = 1; // <1 时自动减星，保证帧率

      function build() {
        var count = Math.round(Math.min(2600, Math.max(500, ((W * H) / 700) * budget)));
        stars = [];

        var cols = Math.ceil(Math.sqrt((count * W) / Math.max(1, H)));
        var rows = Math.ceil(count / cols);
        var cw = W / cols;
        var ch = H / rows;

        for (var i = 0; i < cols; i++) {
          for (var k = 0; k < rows; k++) {
            if (stars.length >= count) break;

            var hx = (i + 0.5) * cw + (Math.random() - 0.5) * cw * 0.9;
            var hy = (k + 0.5) * ch + (Math.random() - 0.5) * ch * 0.9;
            var tier = Math.random();

            stars.push({
              hx: hx,
              hy: hy,
              r: 0.9 + Math.pow(Math.random(), 2.1) * 1.8,
              a: 0.55 + Math.random() * 0.45,
              hue: 208 + Math.random() * 60,
              hot: tier > 0.94,
              bright: tier > 0.72 && tier <= 0.94,
              ph: Math.random() * TAU,
              tw: 0.8 + Math.random() * 1.6,
              dx: 0,
              dy: 0,
              g: 0
            });
          }
        }
      }

      function fit() {
        var rect = canvas.getBoundingClientRect();
        if (rect.width < 40 || rect.height < 40) return false;
        if (Math.abs(rect.width - W) < 2 && Math.abs(rect.height - H) < 2 && stars.length) return true;

        W = rect.width;
        H = rect.height;

        // 关键：限制画布总像素。2560x1600 的屏配上 dpr=2 会得到 5000x3200
        // 的缓冲区，光 clearRect 就要几毫秒，帧根本画不完 —— 表现就是闪黑。
        var MAX_PX = 2600000;
        var scale = Math.min(dpr, Math.sqrt(MAX_PX / Math.max(1, W * H)));
        scale = Math.max(0.7, scale);

        canvas.width = Math.round(W * scale);
        canvas.height = Math.round(H * scale);
        ctx.setTransform(scale, 0, 0, scale, 0, 0);
        build();
        return true;
      }

      function colourOf(s, alpha) {
        if (s.hot) return "hsla(" + s.hue.toFixed(0) + ", 100%, 94%, " + alpha + ")";
        if (s.bright) return "hsla(" + s.hue.toFixed(0) + ", 96%, 82%, " + alpha + ")";
        return "hsla(" + s.hue.toFixed(0) + ", 90%, 70%, " + alpha + ")";
      }

      function paintStatic() {
        ctx.clearRect(0, 0, W, H);
        for (var n = 0; n < stars.length; n++) {
          var s = stars[n];
          ctx.beginPath();
          ctx.arc(s.hx, s.hy, s.r, 0, TAU);
          ctx.fillStyle = colourOf(s, s.a.toFixed(2));
          ctx.fill();
        }
      }

      function step() {
        if (!running) return;
        clock += 0.016;
        try {

        // 光标平滑跟随 + 影响权重渐变
        if (ptr.active) {
          if (cur.w < 0.02) {
            cur.x = ptr.x;
            cur.y = ptr.y;
          }
          cur.x += (ptr.x - cur.x) * 0.16;
          cur.y += (ptr.y - cur.y) * 0.16;
          influence += (1 - influence) * 0.09;
        } else {
          influence *= 0.92;
        }

        var radius = ptr.down ? 240 : 190;
        var r2 = radius * radius;

        ctx.clearRect(0, 0, W, H);

        for (var i = 0; i < stars.length; i++) {
          var s = stars[i];
          var drawX = s.hx + s.dx;
          var drawY = s.hy + s.dy;
          var targetPull = 0;

          if (influence > 0.01) {
            var ddx = cur.x - s.hx;
            var ddy = cur.y - s.hy;
            var d2 = ddx * ddx + ddy * ddy;

            if (d2 < r2) {
              var d = Math.sqrt(d2) || 1;
              var t = 1 - d / radius;          // 0 边缘 → 1 正中
              var pull = t * t * 0.95 * influence;

              // 直接朝光标"瞬移"一段；因为每帧都基于 home 计算，
              // 不会累积误差，也不会被甩飞。
              targetPull = pull;

              var tx = s.hx + ddx * pull;
              var ty = s.hy + ddy * pull;

              // 环绕：给一点切向偏移，聚成一个小旋涡
              var tang = t * 34 * influence;
              tx += (-ddy / d) * tang;
              ty += (ddx / d) * tang;

              s.dx += (tx - s.hx - s.dx) * 0.22;
              s.dy += (ty - s.hy - s.dy) * 0.22;

              drawX = s.hx + s.dx;
              drawY = s.hy + s.dy;
            }
          }

          // 离开影响范围后弹回原位
          s.dx *= 0.9;
          s.dy *= 0.9;
          s.g += (targetPull - s.g) * 0.15;

          var tw = 0.88 + Math.sin(clock * s.tw + s.ph) * 0.12;
          var alpha = Math.min(1, s.a * tw + s.g * 0.5);
          var radiusPx = s.r * (1 + s.g * 0.5);

          ctx.beginPath();
          ctx.arc(drawX, drawY, radiusPx, 0, TAU);
          ctx.fillStyle = colourOf(s, alpha.toFixed(3));
          ctx.fill();

          if (s.hot) {
            ctx.beginPath();
            ctx.arc(drawX, drawY, radiusPx * 2.6, 0, TAU);
            ctx.fillStyle =
              "hsla(" + s.hue.toFixed(0) + ", 100%, 88%, " + (0.1 + s.g * 0.14).toFixed(3) + ")";
            ctx.fill();
          }
        }

          // 自适应：连续慢帧就减少星星，保证画面不卡
          frames++;
          var nowMs = window.performance ? performance.now() : Date.now();
          if (lastCheck === 0) lastCheck = nowMs;
          if (nowMs - lastCheck > 1500) {
            var fps = (frames * 1000) / (nowMs - lastCheck);
            if (fps < 40 && stars.length > 900) {
              budget = Math.max(0.35, budget * 0.75);
              build();
            }
            frames = 0;
            lastCheck = nowMs;
          }
        } catch (err) {
          // 单帧出错绝不能拖死整个动画循环
          if (window.console) console.warn("[field]", err);
        } finally {
          raf = window.requestAnimationFrame(step);
        }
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

      // 看门狗：循环意外停掉、或者画布被清空再也画不回来时，自动复活
      window.setInterval(function () {
        if (reduce) return;
        if (!running && inView) {
          fit();
          start();
        }
      }, 1200);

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

      // 调试钩子（只在带 ?fielddebug 时启用，不影响线上）
      if (window.location.search.indexOf("fielddebug") !== -1) {
        window.__field = { ptr: ptr, cur: cur, stars: stars };
      }

      window.addEventListener("tty:frozen", function (e) {
        if (e.detail) stop();
        else start();
      });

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
