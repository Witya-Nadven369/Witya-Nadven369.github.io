// Same protocol on the catalog, Numerology and RZiA Pages. Never store a counter ID,
// URL, input, timestamp or user identifier here. Bump the scope version if sites change.
export const ANALYTICS_STORAGE_KEY = 'academy.analytics.consent.v1'
const legacy = ['catalog.analytics.v1.115285645', 'rzia.analytics.v1.115285637', 'matrix-code.analytics.v1']

function priorRefusal(storage) {
  if (legacy.slice(0, 2).some(key => storage.getItem(key) === 'declined')) return true
  try {
    const old = JSON.parse(storage.getItem(legacy[2]) || 'null')
    return old?.version === 1 && old.counterId === 115285608 && old.choice === 'declined'
  } catch { return false }
}

function read(key) {
  try {
    const raw = localStorage.getItem(key)
    if (raw === null) return key === ANALYTICS_STORAGE_KEY && priorRefusal(localStorage) ? 'declined' : 'new'
    try {
      const record = JSON.parse(raw)
      if (record?.version === 1 && Object.keys(record).length === 2 &&
          (record.choice === 'accepted' || record.choice === 'declined')) return record.choice
    } catch { /* Corrupt or unknown records cannot grant permission. */ }
    return 'shown'
  } catch { return 'unavailable' }
}

function store(key, choice) {
  try {
    localStorage.setItem(key, JSON.stringify({ version: 1, choice }))
    return true
  } catch {
    // When quota prevents replacement, try to invalidate an older grant.
    if (choice === 'declined') {
      try { localStorage.removeItem(key) } catch { /* Session only. */ }
    }
    return false
  }
}

// Session fallback remembers only that the question was shown, never permission.
function seenThisTab(key) {
  try {
    const seen = sessionStorage.getItem(key) === 'shown'
    sessionStorage.setItem(key, 'shown')
    return seen
  } catch { return false }
}

export function createConsent(counterId) {
  // A development ID must never inherit production permission.
  const key = [115285645, 115285608, 115285637].includes(counterId)
    ? ANALYTICS_STORAGE_KEY : ANALYTICS_STORAGE_KEY + '.' + counterId
  let state = { choice: null, prompt: false, temporary: false }
  let initialized = false
  let focusedNotice = false
  let notify = () => {}
  let channel

  function update(choice, prompt = false, temporary = false) {
    state = { choice, prompt, temporary }
    notify(state)
  }

  function refresh() {
    const saved = read(key)
    if (saved === 'accepted' || saved === 'declined') update(saved)
    else update(null, false, saved === 'unavailable')
  }

  function storage(event) {
    if (event.key === null || event.key === key) refresh()
  }

  function restored(event) {
    if (event.persisted) refresh()
  }

  function dismiss() {
    // The marker was persisted before display. Never overwrite another tab's choice.
    if (state.prompt) update(null, false, state.temporary)
  }

  // A non-modal invitation must not follow the user into a calculation or a reader.
  function outside(event) {
    if (!state.prompt) return
    const target = event.target
    if (target instanceof Element && target.closest('.consent-notice')) {
      if (event.type === 'focusin') focusedNotice = true
      return
    }
    if (event.type === 'focusin' && !focusedNotice &&
        !(target instanceof Element && target.matches('input, textarea, [contenteditable]'))) return
    dismiss()
  }

  function keyboard(event) {
    if (!state.prompt) return
    if (event.key === 'Escape') dismiss()
    // Only offer the shortcut once. Tab must be able to leave the invitation.
    if (!focusedNotice && event.key === 'Tab' && !event.shiftKey && document.activeElement === document.body) {
      const first = document.querySelector('.consent-close')
      if (first) {
        event.preventDefault()
        first.focus({ preventScroll: true })
      }
    }
  }

  function subscribe(listener) {
    notify = listener
    window.addEventListener('storage', storage)
    window.addEventListener('pageshow', restored)
    window.addEventListener('pagehide', dismiss)
    document.addEventListener('pointerdown', outside, true)
    document.addEventListener('focusin', outside, true)
    document.addEventListener('scroll', outside, true)
    document.addEventListener('keydown', keyboard)
    try {
      channel = new BroadcastChannel(key)
      // No message can grant consent. This fallback covers a failed revocation write.
      channel.onmessage = event => {
        if (event.data === 'revoke') update('declined', false, true)
      }
    } catch { /* Storage events remain available in ordinary browsing. */ }

    if (initialized) listener(state)
    else {
      initialized = true
      const saved = read(key)
      if (saved === 'new' || saved === 'unavailable') {
        const stored = saved === 'new' && store(key, 'shown')
        update(null, stored || !seenThisTab(key), !stored)
      } else {
        update(saved === 'shown' ? null : saved)
      }
    }
    return () => {
      window.removeEventListener('storage', storage)
      window.removeEventListener('pageshow', restored)
      window.removeEventListener('pagehide', dismiss)
      document.removeEventListener('pointerdown', outside, true)
      document.removeEventListener('focusin', outside, true)
      document.removeEventListener('scroll', outside, true)
      document.removeEventListener('keydown', keyboard)
      channel?.close()
      channel = undefined
      notify = () => {}
    }
  }

  function choose(choice) {
    const stored = store(key, choice)
    if (key === ANALYTICS_STORAGE_KEY && (stored || choice === 'declined')) {
      // Retire only old analytics preferences. Older tabs must stop their own frames.
      for (const oldKey of legacy) {
        try { localStorage.removeItem(oldKey) } catch { /* Storage may be restricted. */ }
      }
    }
    if (!stored && choice === 'declined') channel?.postMessage('revoke')
    update(choice, false, !stored)
  }

  return { subscribe, choose, dismiss }
}
