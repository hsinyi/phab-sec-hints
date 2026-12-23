"use strict";

const BMO = "https://bugzilla.mozilla.org/rest/bug";
const FIELDS = "id,keywords,groups,status,resolution,severity";
const CACHE_TTL_MS = 15 * 60 * 1000;
const BATCH_SIZE = 50;

const cache = new Map();

async function apiHeaders() {
  const { apiKey } = await browser.storage.local.get("apiKey");
  const headers = { Accept: "application/json" };
  if (apiKey) {
    headers["X-BUGZILLA-API-KEY"] = apiKey;
  }
  return headers;
}

function summarize(bug) {
  return {
    state: "ok",
    keywords: bug.keywords || [],
    groups: bug.groups || [],
    status: bug.status,
    resolution: bug.resolution,
    severity: bug.severity,
  };
}

async function fetchOne(id, headers) {
  try {
    const res = await fetch(`${BMO}/${id}?include_fields=${FIELDS}`, { headers });
    const body = await res.json().catch(() => ({}));
    if (res.ok && body.bugs?.length) {
      return summarize(body.bugs[0]);
    }
    if (body.code === 102 || res.status === 401) {
      return { state: "private" };
    }
    if (body.code === 101 || res.status === 404) {
      return { state: "missing" };
    }
    return { state: "error", message: body.message || `HTTP ${res.status}` };
  } catch (e) {
    return { state: "error", message: String(e) };
  }
}

async function fetchBatch(ids, headers, out) {
  let found = new Set();
  try {
    const res = await fetch(
      `${BMO}?id=${ids.join(",")}&include_fields=${FIELDS}&permissive=1`,
      { headers }
    );
    if (res.ok) {
      const body = await res.json();
      for (const bug of body.bugs || []) {
        out[bug.id] = summarize(bug);
        found.add(String(bug.id));
      }
    }
  } catch (e) {}
  const rest = ids.filter(id => !found.has(String(id)));
  await Promise.all(
    rest.map(async id => {
      out[id] = await fetchOne(id, headers);
    })
  );
}

async function lookup(ids) {
  const now = Date.now();
  const out = {};
  const todo = [];
  for (const id of new Set(ids)) {
    const hit = cache.get(id);
    if (hit && now - hit.time < CACHE_TTL_MS) {
      out[id] = hit.info;
    } else {
      todo.push(id);
    }
  }
  if (todo.length) {
    const headers = await apiHeaders();
    const fetched = {};
    for (let i = 0; i < todo.length; i += BATCH_SIZE) {
      await fetchBatch(todo.slice(i, i + BATCH_SIZE), headers, fetched);
    }
    for (const [id, info] of Object.entries(fetched)) {
      if (info.state !== "error") {
        cache.set(id, { time: now, info });
      }
      out[id] = info;
    }
  }
  return out;
}

browser.runtime.onMessage.addListener(msg => {
  if (msg?.type === "lookup" && Array.isArray(msg.ids)) {
    return lookup(msg.ids.map(String).filter(id => /^\d+$/.test(id)));
  }
  if (msg?.type === "clear-cache") {
    cache.clear();
    return Promise.resolve(true);
  }
  return undefined;
});

browser.storage.onChanged.addListener(changes => {
  if (changes.apiKey) {
    cache.clear();
  }
});
