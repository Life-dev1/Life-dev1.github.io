// /learn interactions: filters, Save / Got it (stored only in this browser),
// auto-scroll to the next card, and share links. No accounts, no tracking.
(function () {
  var KEY = 'yusan-learn-v1';
  var state = { learned: [], saved: [] };
  try {
    var parsed = JSON.parse(localStorage.getItem(KEY) || '{}');
    if (Array.isArray(parsed.learned)) state.learned = parsed.learned.map(Number);
    if (Array.isArray(parsed.saved)) state.saved = parsed.saved.map(Number);
  } catch (e) { /* private mode etc. — feed still works without storage */ }

  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {}
  }
  function has(list, id) { return state[list].indexOf(id) !== -1; }
  function toggle(list, id) {
    var i = state[list].indexOf(id);
    if (i === -1) state[list].push(id); else state[list].splice(i, 1);
    save();
    return i === -1;
  }

  var feed = document.getElementById('learn-feed');
  var cards = Array.prototype.slice.call(document.querySelectorAll('.learn-card[data-id]'));
  var filterBtns = Array.prototype.slice.call(document.querySelectorAll('.filter-btn'));
  var progress = document.getElementById('learn-progress');
  var empty = document.getElementById('learn-empty');
  var currentFilter = 'all';

  function visible(card) {
    var id = Number(card.getAttribute('data-id'));
    if (currentFilter === 'learned') return has('learned', id);
    if (currentFilter === 'saved') return has('saved', id);
    if (has('learned', id)) return false;
    if (currentFilter === 'all') return true;
    return card.getAttribute('data-category') === currentFilter;
  }

  function render() {
    var shown = 0;
    cards.forEach(function (card) {
      var id = Number(card.getAttribute('data-id'));
      var show = visible(card);
      card.hidden = !show;
      if (show) shown++;
      card.classList.toggle('is-learned', has('learned', id));
      var learnedBtn = card.querySelector('[data-action="learned"]');
      if (learnedBtn) learnedBtn.textContent = has('learned', id) ? 'Back to feed' : 'Got it';
      var savedBtn = card.querySelector('[data-action="saved"]');
      if (savedBtn) {
        savedBtn.textContent = has('saved', id) ? 'Saved' : 'Save';
        savedBtn.setAttribute('aria-pressed', has('saved', id) ? 'true' : 'false');
      }
    });
    if (empty) empty.hidden = shown !== 0;
    if (progress) {
      var total = cards.length;
      var learnedCount = state.learned.filter(function (id) {
        return cards.some(function (c) { return Number(c.getAttribute('data-id')) === id; });
      }).length;
      progress.textContent = learnedCount + ' learned · ' + (total - learnedCount) + ' to go';
    }
  }

  filterBtns.forEach(function (btn) {
    btn.addEventListener('click', function () {
      currentFilter = btn.getAttribute('data-filter');
      filterBtns.forEach(function (b) {
        var active = b === btn;
        b.classList.toggle('active', active);
        b.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
      render();
      if (feed) feed.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  });

  document.addEventListener('click', function (event) {
    var btn = event.target.closest('[data-action]');
    if (!btn) return;
    var action = btn.getAttribute('data-action');
    if (action === 'share') {
      var url = btn.getAttribute('data-url');
      var title = btn.getAttribute('data-title') || document.title;
      if (navigator.share) {
        navigator.share({ title: title, url: url }).catch(function () {});
      } else if (navigator.clipboard) {
        navigator.clipboard.writeText(url).then(function () {
          var old = btn.textContent;
          btn.textContent = 'Link copied';
          setTimeout(function () { btn.textContent = old; }, 1800);
        }).catch(function () { window.prompt('Copy this link:', url); });
      } else {
        window.prompt('Copy this link:', url);
      }
      return;
    }
    var id = Number(btn.getAttribute('data-id'));
    var card = btn.closest('.learn-card');
    if (action === 'saved') {
      toggle('saved', id);
      render();
      return;
    }
    if (action === 'learned') {
      var wasLearned = has('learned', id);
      // Find the next visible card before this one leaves the feed.
      var next = null;
      if (!wasLearned && feed) {
        var idx = cards.indexOf(card);
        for (var i = idx + 1; i < cards.length; i++) {
          if (visible(cards[i]) && Number(cards[i].getAttribute('data-id')) !== id) { next = cards[i]; break; }
        }
      }
      toggle('learned', id);
      render();
      if (next) {
        next.scrollIntoView({ behavior: 'smooth', block: 'start' });
      } else if (!wasLearned && feed) {
        var controls = document.querySelector('.learn-controls');
        if (controls) controls.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }
  });

  render();
})();

/* Flashcards deck (main /learn page only). Guess first, flip, swipe.
   Progress stays in this browser (yusan-learn-v1, shared with card pages). */
(function () {
  var deckEl = document.getElementById('flash-deck');
  var dataEl = document.getElementById('flash-data');
  if (!deckEl || !dataEl) return;
  var cards = JSON.parse(dataEl.textContent);
  var byId = {}; cards.forEach(function (c) { byId[c.id] = c; });
  var days = [];
  cards.forEach(function (c) { if (days.indexOf(c.day) === -1) days.push(c.day); });
  var todayDay = days[0];
  var KEY = 'yusan-learn-v1';
  var store = { learned: [], saved: [], guesses: {}, notYet: [], streak: 0, lastVisit: '' };
  try {
    var parsed = JSON.parse(localStorage.getItem(KEY) || '{}');
    ['learned', 'saved', 'notYet'].forEach(function (k) { if (Array.isArray(parsed[k])) store[k] = parsed[k].map(Number); });
    if (parsed.guesses && typeof parsed.guesses === 'object') store.guesses = parsed.guesses;
    if (parsed.streak) store.streak = parsed.streak;
    if (parsed.lastVisit) store.lastVisit = parsed.lastVisit;
  } catch (e) {}
  function save() { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch (e) {} }
  var todayStr = new Date().toDateString();
  var yesterdayStr = new Date(Date.now() - 864e5).toDateString();
  if (store.lastVisit === todayStr) { /* keep */ }
  else if (store.lastVisit === yesterdayStr) store.streak = (store.streak || 0) + 1;
  else store.streak = 1;
  store.lastVisit = todayStr; save();
  document.getElementById('flash-streak').textContent = 'Day streak: ' + store.streak;

  var progress = document.getElementById('flash-progress');
  var fill = document.getElementById('flash-progress-fill');
  var toast = document.getElementById('flash-toast');
  var overlay = document.getElementById('flash-overlay');
  var esc = function (s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var buzz = function (p) { try { navigator.vibrate && navigator.vibrate(p); } catch (e) {} };
  var toastTimer;
  function showToast(msg) { toast.textContent = msg; toast.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(function () { toast.classList.remove('show'); }, 2200); }
  var setColors = { 'Energy & materials': ['#0f766e', '#e0f2ef'], 'Outbreaks & risk': ['#8a1f3d', '#f7e3ea'], 'Food & health': ['#4d7c0f', '#ecf3dc'] };
  function has(list, id) { return store[list].indexOf(id) !== -1; }
  function setIn(list, id, on) {
    var i = store[list].indexOf(id);
    if (on && i === -1) store[list].push(id);
    if (!on && i !== -1) store[list].splice(i, 1);
    save();
  }
  /* Variable-reward order: rare/surprising first, then interleave sets. */
  function orderDay(dayCards) {
    var pool = dayCards.slice();
    var out = [];
    var rare = pool.filter(function (c) { return c.rare; });
    if (rare.length) { out.push(rare[0]); pool.splice(pool.indexOf(rare[0]), 1); }
    var lastSet = out.length ? out[0].set : '';
    while (pool.length) {
      var idx = pool.findIndex(function (c) { return c.set !== lastSet; });
      if (idx === -1) idx = 0;
      lastSet = pool[idx].set;
      out.push(pool.splice(idx, 1)[0]);
    }
    return out;
  }
  var currentDay = todayDay;
  var deckCards = [];
  function dayLabel(day) {
    if (day === todayDay) return 'today';
    var d = new Date(day + 'T12:00:00');
    return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  }
  function missed() {
    return deckCards.filter(function (c) {
      var g = store.guesses[c.id];
      return has('notYet', c.id) || (g !== undefined && g !== c.answer);
    });
  }
  function renderDeck(day) {
    currentDay = day;
    deckCards = orderDay(cards.filter(function (c) { return c.day === day; }));
    var setTotals = {};
    deckCards.forEach(function (c) { setTotals[c.set] = (setTotals[c.set] || 0) + 1; });
    deckEl.innerHTML = deckCards.map(function (c, i) {
      var next = deckCards[i + 1];
      var colors = setColors[c.set] || ['#b45309', '#f7ead9'];
      var setIndex = deckCards.slice(0, i + 1).filter(function (x) { return x.set === c.set; }).length;
      var guess = store.guesses[c.id];
      var guessed = guess !== undefined;
      var options = c.options.map(function (o, j) {
        var cls = '';
        if (guessed && j === guess) cls = guess === c.answer ? ' chosen-correct' : ' chosen-wrong';
        else if (guessed && j === c.answer) cls = ' was-answer';
        return '<button type="button" class="flash-option' + cls + '" data-opt="' + j + '"' + (guessed ? ' disabled' : '') + '>' + esc(o) + '</button>';
      }).join('');
      var verdict = guessed
        ? '<p class="flash-verdict show ' + (guess === c.answer ? 'good' : 'bad') + '" data-verdict>' +
          (guess === c.answer ? 'You called it. Here’s the mechanism:' : 'Not quite — it’s “' + esc(c.options[c.answer]) + '”. Here’s why:') + '</p>'
        : '<p class="flash-verdict" data-verdict></p>';
      return '<section class="flash-slide" data-index="' + i + '">' +
        '<article class="flash-card' + (c.rare ? ' rare' : '') + '" style="--set-color:' + colors[0] + ';--set-soft:' + colors[1] + '" tabindex="0" role="button" aria-label="Flashcard ' + (i + 1) + ': ' + esc(c.question) + '" aria-expanded="false">' +
        '<div class="flash-inner">' +
        '<div class="flash-face front">' +
          '<div class="flash-meta"><p class="label">' + esc(c.category) + ' · ' + esc(c.date) + ' · #' + c.id + '</p>' + (c.rare ? '<span class="flash-rare-badge">Rare find</span>' : '') + '</div>' +
          '<div><span class="flash-set-chip">Set: ' + esc(c.set) + ' · ' + setIndex + ' of ' + setTotals[c.set] + '</span></div>' +
          '<div class="flash-front-main"><h2>' + esc(c.question) + '</h2><p class="flash-teaser">' + esc(c.teaser) + '</p>' +
          '<p class="flash-guess-label">Take a guess</p><div class="flash-options">' + options + '</div></div>' +
          '<div class="flash-front-foot">' +
          (next ? '<p class="flash-next">Next up: a <strong>' + esc(next.category) + '</strong> card · ' + esc(next.set) + '</p>' : '<p class="flash-next">Last card of this batch.</p>') +
          '<div class="flash-front-actions"><button type="button" class="flash-tap" data-act="reveal">Tap to reveal</button><span class="flash-swipe">Swipe up<br>for next card ↑</span></div>' +
          '</div></div>' +
        '<div class="flash-face back">' +
          '<div class="flash-meta"><p class="label">' + esc(c.category) + ' · #' + c.id + ' · tap card to flip back</p>' + (c.rare ? '<span class="flash-rare-badge">Rare find</span>' : '') + '</div>' +
          '<h3>' + esc(c.title) + '</h3>' + verdict +
          '<div class="flash-back-scroll"><p>' + esc(c.body) + '</p>' +
          '<div class="flash-why"><p class="label">Why it matters</p><p>' + esc(c.why) + '</p></div>' +
          '<p class="flash-takeaway"><span>Takeaway</span>' + esc(c.takeaway) + '</p>' +
          '<p class="flash-source">Source: <a href="' + esc(c.sourceUrl) + '" target="_blank" rel="noopener noreferrer">' + esc(c.sourceName) + '</a> · <a href="' + esc(c.url) + '">Open card page</a></p></div>' +
          '<div class="flash-actions">' +
          '<button type="button" class="flash-btn primary" data-act="got">' + (has('learned', c.id) ? 'Got it ✓' : 'Got it →') + '</button>' +
          '<button type="button" class="flash-btn" data-act="notyet">Not yet</button>' +
          '<button type="button" class="flash-btn" data-act="save" aria-pressed="' + has('saved', c.id) + '">' + (has('saved', c.id) ? 'Saved' : 'Save') + '</button>' +
          '<button type="button" class="flash-btn" data-act="share">Share</button>' +
          '</div></div>' +
        '</div></article></section>';
    }).join('') +
    '<section class="flash-slide" data-index="' + deckCards.length + '"><div class="flash-done">' +
      '<p class="label">' + (currentDay === todayDay ? 'Today’s batch complete' : 'End of the ' + dayLabel(currentDay) + ' batch') + '</p>' +
      '<h2>' + (currentDay === todayDay ? 'That’s the scroll, done.' : 'That batch, done.') + '</h2>' +
      '<p>' + (currentDay === todayDay ? deckCards.length + ' cards, finished. Come back tomorrow for the next batch — finishing is the habit.' : 'Keep browsing older batches, or head back to today.') + '</p>' +
      '<div class="flash-done-stats"><span><strong id="flash-done-got">0</strong>got it</span><span><strong id="flash-done-guess">0</strong>guessed right</span><span><strong>' + store.streak + '</strong>day streak</span></div>' +
      '<p id="flash-review-note"></p>' +
      '<div class="flash-done-actions">' +
      '<button type="button" class="flash-btn primary" id="flash-review-btn">Review the ones that fooled me</button>' +
      '<button type="button" class="flash-btn" id="flash-restart-btn">Scroll this batch again</button>' +
      '<button type="button" class="flash-btn" id="flash-browse-btn">Browse the archive</button>' +
      (currentDay !== todayDay ? '<button type="button" class="flash-btn primary" id="flash-today-btn">Back to today</button>' : '') +
      '</div></div></section>';
    deckEl.scrollTop = 0;
    var app = document.querySelector('.flash-app');
    if (app) window.scrollTo(0, app.offsetTop - 64);
    updateProgress(0);
    updateDone();
  }
  function updateProgress(i) {
    progress.textContent = i >= deckCards.length
      ? (currentDay === todayDay ? 'Done for today' : 'Batch done')
      : (i + 1) + ' / ' + deckCards.length + ' ' + dayLabel(currentDay);
    fill.style.width = (Math.min(i, deckCards.length - 1) + 1) / deckCards.length * 100 + '%';
    if (i >= deckCards.length) fill.style.width = '100%';
  }
  function updateDone() {
    var got = document.getElementById('flash-done-got');
    if (!got) return;
    got.textContent = deckCards.filter(function (c) { return has('learned', c.id); }).length;
    document.getElementById('flash-done-guess').textContent =
      deckCards.filter(function (c) { return store.guesses[c.id] === c.answer; }).length;
    var m = missed();
    var note = document.getElementById('flash-review-note');
    var btn = document.getElementById('flash-review-btn');
    if (m.length) {
      note.textContent = m.length + ' card' + (m.length > 1 ? 's' : '') + ' will resurface for review — spaced repetition, not failure.';
      btn.style.display = '';
    } else {
      note.textContent = 'Nothing missed. Clean sweep.';
      btn.style.display = 'none';
    }
  }
  function goTo(i) {
    var el = deckEl.children[Math.max(0, Math.min(deckCards.length, i))];
    if (el) deckEl.scrollTo({ top: el.offsetTop, behavior: 'smooth' });
  }
  function flip(card, on) {
    card.classList.toggle('flipped', on);
    card.setAttribute('aria-expanded', String(on));
    buzz(12);
  }
  async function shareCard(c) {
    var text = c.title + ' — ' + c.takeaway + '\n\nFrom today’s Knowledge Doomscroll: https://yusan.me' + c.url;
    try {
      if (navigator.share) { await navigator.share({ title: c.title, text: text, url: 'https://yusan.me' + c.url }); return; }
      throw new Error('no share');
    } catch (e) {
      try { await navigator.clipboard.writeText(text); showToast('Copied — paste it anywhere to share'); }
      catch (e2) { showToast('Share not available in this browser'); }
    }
  }
  /* Archive sheet */
  var list = document.getElementById('flash-archive-list');
  list.innerHTML = days.map(function (day) {
    var n = cards.filter(function (c) { return c.day === day; }).length;
    var first = cards.find(function (c) { return c.day === day; });
    var label = (day === todayDay ? 'Today · ' : '') + first.date;
    return '<button type="button" class="flash-archive-item" data-day="' + day + '"><strong>' + esc(label) + '</strong><span>' + n + ' cards</span></button>';
  }).join('');
  document.getElementById('flash-archive-btn').addEventListener('click', function () { overlay.hidden = false; overlay.querySelector('.flash-sheet').scrollTop = 0; });
  document.getElementById('flash-archive-close').addEventListener('click', function () { overlay.hidden = true; });
  overlay.addEventListener('click', function (e) {
    var item = e.target.closest('[data-day]');
    if (item) { overlay.hidden = true; renderDeck(item.getAttribute('data-day')); buzz(10); }
    else if (e.target === overlay) overlay.hidden = true;
  });
  /* Finger-tilt + drag-to-flip */
  var drag = null, suppressClick = false;
  function tilt(card, e) {
    var r = card.getBoundingClientRect();
    var px = (e.clientX - r.left) / r.width - .5, py = (e.clientY - r.top) / r.height - .5;
    card.style.transform = 'perspective(900px) rotateY(' + (px * 10) + 'deg) rotateX(' + (-py * 8) + 'deg) scale(.985) translateY(3px)';
  }
  deckEl.addEventListener('pointerdown', function (e) {
    var card = e.target.closest('.flash-card');
    if (!card || e.target.closest('button,a,.flash-back-scroll')) return;
    drag = { card: card, x: e.clientX, y: e.clientY, base: card.classList.contains('flipped') ? 180 : 0, moved: false, flipping: false, angle: 0 };
    tilt(card, e);
  });
  deckEl.addEventListener('pointermove', function (e) {
    if (!drag) return;
    var dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.flipping && Math.abs(dx) > 14 && Math.abs(dx) > Math.abs(dy) * 1.4) {
      drag.flipping = true;
      drag.card.querySelector('.flash-inner').style.transition = 'none';
    }
    if (drag.flipping) {
      drag.moved = true;
      var w = drag.card.getBoundingClientRect().width;
      drag.angle = Math.max(0, Math.min(180, drag.base + (drag.base === 0 ? dx / w * 180 : -dx / w * 180)));
      drag.card.querySelector('.flash-inner').style.transform = 'rotateY(' + drag.angle + 'deg)';
      drag.card.style.transform = 'perspective(900px) scale(.99)';
    } else if (Math.abs(dx) + Math.abs(dy) > 4) { drag.moved = true; tilt(drag.card, e); }
  });
  function endDrag() {
    if (!drag) return;
    var d = drag; drag = null;
    d.card.style.transform = '';
    d.card.classList.remove('pressing');
    if (d.flipping) {
      var inner = d.card.querySelector('.flash-inner');
      inner.style.transition = ''; inner.style.transform = '';
      flip(d.card, d.base === 0 ? d.angle > 70 : d.angle < 110);
      suppressClick = true; setTimeout(function () { suppressClick = false; }, 80);
    } else if (d.moved) { suppressClick = true; setTimeout(function () { suppressClick = false; }, 80); }
  }
  deckEl.addEventListener('pointerup', endDrag);
  deckEl.addEventListener('pointercancel', endDrag);
  deckEl.addEventListener('click', function (e) {
    if (suppressClick) return;
    if (e.target.closest('a')) return;
    if (e.target.id === 'flash-restart-btn') { buzz(10); goTo(0); return; }
    if (e.target.id === 'flash-browse-btn') { overlay.hidden = false; overlay.querySelector('.flash-sheet').scrollTop = 0; return; }
    if (e.target.id === 'flash-today-btn') { renderDeck(todayDay); return; }
    if (e.target.id === 'flash-review-btn') {
      var m = missed(); if (!m.length) return;
      var i = deckCards.indexOf(m[0]);
      flip(deckEl.children[i].querySelector('.flash-card'), false);
      buzz([10, 40, 10]); goTo(i);
      showToast('Review: your answer is marked — flip to check the mechanism');
      return;
    }
    var slide = e.target.closest('.flash-slide'), card = e.target.closest('.flash-card');
    if (!card || !slide) return;
    var idx = +slide.getAttribute('data-index'), c = deckCards[idx];
    var opt = e.target.closest('.flash-option');
    if (opt) {
      e.stopPropagation();
      if (store.guesses[c.id] !== undefined) { flip(card, true); return; }
      var pick = +opt.getAttribute('data-opt');
      store.guesses[c.id] = pick;
      var correct = pick === c.answer;
      setIn('notYet', c.id, !correct); save();
      card.querySelectorAll('.flash-option').forEach(function (o, j) {
        o.disabled = true;
        if (j === pick) o.classList.add(correct ? 'chosen-correct' : 'chosen-wrong');
        else if (j === c.answer) o.classList.add('was-answer');
      });
      var v = card.querySelector('[data-verdict]');
      v.textContent = correct ? 'You called it. Here’s the mechanism:' : 'Not quite — it’s “' + c.options[c.answer] + '”. Here’s why:';
      v.className = 'flash-verdict show ' + (correct ? 'good' : 'bad');
      buzz(correct ? [12, 50, 12] : [30, 40, 30]);
      flip(card, true); updateDone();
      return;
    }
    var btn = e.target.closest('button');
    if (btn) {
      e.stopPropagation();
      var act = btn.getAttribute('data-act');
      if (act === 'reveal') { flip(card, true); return; }
      if (act === 'save') {
        var on = !has('saved', c.id);
        setIn('saved', c.id, on);
        btn.setAttribute('aria-pressed', String(on));
        btn.textContent = on ? 'Saved' : 'Save'; buzz(10);
      }
      if (act === 'share') shareCard(c);
      if (act === 'got') {
        setIn('learned', c.id, true); setIn('notYet', c.id, false);
        btn.textContent = 'Got it ✓'; buzz([12, 50, 12]); updateDone(); goTo(idx + 1);
      }
      if (act === 'notyet') {
        setIn('notYet', c.id, true); setIn('learned', c.id, false);
        buzz(20); showToast('Queued to resurface — that’s how it sticks'); updateDone(); goTo(idx + 1);
      }
      return;
    }
    flip(card, !card.classList.contains('flipped'));
  });
  deckEl.addEventListener('keydown', function (e) {
    var card = e.target.closest('.flash-card'); if (!card) return;
    if ((e.key === 'Enter' || e.key === ' ') && !e.target.closest('button')) {
      e.preventDefault(); flip(card, !card.classList.contains('flipped'));
    }
  });
  var ticking = false;
  deckEl.addEventListener('scroll', function () {
    if (ticking) return; ticking = true;
    requestAnimationFrame(function () {
      var i = Math.max(0, Math.min(deckCards.length, Math.round(deckEl.scrollTop / deckEl.clientHeight)));
      updateProgress(i);
      if (i >= deckCards.length) updateDone();
      ticking = false;
    });
  }, { passive: true });
  renderDeck(todayDay);
})();
