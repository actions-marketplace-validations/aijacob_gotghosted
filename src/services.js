// Turns host names into something a person recognises: "fonts.gstatic.com" is
// Google Fonts, and an answer with a cf-ray header came through Cloudflare.
import { isIP } from 'node:net';
import { cleanHost } from './proxy.js';

// name | what it is for | host endings
const KNOWN = `
Google Fonts|fonts|fonts.googleapis.com fonts.gstatic.com
Adobe Fonts|fonts|use.typekit.net p.typekit.net use.typekit.com
Bunny Fonts|fonts|fonts.bunny.net
Fontshare|fonts|api.fontshare.com cdn.fontshare.com
Font Awesome|icons|kit.fontawesome.com ka-f.fontawesome.com ka-p.fontawesome.com use.fontawesome.com pro.fontawesome.com
Monotype Fonts|fonts|fast.fonts.net cdn.fonts.net
Hoefler Typography|fonts|cloud.typography.com
jsDelivr|code|cdn.jsdelivr.net fastly.jsdelivr.net
unpkg|code|unpkg.com
cdnjs|code|cdnjs.cloudflare.com
Google Hosted Libraries|code|ajax.googleapis.com
jQuery CDN|code|code.jquery.com
Bootstrap CDN|code|maxcdn.bootstrapcdn.com stackpath.bootstrapcdn.com netdna.bootstrapcdn.com
Tailwind CDN|styles|cdn.tailwindcss.com
esm.sh|code|esm.sh
Skypack|code|cdn.skypack.dev
Microsoft Ajax CDN|code|ajax.aspnetcdn.com
Polyfill.io|code|polyfill.io cdn.polyfill.io
Google Tag Manager|tags|googletagmanager.com
Google Analytics|analytics|google-analytics.com analytics.google.com
Google Ads|ads|googleadservices.com googlesyndication.com doubleclick.net adservice.google.com adtrafficquality.google 2mdn.net googletagservices.com
Google sign-in|login|accounts.google.com
Google Maps|maps|maps.googleapis.com maps.gstatic.com maps.google.com
Google reCAPTCHA|bot check|recaptcha.net
Google static files|code|gstatic.com
Google APIs|data|googleapis.com
Google|services|google.com
Firebase|data|firebaseio.com firebaseapp.com firebasestorage.googleapis.com firestore.googleapis.com identitytoolkit.googleapis.com firebaseinstallations.googleapis.com
YouTube|video|youtube.com youtube-nocookie.com ytimg.com googlevideo.com ggpht.com
Vimeo|video|vimeo.com vimeocdn.com
Wistia|video|wistia.com wistia.net
Cloudflare Turnstile|bot check|challenges.cloudflare.com
Cloudflare Web Analytics|analytics|static.cloudflareinsights.com cloudflareinsights.com
hCaptcha|bot check|hcaptcha.com
Stripe|payments|stripe.com stripe.network
PayPal|payments|paypal.com paypalobjects.com
Adyen|payments|adyen.com
Square|payments|squareup.com squarecdn.com squareupsandbox.com
Klarna|payments|klarna.com klarnacdn.net klarnaservices.com
Afterpay|payments|afterpay.com
Tabby|payments|tabby.ai
Tamara|payments|tamara.co
Checkout.com|payments|checkout.com
Razorpay|payments|razorpay.com
Braintree|payments|braintreegateway.com braintree-api.com
Apple Pay|payments|applepay.cdn-apple.com
Apple|services|cdn-apple.com
Shopify|shop|shopify.com shopifycdn.com shopifysvc.com shopifycdn.net shop.app
Meta Pixel|ads|connect.facebook.net
Facebook|social|facebook.com fbcdn.net
Instagram|social|instagram.com cdninstagram.com
X (Twitter)|social|twitter.com twimg.com ads-twitter.com x.com t.co
TikTok|ads|tiktok.com tiktokcdn.com tiktokw.us ttwstatic.com
LinkedIn|ads|linkedin.com licdn.com
Pinterest|ads|pinterest.com pinimg.com
Snapchat|ads|sc-static.net snapchat.com
Reddit|ads|redditstatic.com reddit.com
Microsoft Clarity|analytics|clarity.ms
Microsoft Ads|ads|bat.bing.com bat.bing.net
ByteDance|cloud|volces.com
Hotjar|analytics|hotjar.com hotjar.io
Segment|analytics|segment.com segment.io
Mixpanel|analytics|mixpanel.com mxpnl.com
Amplitude|analytics|amplitude.com
Heap|analytics|heapanalytics.com heap.io
PostHog|analytics|posthog.com
Plausible|analytics|plausible.io
Fathom|analytics|usefathom.com
Matomo Cloud|analytics|matomo.cloud
FullStory|analytics|fullstory.com
Yandex Metrica|analytics|mc.yandex.ru mc.yandex.com
Optimizely|A/B tests|optimizely.com
VWO|A/B tests|visualwebsiteoptimizer.com vwo.com
AB Tasty|A/B tests|abtasty.com
LaunchDarkly|feature flags|launchdarkly.com
Statsig|feature flags|statsig.com statsigapi.net featuregates.org
Adobe Experience Cloud|tags|adobedtm.com demdex.net omtrdc.net adobedc.net
Tealium|tags|tiqcdn.com tealiumiq.com
Sentry|error reports|sentry.io sentry-cdn.com
Datadog|monitoring|datadoghq-browser-agent.com datadoghq.com datadoghq.eu
New Relic|monitoring|newrelic.com nr-data.net
Bugsnag|error reports|bugsnag.com
Intercom|chat|intercom.io intercomcdn.com intercomassets.com
Zendesk|chat|zendesk.com zdassets.com zopim.com
Crisp|chat|crisp.chat
Tawk.to|chat|tawk.to
Drift|chat|drift.com driftt.com
HubSpot|marketing|hubspot.com hs-scripts.com hsforms.net hsforms.com hs-analytics.net hs-banner.com hscollectedforms.net hsappstatic.net hubspotusercontent-na1.net usemessages.com hsadspixel.net hubspotusercontent00.net
Mailchimp|marketing|list-manage.com chimpstatic.com mailchimp.com
Klaviyo|marketing|klaviyo.com
Marketo|marketing|marketo.net marketo.com mktoresp.com
Salesforce|marketing|salesforce.com force.com pardot.com exacttarget.com
OneTrust|cookie banner|cookielaw.org onetrust.com
Cookiebot|cookie banner|cookiebot.com cookiebot.eu
Usercentrics|cookie banner|usercentrics.eu usercentrics.com
Didomi|cookie banner|privacy-center.org didomi.io
Osano|cookie banner|osano.com
CookieYes|cookie banner|cookieyes.com cdn-cookieyes.com
iubenda|cookie banner|iubenda.com
TrustArc|cookie banner|trustarc.com truste.com
Sourcepoint|cookie banner|privacy-mgmt.com sp-prod.net
Auth0|login|auth0.com
Okta|login|okta.com oktacdn.com
Clerk|login|clerk.com clerk.accounts.dev clerk.dev
Supabase|data|supabase.co supabase.com
Algolia|search|algolia.net algolianet.com algolia.io algolia.com
Contentful|content|contentful.com ctfassets.net
Sanity|content|sanity.io
Storyblok|content|storyblok.com
Prismic|content|prismic.io
Cloudinary|images|cloudinary.com
imgix|images|imgix.net
Unsplash|images|unsplash.com
Gravatar|images|gravatar.com
Mapbox|maps|mapbox.com
OpenStreetMap|maps|openstreetmap.org
Calendly|booking|calendly.com
Typeform|forms|typeform.com
Trustpilot|reviews|trustpilot.com
Yotpo|reviews|yotpo.com
Judge.me|reviews|judge.me judgeme.imgix.net
GitHub|code|githubusercontent.com github.githubassets.com github.com githubassets.com
CodePen|code|codepen.io
Spotify|music|spotify.com scdn.co
SoundCloud|music|soundcloud.com sndcdn.com
Disqus|comments|disqus.com disquscdn.com
AddToAny|social|addtoany.com
Shields.io|badges|shields.io
Taboola|ads|taboola.com
Outbrain|ads|outbrain.com
Criteo|ads|criteo.com criteo.net
Amazon Ads|ads|amazon-adsystem.com
Wix|website builder|wixstatic.com parastorage.com wix.com
Squarespace|website builder|squarespace.com squarespace-cdn.com
Webflow|website builder|webflow.com website-files.com
WordPress.com|website builder|wp.com wordpress.com
Elementor|website builder|elementor.com
Framer|website builder|framerusercontent.com framer.com
Substack|publishing|substackcdn.com substack.com
Medium|publishing|medium.com
Lottie|animation|lottiefiles.com lottie.host
Partytown|code|partytown.builder.io
`.trim().split('\n').map((line) => {
  const [name, about, hosts] = line.split('|');
  return { name, about, hosts: hosts.split(' ') };
});

const BY_HOST = new Map(KNOWN.flatMap((s) => s.hosts.map((h) => [h, s])));

// Endings under which every name belongs to somebody else. A short list on
// purpose: a miss only means two hosts share a row in the report.
const SHARED = new Set(`
co.uk org.uk gov.uk ac.uk me.uk net.uk co.jp ne.jp or.jp ac.jp go.jp com.au net.au org.au gov.au edu.au co.nz org.nz govt.nz
com.br net.br org.br gov.br co.in net.in org.in gov.in ac.in co.za org.za gov.za com.cn net.cn org.cn gov.cn com.hk com.sg com.my com.tw
com.tr gov.tr com.mx com.ar com.co com.pe com.ua com.pl co.kr or.kr go.kr co.il org.il com.sa com.eg ae.org com.pk com.bd com.ng co.ke
com.ph com.vn co.th in.th co.id or.id com.qa com.kw com.bh com.om com.lb com.es com.pt com.gr com.ru
github.io gitlab.io pages.dev workers.dev r2.dev vercel.app netlify.app web.app firebaseapp.com herokuapp.com onrender.com fly.dev up.railway.app
surge.sh deno.dev val.run glitch.me repl.co replit.app azurewebsites.net azureedge.net azurefd.net blob.core.windows.net cloudapp.net trafficmanager.net
cloudfront.net s3.amazonaws.com elasticbeanstalk.com amplifyapp.com awsapprunner.com execute-api.us-east-1.amazonaws.com
appspot.com run.app cloudfunctions.net storage.googleapis.com b-cdn.net kxcdn.com akamaized.net akamaihd.net edgekey.net edgesuite.net fastly.net
myshopify.com wixsite.com webflow.io blogspot.com wordpress.com hostingersite.com ngrok.io ngrok-free.app trycloudflare.com
localhost test
`.trim().split(/\s+/));

/** example.co.uk for www.example.co.uk, d111.cloudfront.net for itself. */
export function siteOf(host) {
  const h = cleanHost(host);
  if (isIP(h)) return h;
  const p = h.split('.');
  for (let i = 1; i < p.length; i++) if (SHARED.has(p.slice(i).join('.'))) return p.slice(i - 1).join('.');
  return p.slice(-2).join('.');
}

export function knownService(host) {
  const p = cleanHost(host).split('.');
  for (let i = 0; i < p.length - 1; i++) {
    const s = BY_HOST.get(p.slice(i).join('.'));
    if (s) return s;
  }
  return null;
}

/** Which company answered, judged only by headers that company adds itself. */
export function providerOf(headers) {
  const h = {};
  for (const [k, v] of Object.entries(headers || {})) h[k.toLowerCase()] = String(v).toLowerCase();
  const server = h.server || '';
  if (h['cf-ray'] || server === 'cloudflare') return 'Cloudflare';
  if (h['x-vercel-id'] || server === 'vercel') return 'Vercel';
  if (h['x-nf-request-id'] || server === 'netlify') return 'Netlify';
  if (h['x-amz-cf-id'] || h['x-amz-cf-pop']) return 'Amazon CloudFront';
  if (server.startsWith('akamai') || h['x-akamai-request-id'] || h['akamai-grn']) return 'Akamai';
  if (h['x-github-request-id'] && server === 'github.com') return 'GitHub Pages';
  if (/^cache-[a-z0-9-]+/.test(h['x-served-by'] || '') || h['x-fastly-request-id']) return 'Fastly';
  if (h['x-azure-ref']) return 'Azure Front Door';
  if (h['x-amz-request-id'] && server === 'amazons3') return 'Amazon S3';
  if (server.startsWith('bunnycdn')) return 'Bunny CDN';
  if (['gws', 'sffe', 'esf', 'gse', 'cafe', 'fife', 'ytfe', 'golfe2', 'google frontend', 'google tag manager', 'uploadserver', 'video stats server', 'scaffolding on httpserver2'].includes(server) || (h.via || '') === '1.1 google') return 'Google';
  return null;
}

const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'service';

/**
 * Groups the hosts a page talked to.
 * @param {{host: string, provider?: string|null, count?: number}[]} hosts
 * @param {string} main the host of the page itself, which is never cut off
 * @param {Record<string, {name: string, about: string}>} [names] your own names for hosts
 */
export function groupServices(hosts, main, names = {}) {
  const own = siteOf(main);
  const groups = new Map();
  for (const h of hosts) {
    if (h.host === main) continue;
    const site = siteOf(h.host);
    const known = names[h.host] || (site === own ? null : knownService(h.host));
    const key = known ? `k:${known.name}` : site === own ? `o:${h.host}` : `s:${site}`;
    const g = groups.get(key) || {
      name: known ? known.name : site === own ? h.host : site,
      about: known ? known.about : site === own ? 'your own' : '',
      own: site === own, hosts: [], providers: [], count: 0,
    };
    g.hosts.push(h.host);
    if (h.provider && !g.providers.includes(h.provider)) g.providers.push(h.provider);
    g.count += h.count || 1;
    groups.set(key, g);
  }
  const used = new Set();
  const list = [...groups.values()];
  for (const g of list) {
    let id = slug(g.name);
    for (let n = 2; used.has(id); n++) id = `${slug(g.name)}-${n}`;
    used.add(id);
    g.id = id;
    g.hosts.sort();
  }
  return list;
}

/** One company behind several services: when it goes, they all go together. */
export function groupProviders(hosts, services, main) {
  const by = new Map();
  for (const h of hosts) {
    if (!h.provider || h.host === main) continue;
    by.set(h.provider, [...(by.get(h.provider) || []), h.host]);
  }
  const out = [];
  for (const [provider, list] of by) {
    const inside = services.filter((s) => s.hosts.some((h) => list.includes(h)));
    if (inside.length < 2) continue;
    out.push({ id: `all-of-${slug(provider)}`, name: `All of ${provider}`, about: `${inside.length} services at once`, provider, hosts: list.sort(), includes: inside.map((s) => s.name) });
  }
  return out;
}
