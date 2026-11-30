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

let succeeded = 0;
for (const endpoint of ENDPOINTS) {
  try {
    await submit(endpoint);
    succeeded += 1;
  } catch (err) {
    console.error(String(err?.message || err));
  }
}

if (succeeded === 0) {
  console.error("IndexNow submission failed for all endpoints.");
  process.exit(1);
}

console.log(`IndexNow submitted successfully to ${succeeded}/${ENDPOINTS.length} endpoint(s).`);
