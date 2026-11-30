const KEY = "9dbd07f275014956985b10cb375fe465";
const HOST = "stlaccess.com";
const KEY_LOCATION = `https://${HOST}/${KEY}.txt`;
const URLS = [`https://${HOST}/`];

const ENDPOINTS = [
  "https://api.indexnow.org/indexnow",
  "https://www.bing.com/indexnow",
  "https://yandex.com/indexnow",
];

async function submit(endpoint) {
  const res = await fetch(endpoint, {
    method: "POST",
    headers: { "content-type": "application/json; charset=utf-8" },
    body: JSON.stringify({
      host: HOST,
      key: KEY,
      keyLocation: KEY_LOCATION,
      urlList: URLS,
    }),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`${endpoint} -> ${res.status} ${res.statusText}${text ? `: ${text}` : ""}`);
  }

  console.log(`${endpoint} -> ${res.status}`);
}

let failed = false;
for (const endpoint of ENDPOINTS) {
  try {
    await submit(endpoint);
  } catch (err) {
    failed = true;
    console.error(String(err?.message || err));
  }
}

if (failed) process.exit(1);
