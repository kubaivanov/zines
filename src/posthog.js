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
  const settings = landing.querySelector('#analytics-settings');
  settings.hidden = !configured;
  if (!configured) return;

  const banner = landing.querySelector('.analytics-banner');
  const status = settings.querySelector('output');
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
    status.value = enabled ? 'Měření je povolené.' : 'Měření je vypnuté.';
  };
  updatePreference(preference);
  capture('$pageview');

  const choose = event => {
    event.preventDefault();
    const wasEnabled = enabled;
    const value = event.submitter?.value === 'allow' ? 'allow' : 'deny';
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
  settings.querySelector('form').addEventListener('submit', choose);

  window.addEventListener('storage', event => {
    if (event.key !== preferenceKey && event.key !== null) return;
    updatePreference(event.newValue);
  });
}
