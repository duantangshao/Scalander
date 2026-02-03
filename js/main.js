window.__BUILD_ID__ = "202602031147";
// main.js - app boot + tools menu + scope sheet + save/delete logic
window.APP_VERSION = window.APP_VERSION || "202602031147";
window.toggleToolsMenu = function toggleToolsMenu() {
  const m = document.getElementById('toolsMenu');
  m.style.display = (m.style.display === 'block') ? 'none' : 'block';
};

window.hideToolsMenu = function hideToolsMenu() {
  document.getElementById('toolsMenu').style.display = 'none';
};

window.pickSeriesScope = function pickSeriesScope(actionLabel) {
  return new Promise((resolve) => {
    const overlay = document.getElementById('scopeSheet');
    const title   = document.getElementById('scopeSheetTitle');
    const btnSingle = document.getElementById('btnScopeSingle');
    const btnFuture = document.getElementById('btnScopeFuture');
    const btnCancel = document.getElementById('btnScopeCancel');

    title.textContent = `繰り返し予定を${actionLabel}`;

    const cleanup = (val) => {
      overlay.style.display = 'none';
      overlay.onclick = null;
      btnSingle.onclick = null;
      btnFuture.onclick = null;
      btnCancel.onclick = null;
      resolve(val);
    };

    overlay.style.display = 'flex';

    overlay.onclick = (e) => { if (e.target === overlay) cleanup('cancel'); };
    btnSingle.onclick = () => cleanup('single');
    btnFuture.onclick = () => cleanup('future');
    btnCancel.onclick = () => cleanup('cancel');
  });
};

window.saveEvent = async function saveEvent() {
  const id = document.getElementById('evtId').value;
  const isPrivate = document.getElementById('chkPrivate')?.checked || false;
  let title = document.getElementById('inpTitle').value.trim();
  if (!title && !isPrivate) return alert('タイトルを入力してください');
  if (!title && isPrivate) title = '非公開';

  const dateStr = document.getElementById('evtDate').value;
  const isPeriod  = document.getElementById('chkAllDay').checked; // 期間指定
  const startDate = isPeriod ? (document.getElementById('inpStartDate')?.value || dateStr) : dateStr;
  const endDate   = isPeriod ? (document.getElementById('inpEndDate')?.value || startDate) : dateStr;
  let sd = startDate, ed = endDate;
  if (sd && ed && ed < sd) { const tmp = sd; sd = ed; ed = tmp; }

  let repeat   = document.getElementById('selRepeat').value;
  if (isPeriod) repeat = 'none';
  const startVal = isPeriod ? '' : document.getElementById('inpStart').value;
  const endVal   = isPeriod ? '' : document.getElementById('inpEnd').value;

  const base = {
    title,
    isPrivate,
    start: startVal,
    end: endVal,
    loc: document.getElementById('inpLoc').value,
    prio: window.form.prio,
    color: window.form.color,
    icon: window.form.icon,
    allDay: isPeriod, // keep legacy field
    isPeriod,
    startDate: sd,
    endDate: ed,
    repeat
  };

  if (id) {
    const idx = window.state.events.findIndex(e => e.id === id);
    if (idx < 0) return;

    const cur = window.state.events[idx];

    if (cur.seriesId) {
      const scope = await window.pickSeriesScope('変更しますか？');
      if (scope === 'cancel') return;

      if (scope === 'single') {
        window.state.events[idx] = { ...cur, ...base, id, date: sd };
      } else {
        const sid = cur.seriesId;
        window.state.events = window.state.events.map(e => {
          if (e.seriesId === sid && e.date >= dateStr) return { ...e, ...base };
          return e;
        });
      }

      window.saveData(); window.closeModal(); window.render();
      return;
    }

    window.state.events[idx] = { ...cur, ...base, id, date: sd };
    window.saveData(); window.closeModal(); window.render();
    return;
  }

  if (repeat && repeat !== 'none') {
    const seriesId = window.newId();
    const dates = window.genRepeatDates(dateStr, repeat);
    dates.forEach(ds => {
      // IMPORTANT: for repeated instances, startDate/endDate must be the instance date.
      // Otherwise loadData() migration will anchor everything to the original startDate.
      window.state.events.push({ ...base, startDate: ds, endDate: ds, date: ds, id: window.newId(), seriesId });
    });
  } else {
    window.state.events.push({ id: window.newId(), seriesId: '', date: dateStr, ...base });
  }

  window.saveData(); window.closeModal(); window.render();
};

window.delEvent = async function delEvent() {
  const id = document.getElementById('evtId').value;
  const evt = window.state.events.find(e => e.id === id);
  if (!evt) return;

  if (evt.seriesId) {
    const scope = await window.pickSeriesScope('削除しますか？');
    if (scope === 'cancel') return;

    if (scope === 'single') {
      window.state.events = window.state.events.filter(e => e.id !== id);
    } else {
      const sid = evt.seriesId;
      const dateStr = evt.date;
      window.state.events = window.state.events.filter(e => !(e.seriesId === sid && e.date >= dateStr));
    }

    window.saveData(); window.closeModal(); window.render();
    return;
  }

  if (!confirm('削除しますか？')) return;
  window.state.events = window.state.events.filter(e => e.id !== id);
  window.saveData(); window.closeModal(); window.render();
};

document.addEventListener('DOMContentLoaded', () => {
  // main init
  window.loadData();
  window.initEmojis();
  window.initTimePickerDOM();
  window.bindImportInput();
  window.render();
  window.ensureFirebase();

  // show version in tools menu (if present)
  const vEl = document.getElementById('menuVersion');
  if (vEl) vEl.textContent = 'Version: ' + (window.APP_VERSION || '—');


  // tools menu: stop propagation so menu item clicks won't be intercepted by any document-level handlers
  const toolsMenu = document.getElementById('toolsMenu');
  if (toolsMenu) {
    // Robust handlers for iOS/WebView:
    // - Run actions on touchend to avoid delayed/ghost click.
    // - Also support pointerup/click as fallbacks.
    // - Deduplicate across event types.
    let _lastActionAt = 0;
    const runOnce = (fn) => {
      const now = Date.now();
      if (now - _lastActionAt < 450) return;
      _lastActionAt = now;
      try { fn(); } catch (err) { console.error(err); }
    };

    const handleMenuActivate = (e) => {
      const btn = e.target.closest('button.menu-item[data-action]');
      if (!btn) return;

      // Cancel synthetic click and allow immediate UI updates.
      if (e.cancelable) e.preventDefault();
      e.stopPropagation();

      const act = btn.dataset.action;
      runOnce(() => {
        switch (act) {
          case 'backup':
            window.backupJASO();
            window.hideToolsMenu();
            break;
          case 'import':
            window.triggerImportJASO();
            window.hideToolsMenu();
            break;
          case 'login':
          case 'logout':
          case 'cloudBackup':
          case 'cloudRestore': {
            // Hide menu first, then open modal/async UI on next tick.
            // This avoids Chrome/Safari occasionally deferring overlay paint until a later interaction.
            window.hideToolsMenu();
            const run = () => {
              try {
                if (act === 'login') window.openAuth();
                else if (act === 'logout') window.authLogout();
                else if (act === 'cloudBackup') window.cloudBackup();
                else if (act === 'cloudRestore') window.cloudRestore();
              } catch (e) { console.error(e); }
            };
            // next macrotask + next frame = very reliable immediate paint
            setTimeout(() => requestAnimationFrame(run), 0);
            break;
          }
        }
      });
    };

    // Stop propagation early
    const stopIt = (e) => e.stopPropagation();
    toolsMenu.addEventListener('pointerdown', stopIt);
    toolsMenu.addEventListener('touchstart', stopIt, { passive: true });

    // Activate on touchend (primary fix for delayed click on iOS)
    toolsMenu.addEventListener('touchend', handleMenuActivate, { passive: false });
    // Fallbacks
    toolsMenu.addEventListener('pointerup', handleMenuActivate);
    toolsMenu.addEventListener('click', handleMenuActivate);
  }

  const btnMore = document.getElementById('btnMore');
  if (btnMore) {
    let _lastMoreAt = 0;
    const toggleOnce = (e) => {
      if (e.cancelable) e.preventDefault();
      e.stopPropagation();
      const now = Date.now();
      if (now - _lastMoreAt < 450) return;
      _lastMoreAt = now;
      window.toggleToolsMenu();
    };
    btnMore.addEventListener('pointerdown', (e) => e.stopPropagation());
    btnMore.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });
    btnMore.addEventListener('touchend', toggleOnce, { passive: false });
    btnMore.addEventListener('pointerup', toggleOnce);
    btnMore.addEventListener('click', toggleOnce);
  }

// tools menu outside click
  const dismissToolsMenu = (e) => {
    const m = document.getElementById('toolsMenu');
    if (!m) return;
    if (m.style.display !== 'block') return;
    if (m.contains(e.target)) return;
    if (e.target.closest('#btnMore')) return;
    window.hideToolsMenu();
  };
  document.addEventListener('pointerdown', dismissToolsMenu);
  document.addEventListener('click', dismissToolsMenu);

  // modal click to close
  const modal = document.getElementById('modal');
  if (modal) {
    modal.onclick = (e) => { if(e.target===modal) window.closeModal(); };
  }

  // search modal click to close
  const searchModal = document.getElementById('searchModal');
  if (searchModal) {
    searchModal.onclick = (e) => { if (e.target === searchModal) window.closeSearch(); };
  }

  // auth modal click to close
  const authModal = document.getElementById('authModal');
  if (authModal) {
    authModal.onclick = (e) => { if (e.target === authModal) window.closeAuth(); };
  }
});

// ===== iOS-style modal: replacements for alert()/confirm() =====
(function () {
  function els() {
    const modal = document.getElementById('iosModal');
    const titleEl = document.getElementById('iosTitle');
    const msgEl = document.getElementById('iosMsg');
    const actionsEl = document.getElementById('iosActions');
    return { modal, titleEl, msgEl, actionsEl };
  }

  function hasContainer() {
    const { modal, titleEl, msgEl, actionsEl } = els();
    return !!(modal && titleEl && msgEl && actionsEl);
  }

  function show({ title = '', message = '', buttons = [] }) {
    return new Promise((resolve) => {
      const { modal, titleEl, msgEl, actionsEl } = els();

      // If container is missing (e.g., scripts loaded before modal DOM),
      // do NOT auto-confirm. Fall back to native dialogs.
      if (!modal || !titleEl || !msgEl || !actionsEl) {
        if (buttons.length >= 2) {
          resolve(confirm(message));
        } else {
          alert(message);
          resolve(true);
        }
        return;
      }

      titleEl.textContent = title || '';
      titleEl.style.display = title ? 'block' : 'none';
      msgEl.textContent = message || '';
      actionsEl.innerHTML = '';

      buttons.forEach((b) => {
        const btn = document.createElement('button');
        btn.className = `ios-btn ${b.className || ''}`.trim();
        btn.textContent = b.text || 'OK';
        btn.addEventListener('click', () => {
          modal.style.display = 'none';
          resolve(b.value);
        });
        actionsEl.appendChild(btn);
      });

      // Default single OK button
      if (!buttons.length) {
        const btn = document.createElement('button');
        btn.className = 'ios-btn bold';
        btn.textContent = '好';
        btn.addEventListener('click', () => {
          modal.style.display = 'none';
          resolve(true);
        });
        actionsEl.appendChild(btn);
      }

      modal.style.display = 'block';
      // Force a synchronous layout/repaint on iOS/WebView to avoid delayed modal rendering
      // (fixes: modal appears only after next user interaction)
      try { modal.getBoundingClientRect(); } catch (e) {}

    });
  }

  window.iosAlert = function iosAlert(message, title = '提示', okText = '好') {
    return show({
      title,
      message,
      buttons: [{ text: okText, value: true, className: 'bold' }]
    });
  };

  window.iosConfirm = function iosConfirm(message, title = '确认', okText = '确定', cancelText = '取消') {
    return show({
      title,
      message,
      buttons: [
        { text: cancelText, value: false },
        { text: okText, value: true, className: 'bold' }
      ]
    });
  };

  // UI helpers: prefer iOS-style modal, fallback to native alert/confirm
  window.uiAlert = async function uiAlert(message, title = '提示', okText = '好') {
    if (window.iosAlert && hasContainer()) return window.iosAlert(message, title, okText);
    alert(message);
    return true;
  };

  window.uiConfirm = async function uiConfirm(message, title = '确认', okText = '确定', cancelText = '取消') {
    if (window.iosConfirm && hasContainer()) return window.iosConfirm(message, title, okText, cancelText);
    return confirm(message);
  };
})();;


// === bind menu version to BUILD_ID (auto) ===
document.addEventListener('DOMContentLoaded', () => {
  const mv = document.getElementById('menuVersion');
  if (mv && window.__BUILD_ID__) {
    mv.textContent = 'Version: ' + window.__BUILD_ID__;
  }
});
