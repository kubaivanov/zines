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

  const form = settings.querySelector('form');
  const status = settings.querySelector('output');
  try {
    enabled = localStorage.getItem(preferenceKey) === 'allow';
  } catch {
    enabled = false;
  }
  const updateStatus = () => {
    status.value = enabled ? 'Měření je povolené.' : 'Měření je vypnuté.';
  };
  updateStatus();
  capture('$pageview');

  form.addEventListener('submit', event => {
    event.preventDefault();
    const wasEnabled = enabled;
    enabled = event.submitter?.value === 'allow';
    try {
      localStorage.setItem(preferenceKey, enabled ? 'allow' : 'deny');
    } catch {
      // The preference still applies to this page when storage is unavailable.
    }
    if (!enabled) visitId = undefined;
    updateStatus();
    if (!wasEnabled && enabled) capture('$pageview');
  });

  window.addEventListener('storage', event => {
    if (event.key !== preferenceKey && event.key !== null) return;
    enabled = event.newValue === 'allow';
    if (!enabled) visitId = undefined;
    updateStatus();
  });
}
