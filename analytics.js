'use strict'

const SITE_URL = 'https://witya-nadven369.github.io/'
const counterId = 115285645
const key = 'catalog.analytics.v1.' + counterId
const settings = document.querySelector('.analytics')
const toggle = settings.querySelector('[aria-controls]')
const options = document.getElementById('analytics-options')
const statusText = settings.querySelector('[role="status"]')
let activeFrame = null

// Only return fixed public values. Never forward arbitrary hostnames, search terms or paths.
function publicSource(raw) {
  const sources = ['yandex.ru', 'ya.ru', 'yandex.com', 'google.ru', 'google.com',
    'bing.com', 'duckduckgo.com', 'mail.ru', 'rambler.ru', 'dzen.ru', 'vk.com',
    'vk.ru', 'ok.ru', 't.me', 'telegram.org', 'github.com', 'youtube.com']
  const pages = ['/', '/akademiya-dushi-kvantovaya-numerologiya/', '/RZiA-Vector-Downloads/']
  try {
    const source = new URL(raw)
    if (['http:', 'https:'].includes(source.protocol) && !source.username && !source.password) {
      if (source.origin === new URL(SITE_URL).origin && pages.includes(source.pathname)) {
        return source.origin + source.pathname
      }
      const host = sources.find(name => source.hostname === name || source.hostname.endsWith('.' + name))
      if (host) return 'https://' + host + '/'
    }
  } catch { /* Direct or invalid referrer. */ }
  // An empty string can fall back to document.referrer. The tag omits a self-referral.
  return SITE_URL
}

// https://yandex.ru/support/metrica/ru/code/counter-initialize
// One automatic view. No manual hit, page title, form DOM, parent storage or tag manager.
function createCounter(counterId, referrer) {
  const frame = document.createElement('iframe')
  frame.hidden = true
  frame.title = 'Яндекс.Метрика'
  frame.setAttribute('sandbox', 'allow-scripts')
  frame.referrerPolicy = 'no-referrer'
  const options = {
    url: SITE_URL, referrer: publicSource(referrer), ssr: true,
    webvisor: false, clickmap: false, ecommerce: false, trackLinks: false,
    trackHash: false, accurateTrackBounce: false, sendTitle: false, disableYtm: true,
  }
  // Keep the SDK in an opaque origin. Adding allow-same-origin would expose application data.
  frame.srcdoc = `<!doctype html><meta name="referrer" content="no-referrer">
    <base href="${SITE_URL}">
    <script>
      window.ym = function () { (ym.a = ym.a || []).push(arguments) }
      ym.l = Date.now()
      ym(${counterId}, 'init', ${JSON.stringify(options).replace(/</g, '\\u003c')})
    </script>
    <script async referrerpolicy="no-referrer" src="https://mc.yandex.ru/metrika/tag.js?id=${counterId}"
      onerror="parent.postMessage('metrica-error', '*')"></script>`
  return frame
}

function readChoice() {
  try {
    const value = localStorage.getItem(key)
    if (value === 'accepted' || value === 'declined') return value
  } catch { /* No readable preference means no permission. */ }
  return null
}

function showStatus(message) {
  statusText.textContent = message
  statusText.hidden = !message
}

function expand(open) {
  options.hidden = !open
  toggle.setAttribute('aria-expanded', String(open))
}

function stop() {
  // Destroy the complete browsing context, even during an SDK download.
  activeFrame?.remove()
  activeFrame = null
}

function applyChoice(choice) {
  document.getElementById('analytics-choice').textContent =
    choice === 'accepted' ? 'Разрешена' : choice === 'declined' ? 'Отключена' : 'Необязательная'
  for (const button of options.querySelectorAll('button')) button.disabled = button.value === choice
  expand(choice === null)
  if (choice !== 'accepted') {
    stop()
  } else if (!activeFrame) {
    try {
      activeFrame = createCounter(counterId, document.referrer)
      document.body.append(activeFrame)
    } catch { failed() }
  }
}

function failed() {
  stop()
  showStatus('Аналитика не подключилась. Каталог работает как обычно.')
}

function choose(choice) {
  showStatus('')
  try { localStorage.setItem(key, choice) }
  catch {
    showStatus('Браузер не сохранил выбор. После обновления страницы может восстановиться прежняя настройка.')
    if (choice === 'declined') {
      try { localStorage.removeItem(key); showStatus('') } catch { /* Session only. */ }
    }
  }
  applyChoice(choice)
  toggle.focus({ preventScroll: true })
}

window.addEventListener('message', event => {
  if (event.source && event.source === activeFrame?.contentWindow && event.data === 'metrica-error') failed()
})
window.addEventListener('storage', event => {
  if (event.key !== null && event.key !== key) return
  showStatus('')
  applyChoice(readChoice())
})
toggle.addEventListener('click', () => expand(options.hidden))
for (const button of options.querySelectorAll('button')) {
  button.addEventListener('click', () => choose(button.value))
}
settings.hidden = false
applyChoice(readChoice())
