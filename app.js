(function () {
  'use strict';

  var cfg = window.NM_CONFIG || {};
  var P = cfg.prices || { mat: 700, gloss: 700, satin: 700, fabric: 1400, light: 850 };

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };
  var fmt = function (n) { return Math.round(n).toLocaleString('ru-RU'); };
  var esc = function (s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var setText = function (sel, value, root) { $$(sel, root).forEach(function (el) { el.textContent = value; }); };

  var TEXTURES = [
    { id: 'mat', name: 'Матовый' },
    { id: 'gloss', name: 'Глянцевый' },
    { id: 'satin', name: 'Сатиновый' },
    { id: 'fabric', name: 'Тканевый' }
  ];
  var TYPES = [
    ['Матовые', 'Классика без бликов, выглядит как идеально ровная побелка.', '#CCCCCC'],
    ['Глянцевые', 'Отражают свет и визуально поднимают низкий потолок.', '#4B5A59'],
    ['Сатиновые', 'Мягкий перламутровый отлив, нечто среднее между матом и глянцем.', '#CCCCCC'],
    ['Тканевые', 'Бесшовное полотно на всю комнату, дышит и не боится холода.', '#4B5A59'],
    ['Парящие', 'Подсветка по периметру — потолок будто висит в воздухе.', '#FF2A00'],
    ['Теневые', 'Аккуратный зазор у стены вместо пластикового плинтуса.', '#CCCCCC'],
    ['Со световыми линиями', 'Свет встроен прямо в полотно, без люстр.', '#FF2A00'],
    ['Многоуровневые', 'Зонирование комнаты перепадом высоты и света.', '#4B5A59'],
    ['Звёздное небо', 'Оптоволоконные точки для спальни и детской.', '#FF2A00'],
    ['С фотопечатью', 'Любой рисунок или фото в высоком разрешении.', '#CCCCCC']
  ];
  var ROOMS = [['Кухня', 9, 4], ['Спальня', 14, 6], ['Детская', 12, 4], ['Гостиная', 20, 8], ['Санузел', 5, 3], ['Квартира целиком', 55, 18]];
  var WHEN = ['В ближайшие дни', 'В течение месяца', 'Пока присматриваюсь'];
  var GIFT_LIST = (cfg.gifts || []).filter(function (g) { return g && g.enabled !== false && g.label; });
  var GIFTS = GIFT_LIST.map(function (g) { return g.label; });
  var ICON_LIGHT = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/></svg>';

  var plural = function (n, one, few, many) {
    var m10 = n % 10, m100 = n % 100;
    if (m10 === 1 && m100 !== 11) return one;
    if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
    return many;
  };
  var turnkey = function (area, lights, tex) { return area * (P[tex || 'mat'] || P.mat) + lights * P.light; };

  /* ---------- Toast ---------- */
  var toastEl = $('.toast');
  var toastTimer;
  function toast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.hidden = true; }, 3500);
  }

  /* ---------- Metrika goals (no-op until the counter is added) ---------- */
  /* ---------- Яндекс Метрика (грузится, только если задан metrikaId) ---------- */
  if (cfg.metrikaId) {
    (function (m, e, t, r, i, k, a) {
      m[i] = m[i] || function () { (m[i].a = m[i].a || []).push(arguments); };
      m[i].l = 1 * new Date();
      k = e.createElement(t); a = e.getElementsByTagName(t)[0];
      k.async = 1; k.src = r; a.parentNode.insertBefore(k, a);
    })(window, document, 'script', 'https://mc.yandex.ru/metrika/tag.js?id=' + Number(cfg.metrikaId), 'ym');
    window.ym(Number(cfg.metrikaId), 'init', {
      ssr: true, webvisor: true, clickmap: true, accurateTrackBounce: true, trackLinks: true,
      ecommerce: false, referrer: document.referrer, url: location.href
    });
  }

  function goal(name, params) {
    try {
      if (cfg.metrikaId && typeof window.ym === 'function') window.ym(Number(cfg.metrikaId), 'reachGoal', name, params || {});
    } catch (e) { console.warn('Metrika goal failed', e); }
  }

  /* ---------- Static lists ---------- */
  var typesEl = $('[data-list="types"]');
  if (typesEl) {
    typesEl.innerHTML = TYPES.map(function (t, i) {
      return '<article class="type"><div class="type__top"><span class="type__num">' + String(i + 1).padStart(2, '0') +
        '</span><span class="type__dot" style="background:' + t[2] + '" aria-hidden="true"></span></div><h3>' + esc(t[0]) +
        '</h3><p>' + esc(t[1]) + '</p></article>';
    }).join('');
  }
  var roomsEl = $('[data-list="rooms"]');
  if (roomsEl) {
    roomsEl.innerHTML = ROOMS.map(function (r) {
      return '<a class="room" href="#quiz" data-room="' + esc(r[0]) + '"><h3>' + esc(r[0]) + '</h3><span class="room__meta">' + r[1] + ' м² · ' + r[2] + ' ' +
        plural(r[2], 'светильник', 'светильника', 'светильников') + '</span><span class="room__from">под ключ</span><span class="room__price">от ' +
        fmt(turnkey(r[1], r[2])) + ' ₽</span><span class="room__link">Рассчитать свою →</span></a>';
    }).join('');
  }

  /* ---------- Calculator ---------- */
  var calc = { tex: 'mat', area: 18, lights: 4 };
  var pillsEl = $('[data-calc="texture"]');
  if (pillsEl) {
    pillsEl.innerHTML = TEXTURES.map(function (t) {
      return '<button type="button" class="pill" data-tex="' + t.id + '" aria-pressed="' + (t.id === calc.tex) + '">' + t.name + '</button>';
    }).join('');
    pillsEl.addEventListener('click', function (e) {
      var b = e.target.closest('[data-tex]');
      if (!b) return;
      calc.tex = b.getAttribute('data-tex');
      $$('[data-tex]', pillsEl).forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
      renderCalc();
    });
  }
  var areaInput = $('[data-calc="area"]');
  if (areaInput) areaInput.addEventListener('input', function () { calc.area = Number(areaInput.value); renderCalc(); });
  var less = $('[data-calc="less"]'), more = $('[data-calc="more"]');
  if (less) less.addEventListener('click', function () { calc.lights = Math.max(0, calc.lights - 1); renderCalc(); });
  if (more) more.addEventListener('click', function () { calc.lights = Math.min(60, calc.lights + 1); renderCalc(); });

  function renderCalc() {
    var tex = TEXTURES.filter(function (t) { return t.id === calc.tex; })[0];
    var canvas = calc.area * P[calc.tex], lights = calc.lights * P.light;
    setText('[data-calc="areaOut"],[data-calc="areaOut2"]', calc.area);
    setText('[data-calc="lightsOut"],[data-calc="lightsOut2"]', calc.lights);
    setText('[data-calc="texName"]', tex.name.toLowerCase());
    setText('[data-calc="canvasSum"]', fmt(canvas));
    setText('[data-calc="lightsSum"]', fmt(lights));
    setText('[data-calc="total"]', fmt(canvas + lights));
  }
  renderCalc();
  var calcTouched = false;
  var calcRoot = $('.calc__card');
  if (calcRoot) {
    var markCalc = function () { if (!calcTouched) { calcTouched = true; goal('calc_used'); } };
    calcRoot.addEventListener('input', markCalc);
    calcRoot.addEventListener('click', function (e) { if (e.target.closest('[data-tex],[data-calc]')) markCalc(); });
  }

  /* ---------- Quiz ---------- */
  var quiz = $('[data-quiz]');
  var q = { step: 1, area: 18, lights: 6, when: 0, gift: 0 };
  function renderOptions(name, list) {
    var box = $('[data-q-options="' + name + '"]', quiz);
    if (!box) return;
    box.innerHTML = list.map(function (label, i) {
      var note = name === 'gift' && GIFT_LIST[i] && GIFT_LIST[i].note ? '<small>' + esc(GIFT_LIST[i].note) + '</small>' : '';
      return '<button type="button" class="option" data-i="' + i + '" aria-pressed="' + (q[name] === i) + '">' + (name === 'gift' ? ICON_LIGHT : '') + '<span>' + esc(label) + note + '</span></button>';
    }).join('');
    box.addEventListener('click', function (e) {
      var b = e.target.closest('[data-i]');
      if (!b) return;
      q[name] = Number(b.getAttribute('data-i'));
      $$('[data-i]', box).forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
    });
  }
  function renderQuiz() {
    $$('.quiz__step', quiz).forEach(function (s) { s.hidden = Number(s.getAttribute('data-step')) !== q.step; });
    $$('.quiz__progress i', quiz).forEach(function (bar, i) { bar.classList.toggle('on', i < q.step); });
    setText('[data-q="areaOut"],[data-q="sumArea"]', q.area, quiz);
    setText('[data-q="lightsOut"],[data-q="sumLights"]', q.lights, quiz);
    setText('[data-q="sumWhen"]', WHEN[q.when].toLowerCase(), quiz);
    setText('[data-q="sumGift"]', GIFTS[q.gift] || 'без подарка', quiz);
    setText('[data-q="sumTotal"]', fmt(turnkey(q.area, q.lights)), quiz);
  }
  if (quiz) {
    renderOptions('when', WHEN);
    renderOptions('gift', GIFTS);
    $('[data-q="area"]', quiz).addEventListener('input', function (e) { q.area = Number(e.target.value); renderQuiz(); });
    $('[data-q="lights"]', quiz).addEventListener('input', function (e) { q.lights = Number(e.target.value); renderQuiz(); });
    quiz.addEventListener('click', function (e) {
      if (e.target.closest('[data-q-next]')) {
        if (q.step === 1) goal('quiz_start');
        q.step = Math.min(4, q.step + 1);
        if (q.step === 4) goal('quiz_last_step');
        renderQuiz();
        quiz.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      } else if (e.target.closest('[data-q-back]')) {
        q.step = Math.max(1, q.step - 1);
        renderQuiz();
      }
    });
    renderQuiz();
  }
  // A room card pre-fills the quiz with that room's size
  if (roomsEl) {
    roomsEl.addEventListener('click', function (e) {
      var a = e.target.closest('[data-room]');
      if (!a || !quiz) return;
      var r = ROOMS.filter(function (x) { return x[0] === a.getAttribute('data-room'); })[0];
      if (!r) return;
      q.area = r[1]; q.lights = r[2]; q.step = 1;
      $('[data-q="area"]', quiz).value = r[1];
      $('[data-q="lights"]', quiz).value = r[2];
      renderQuiz();
      goal('room_click', { room: r[0] });
    });
  }

  /* ---------- Phone mask + lead forms ---------- */
  function digits(v) { return String(v || '').replace(/\D/g, ''); }
  function normalizePhone(v) {
    var d = digits(v);
    if (d.length === 11 && (d[0] === '8' || d[0] === '7')) d = '7' + d.slice(1);
    else if (d.length === 10 && d[0] === '9') d = '7' + d;
    return /^79\d{9}$/.test(d) ? '+' + d : null;
  }
  function maskPhone(input) {
    input.addEventListener('input', function () {
      var d = digits(input.value);
      if (!d) { input.value = ''; return; }
      if (d[0] === '8') d = '7' + d.slice(1);
      if (d[0] !== '7') d = '7' + d;
      d = d.slice(0, 11);
      var out = '+7';
      if (d.length > 1) out += ' (' + d.slice(1, 4);
      if (d.length >= 4) out += ')';
      if (d.length > 4) out += ' ' + d.slice(4, 7);
      if (d.length > 7) out += '-' + d.slice(7, 9);
      if (d.length > 9) out += '-' + d.slice(9, 11);
      input.value = out;
      input.removeAttribute('aria-invalid');
    });
  }
  function utm() {
    var p = new URLSearchParams(location.search), out = {};
    ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'yclid'].forEach(function (k) { if (p.get(k)) out[k] = p.get(k); });
    return out;
  }

  $$('form[data-lead]').forEach(function (form) {
    var input = $('input[name="phone"]', form);
    var btn = $('button[type="submit"]', form);
    var msg = $('.form-msg', form);
    maskPhone(input);
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var source = form.getAttribute('data-lead');
      var phone = normalizePhone(input.value);
      msg.className = 'form-msg';
      if (!phone) {
        input.setAttribute('aria-invalid', 'true');
        msg.classList.add('form-msg--err');
        msg.textContent = 'Проверьте номер: нужен мобильный, например +7 (918) 123-45-67.';
        input.focus();
        return;
      }
      var payload = {
        phone: phone,
        website: ($('input[name="website"]', form) || {}).value || '',
        source: source,
        page: location.href,
        utm: utm(),
        details: source === 'quiz'
          ? { area: q.area, lights: q.lights, when: WHEN[q.when], gift: GIFTS[q.gift] || '', estimate: Math.round(turnkey(q.area, q.lights)) }
          : { texture: calc.tex, area: calc.area, lights: calc.lights, estimate: Math.round(turnkey(calc.area, calc.lights, calc.tex)) }
      };
      if (!cfg.leadEndpoint) {
        msg.classList.add('form-msg--err');
        msg.innerHTML = 'Онлайн-заявки скоро заработают. Пока позвоните: <a href="tel:+79182383059">8 918 238 30 59</a>.';
        console.info('Lead (endpoint not set yet):', payload);
        return;
      }
      btn.disabled = true;
      var label = btn.textContent;
      btn.textContent = 'Отправляем…';
      fetch(cfg.leadEndpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) })
        .then(function (r) {
          if (!r.ok) return r.json().catch(function () { return {}; }).then(function (j) { throw new Error(j.error || ('HTTP ' + r.status)); });
          msg.classList.add('form-msg--ok');
          msg.textContent = 'Спасибо! Игорь перезвонит в ближайшее время.';
          form.reset();
          goal('lead_sent', { source: source });
        })
        .catch(function (err) {
          console.error('Lead send failed:', err);
          msg.classList.add('form-msg--err');
          msg.innerHTML = 'Не получилось отправить (' + esc(err.message) + '). Позвоните: <a href="tel:+79182383059">8 918 238 30 59</a>.';
        })
        .then(function () { btn.disabled = false; btn.textContent = label; });
    });
  });

  /* ---------- Messengers ---------- */
  var M = cfg.messengers || {};
  $$('[data-messenger]').forEach(function (a) {
    var url = M[a.getAttribute('data-messenger')];
    if (url) {
      a.href = url; a.target = '_blank'; a.rel = 'noopener';
      a.addEventListener('click', function () { goal('messenger_click', { messenger: a.getAttribute('data-messenger') }); });
    } else {
      a.classList.add('is-off');
      a.addEventListener('click', function (e) { e.preventDefault(); toast('Ссылку на мессенджер добавим после согласования. Пока звоните: 8 918 238 30 59'); });
    }
  });
  $$('a[href^="tel:"]').forEach(function (a) { a.addEventListener('click', function () { goal('phone_click'); }); });

  /* ---------- Mobile menu ---------- */
  var burger = $('.header__burger'), nav = $('#nav');
  if (burger && nav) {
    burger.addEventListener('click', function () {
      var open = nav.classList.toggle('is-open');
      burger.setAttribute('aria-expanded', String(open));
    });
    nav.addEventListener('click', function (e) {
      if (e.target.closest('a')) { nav.classList.remove('is-open'); burger.setAttribute('aria-expanded', 'false'); }
    });
  }

  /* ---------- Terms from config ---------- */
  if (cfg.warrantyYears) {
    var wy = Number(cfg.warrantyYears);
    setText('[data-warranty-years]', wy + ' ' + plural(wy, 'год', 'года', 'лет'));
  }
  if (cfg.hours) setText('[data-hours]', cfg.hours);
  var legal = cfg.legal || {}, legalEl = $('[data-legal]');
  if (legalEl && legal.name && /^\d{10,12}$/.test(String(legal.inn || ''))) {
    legalEl.innerHTML = esc(legal.name) + ', ИНН ' + esc(legal.inn) +
      ' · <a href="https://egrul.nalog.ru/" target="_blank" rel="noopener">Проверить ИП</a>';
    legalEl.hidden = false;
  }

  /* ---------- Gallery lightbox ---------- */
  var lb = $('[data-lightbox]');
  var shots = $$('#works .work img');
  if (lb && shots.length) {
    var lbImg = $('img', lb), lbCap = $('figcaption', lb), lbIdx = 0, lbReturn = null;
    var show = function (i) {
      lbIdx = (i + shots.length) % shots.length;
      var src = shots[lbIdx];
      lbImg.src = src.currentSrc || src.src;
      lbImg.alt = src.alt;
      lbCap.textContent = src.alt + ' · ' + (lbIdx + 1) + ' из ' + shots.length;
    };
    var openLb = function (i) {
      lbReturn = document.activeElement;
      show(i);
      lb.hidden = false;
      document.body.classList.add('no-scroll');
      $('[data-lb="close"]', lb).focus();
      goal('gallery_open');
    };
    var closeLb = function () {
      lb.hidden = true;
      document.body.classList.remove('no-scroll');
      if (lbReturn && lbReturn.focus) lbReturn.focus();
    };
    shots.forEach(function (img, i) {
      var fig = img.closest('.work');
      fig.setAttribute('tabindex', '0');
      fig.setAttribute('role', 'button');
      fig.setAttribute('aria-label', 'Открыть фото: ' + img.alt);
      fig.addEventListener('click', function () { openLb(i); });
      fig.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openLb(i); } });
    });
    lb.addEventListener('click', function (e) {
      var b = e.target.closest('[data-lb]');
      if (b) {
        var act = b.getAttribute('data-lb');
        if (act === 'close') closeLb(); else show(lbIdx + (act === 'next' ? 1 : -1));
      } else if (e.target === lb) closeLb();
    });
    document.addEventListener('keydown', function (e) {
      if (lb.hidden) return;
      if (e.key === 'Escape') closeLb();
      else if (e.key === 'ArrowRight') show(lbIdx + 1);
      else if (e.key === 'ArrowLeft') show(lbIdx - 1);
    });
    var tx = null;
    lb.addEventListener('touchstart', function (e) { tx = e.touches[0].clientX; }, { passive: true });
    lb.addEventListener('touchend', function (e) {
      if (tx === null) return;
      var dx = e.changedTouches[0].clientX - tx;
      if (Math.abs(dx) > 40) show(lbIdx + (dx < 0 ? 1 : -1));
      tx = null;
    });
  }

  setText('[data-year]', new Date().getFullYear());
})();
