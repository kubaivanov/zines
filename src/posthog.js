const projectToken = import.meta.env.VITE_POSTHOG_KEY;
const apiHost = import.meta.env.VITE_POSTHOG_HOST;
const configured = projectToken?.startsWith('phc_') && apiHost === 'https://eu.i.posthog.com';
const preferenceKey = 'zines-analytics-v1';
let preference;
let visitId;
let cookielessClient;

const events = new Set([
  '$pageview', 'editor_opened', 'photo_added', 'pdf_exported', 'year_template_created',
]);

export function capture(event) {
  if (!configured || preference !== 'allow' || !events.has(event)) return;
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

function capturePageview() {
  if (preference === 'allow') {
    capture('$pageview');
    return;
  }
  if (preference !== 'basic') return;

  cookielessClient ??= import('posthog-js/no-external').then(({ default: posthog }) => {
    posthog.init(projectToken, {
      api_host: apiHost,
      cookieless_mode: 'always',
      persistence: 'memory',
      person_profiles: 'never',
      autocapture: false,
      capture_pageview: false,
      capture_pageleave: false,
      capture_dead_clicks: false,
      capture_exceptions: false,
      capture_performance: false,
      disable_session_recording: true,
      disable_surveys: true,
      disable_web_experiments: true,
      enable_heatmaps: false,
      advanced_disable_flags: true,
      request_batching: false,
      respect_dnt: true,
      before_send: event => {
        if (preference !== 'basic' || event?.event !== '$pageview') return null;
        const { token, distinct_id, $cookieless_mode } = event.properties;
        event.properties = {
          token, distinct_id, $cookieless_mode,
          $current_url: `${location.origin}/`,
          $host: location.hostname,
          $pathname: '/',
          $process_person_profile: false,
          $geoip_disable: true,
        };
        return event;
      },
    });
    return posthog;
  }).catch(() => { cookielessClient = undefined; });
  void cookielessClient.then(posthog => {
    if (preference === 'basic') posthog?.capture('$pageview');
  });
}

export function setupAnalytics(landing) {
  if (!configured) return;

  const banner = landing.querySelector('.analytics-banner');
  const settings = landing.querySelector('#analytics-settings');
  const form = settings.querySelector('.analytics-preferences');
  const choices = form.elements.analytics;
  for (const button of landing.querySelectorAll('[data-analytics-settings]')) {
    button.hidden = false;
    button.addEventListener('click', () => {
      choices.value = preference ?? '';
      settings.showModal();
    });
  }
  let savedPreference = null;
  try {
    savedPreference = localStorage.getItem(preferenceKey);
  } catch {
    // The preference applies to this page when storage is unavailable.
  }
  const updatePreference = value => {
    const previous = preference;
    preference = ['allow', 'basic', 'deny'].includes(value) ? value : null;
    banner.hidden = preference !== null;
    if (preference !== 'allow') visitId = undefined;
    if (preference !== previous) capturePageview();
  };
  updatePreference(savedPreference);

  const choose = event => {
    event.preventDefault();
    const fromSettings = event.currentTarget === form;
    const value = fromSettings ? choices.value : event.submitter?.value;
    if (value !== 'basic' && value !== 'allow') return;
    if (fromSettings) settings.close();
    const moveFocus = banner.contains(document.activeElement);
    updatePreference(value);
    try {
      localStorage.setItem(preferenceKey, value);
    } catch {
      // The preference still applies to this page when storage is unavailable.
    }
    if (moveFocus) landing.querySelector('#start-title').focus({ preventScroll: true });
  };
  banner.addEventListener('submit', choose);
  form.addEventListener('submit', choose);

  window.addEventListener('storage', event => {
    if (event.key !== preferenceKey && event.key !== null) return;
    updatePreference(event.newValue);
  });
}
