const projectToken = import.meta.env.VITE_POSTHOG_KEY;
const apiHost = import.meta.env.VITE_POSTHOG_HOST;
const configured = projectToken?.startsWith('phc_') && apiHost === 'https://eu.i.posthog.com';
const preferenceKey = 'zines-analytics-v1';
let enabled = false;
let visitId;

const events = new Set([
  '$pageview', 'editor_opened', 'photo_added', 'pdf_exported', 'year_template_created',
]);

export function capture(event) {
  if (!configured || !enabled || !events.has(event)) return;
  visitId ??= crypto.randomUUID();
  void fetch(`${apiHost}/i/v0/e/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    keepalive: true,
    body: JSON.stringify({
      api_key: projectToken,
      event,
      distinct_id: visitId,
      properties: { $process_person_profile: false, $geoip_disable: true },
    }),
  }).catch(() => {});
}

export function setupAnalytics(landing) {
  if (!configured) return;

  const banner = landing.querySelector('.analytics-banner');
  const settings = landing.querySelector('#analytics-settings');
  const form = settings.querySelector('.analytics-preferences');
  const checkbox = form.elements.analytics;
  for (const button of landing.querySelectorAll('[data-analytics-settings]')) {
    button.hidden = false;
    button.addEventListener('click', () => {
      checkbox.checked = enabled;
      settings.showModal();
    });
  }
  let preference = null;
  try {
    preference = localStorage.getItem(preferenceKey);
  } catch {
    // The preference applies to this page when storage is unavailable.
  }
  const updatePreference = value => {
    enabled = value === 'allow';
    banner.hidden = enabled || value === 'deny';
    if (!enabled) visitId = undefined;
  };
  updatePreference(preference);
  capture('$pageview');

  const choose = event => {
    event.preventDefault();
    const wasEnabled = enabled;
    const fromSettings = event.currentTarget === form;
    if (fromSettings) settings.close();
    const allow = fromSettings ? checkbox.checked : event.submitter?.value === 'allow';
    const value = allow ? 'allow' : 'deny';
    const moveFocus = banner.contains(document.activeElement);
    updatePreference(value);
    try {
      localStorage.setItem(preferenceKey, value);
    } catch {
      // The preference still applies to this page when storage is unavailable.
    }
    if (moveFocus) landing.querySelector('#start-title').focus({ preventScroll: true });
    if (!wasEnabled && enabled) capture('$pageview');
  };
  banner.addEventListener('submit', choose);
  form.addEventListener('submit', choose);

  window.addEventListener('storage', event => {
    if (event.key !== preferenceKey && event.key !== null) return;
    updatePreference(event.newValue);
  });
}
