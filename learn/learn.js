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
