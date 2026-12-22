import { createConsent } from './shared-consent.js'

const SITE_URL = 'https://witya-nadven369.github.io/'
const counterId = 115285645
const consent = createConsent(counterId)
const notice = document.querySelector('.consent-notice')
const settings = document.querySelector('.analytics')
const toggle = document.querySelector('.analytics-toggle')
const choices = document.querySelectorAll('.analytics button[value], .consent-buttons button[value]')
const unavailable = settings.querySelector('.analytics-unavailable')
const statusText = settings.querySelector('[role="status"]')
let activeFrame = null
let viewed = false
let previousView = false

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
function createCounter(counterId, referrer, defer) {
  const frame = document.createElement('iframe')
  frame.hidden = true
  frame.title = 'Яндекс.Метрика'
  frame.setAttribute('sandbox', 'allow-scripts')
  frame.referrerPolicy = 'no-referrer'
  const options = {
    // Re-enabling in the same document must not send another automatic view.
    ...(defer ? { defer: true } : {}),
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

function showStatus(message) {
  statusText.textContent = message
  statusText.hidden = !message
}

function stop() {
  // Destroy the complete browsing context, even during an SDK download.
  activeFrame?.remove()
  activeFrame = null
}

function applyChoice(choice) {
  document.getElementById('analytics-choice').textContent =
    choice === 'accepted' ? 'Вы разрешили аналитику' : choice === 'declined' ? 'Вы отказались от аналитики' : 'Аналитика выключена'
  for (const button of choices) button.disabled = button.value === choice
  unavailable.hidden = true
  if (choice !== 'accepted') {
    stop()
  } else if (!activeFrame) {
    try {
      previousView = viewed
      activeFrame = createCounter(counterId, document.referrer, previousView)
      document.body.append(activeFrame)
      viewed = true
    } catch { failed() }
  }
}

function failed() {
  viewed = previousView
  stop()
  unavailable.hidden = false
}

window.addEventListener('message', event => {
  if (event.source && event.source === activeFrame?.contentWindow && event.data === 'metrica-error') failed()
})
notice.querySelector('.consent-close').addEventListener('click', consent.dismiss)
toggle.addEventListener('click', () => {
  consent.dismiss()
  settings.showModal()
})
settings.querySelector('.analytics-close').addEventListener('click', () => settings.close())
for (const button of choices) {
  button.addEventListener('click', () => {
    consent.choose(button.value)
    if (settings.open) settings.close()
  })
}
toggle.hidden = false
let previous
consent.subscribe(({ choice, prompt, temporary }) => {
  notice.hidden = !prompt
  showStatus(temporary ? 'Браузер не сохранил выбор. После обновления страницы может восстановиться прежняя настройка.' : '')
  if (previous !== choice) applyChoice(choice)
  previous = choice
})
