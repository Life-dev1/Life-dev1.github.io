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
  var mobileFeed = feed && window.matchMedia('(max-width: 640px)');
  if (mobileFeed && mobileFeed.matches) document.documentElement.classList.add('learn-snap');

  function setFlipped(card, flipped) {
    card.classList.toggle('is-flipped', flipped);
    var front = card.querySelector('.flip-front');
    var back = card.querySelector('.flip-back');
    var reel = mobileFeed && mobileFeed.matches;
    if (front) {
      front.toggleAttribute('inert', !!reel && flipped);
      if (reel) front.setAttribute('aria-hidden', flipped ? 'true' : 'false');
      else front.removeAttribute('aria-hidden');
    }
    if (back) {
      back.toggleAttribute('inert', !!reel && !flipped);
      if (reel) back.setAttribute('aria-hidden', flipped ? 'false' : 'true');
      else back.removeAttribute('aria-hidden');
    }
    card.querySelectorAll('[data-action="flip"]').forEach(function (b) {
      b.setAttribute('aria-expanded', flipped ? 'true' : 'false');
    });
  }
  cards.forEach(function (card) {
    if (card.classList.contains('learn-flip-card')) setFlipped(card, false);
  });

  function scrollToCard(el) {
    if (!el) return;
    if (mobileFeed && mobileFeed.matches) {
      var target = function () {
        var header = document.querySelector('.site-header');
        var controls = document.querySelector('.learn-controls');
        var offset = (header ? header.offsetHeight : 64) +
          (controls ? controls.offsetHeight : 0);
        return el.getBoundingClientRect().top + window.scrollY - offset;
      };
      // Instant, not smooth: a smooth scroll gets pulled back by
      // scroll-snap proximity and lands short of the card.
      window.scrollTo({ top: target(), behavior: 'instant' });
      // Browser chrome resizing (100dvh) can shift the landing spot as
      // it collapses; correct after it settles, but only while still
      // near the target so a user swipe is never fought.
      [350, 900].forEach(function (delay) {
        setTimeout(function () {
          var top = target();
          var off = Math.abs(window.scrollY - top);
          if (off > 2 && off < 180) {
            window.scrollTo({ top: top, behavior: 'instant' });
          }
        }, delay);
      });
    } else {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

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
      card.querySelectorAll('[data-action="learned"]').forEach(function (learnedBtn) {
        learnedBtn.textContent = has('learned', id) ? 'Back to feed' : 'Got it';
      });
      card.querySelectorAll('[data-action="saved"]').forEach(function (savedBtn) {
        savedBtn.textContent = has('saved', id) ? 'Saved' : 'Save';
        savedBtn.setAttribute('aria-pressed', has('saved', id) ? 'true' : 'false');
      });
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
      if (feed) scrollToCard(cards.filter(visible)[0] || feed);
    });
  });

  document.addEventListener('click', function (event) {
    var btn = event.target.closest('[data-action]');
    if (!btn) {
      // Tap anywhere else on a mobile flip card to flip it.
      if (mobileFeed && mobileFeed.matches && !event.target.closest('a, button')) {
        var tapCard = event.target.closest('.learn-flip-card');
        if (tapCard) setFlipped(tapCard, !tapCard.classList.contains('is-flipped'));
      }
      return;
    }
    var action = btn.getAttribute('data-action');
    if (action === 'flip') {
      var flipCard = btn.closest('.learn-flip-card');
      if (flipCard) setFlipped(flipCard, !flipCard.classList.contains('is-flipped'));
      return;
    }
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
        if (next.classList.contains('learn-flip-card')) setFlipped(next, false);
        scrollToCard(next);
      } else if (!wasLearned && feed) {
        var controls = document.querySelector('.learn-controls');
        if (controls) controls.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }
  });

  var startBtn = document.getElementById('learn-start');
  if (startBtn) {
    startBtn.addEventListener('click', function () {
      var first = cards.filter(visible)[0];
      if (first) scrollToCard(first);
      else if (feed) feed.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }

  var position = document.getElementById('learn-position');
  if (position && mobileFeed && mobileFeed.matches && 'IntersectionObserver' in window) {
    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        var shown = cards.filter(visible);
        var idx = shown.indexOf(entry.target);
        if (idx === -1) { position.hidden = true; return; }
        position.textContent = (idx + 1) + ' / ' + shown.length;
        position.hidden = false;
      });
    }, { threshold: 0.6 });
    cards.forEach(function (card) { observer.observe(card); });
  }

  render();
})();
