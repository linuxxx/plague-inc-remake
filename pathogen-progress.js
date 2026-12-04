(function (root) {
  'use strict';

  var KEY = 'plague-inc-pathogen-progress-v1';
  var order = Object.freeze(['bacteria', 'virus', 'fungus', 'parasite']);
  var storageNames = ['localStorage', 'sessionStorage'];
  var clearedCount = 0;

  // A later pathogen never fills a missing predecessor in a damaged save.
  function readCount(raw) {
    try {
      var data = JSON.parse(raw);
      if (!data || data.version !== 1 || !Array.isArray(data.cleared)) return 0;
      var count = 0;
      while (count < order.length && data.cleared.indexOf(order[count]) !== -1) count++;
      return count;
    } catch (_) {
      return 0;
    }
  }

  function readStorage(name) {
    try {
      var storage = root[name];
      if (!storage) return null;
      return {storage: storage, count: readCount(storage.getItem(KEY))};
    } catch (_) {
      return null;
    }
  }

  function sync() {
    storageNames.forEach(function (name) {
      var entry = readStorage(name);
      if (entry) clearedCount = Math.max(clearedCount, entry.count);
    });
  }

  function save() {
    sync();
    for (var i = 0; i < storageNames.length; i++) {
      // Read immediately before writing so an older tab preserves newer clears.
      var entry = readStorage(storageNames[i]);
      if (!entry) continue;
      clearedCount = Math.max(clearedCount, entry.count);
      try {
        entry.storage.setItem(KEY, JSON.stringify({version: 1, cleared: order.slice(0, clearedCount)}));
        return storageNames[i];
      } catch (_) {
        // Quota/private-mode failures may still allow a session-only save.
      }
    }
    return null;
  }

  function isUnlocked(pid) {
    sync();
    var index = order.indexOf(pid);
    return index !== -1 && index <= clearedCount;
  }

  function isCleared(pid) {
    sync();
    var index = order.indexOf(pid);
    return index !== -1 && index < clearedCount;
  }

  function recordResult(state) {
    sync();
    var result = {newlyCleared: false, unlocked: null, complete: clearedCount === order.length, saved: false, storage: null};
    if (!state || state.started !== true || state.firstHumanCase !== true || state.over !== true || state.win !== true) return result;
    var index = order.indexOf(state.pid);
    if (index === -1 || index > clearedCount) return result;
    if (index === clearedCount) {
      clearedCount++;
      result.newlyCleared = true;
      result.unlocked = order[index + 1] || null;
    }
    // Retrying a genuine victory can persist an earlier in-memory-only clear.
    result.storage = save();
    result.saved = result.storage !== null;
    result.complete = clearedCount === order.length;
    return result;
  }

  sync();
  if (typeof root.addEventListener === 'function') {
    root.addEventListener('storage', function (event) {
      if (event.key !== KEY) return;
      var incoming = readCount(event.newValue), previous = clearedCount;
      sync();
      clearedCount = Math.max(clearedCount, incoming);
      // Repair a stale tab's shorter write without letting progress move back.
      if (event.newValue !== null && incoming < previous) save();
    });
  }
  root.GamePathogenProgress = Object.freeze({order: order, isUnlocked: isUnlocked, isCleared: isCleared, recordResult: recordResult});
})(window);
