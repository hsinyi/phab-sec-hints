"use strict";

const RATING_ORDER = ["sec-critical", "sec-high", "sec-moderate", "sec-low"];
const OTHER_SEC_KEYWORDS = new Set([
  "sec-other",
  "sec-audit",
  "sec-incident",
  "sec-vector",
  "sec-want",
  "sec-want-review",
]);
const MARK = "data-psh-done";

function classify(info, secureTag) {
  const badges = [];
  if (info?.state === "ok") {
    for (const kw of RATING_ORDER) {
      if (info.keywords.includes(kw)) {
        badges.push({ text: kw, cls: `psh-${kw}`, title: `Bugzilla keyword ${kw}` });
      }
    }
    for (const kw of info.keywords) {
      if (OTHER_SEC_KEYWORDS.has(kw)) {
        badges.push({ text: kw, cls: "psh-sec-other", title: `Bugzilla keyword ${kw}` });
      }
    }
    const secGroups = info.groups.filter(g => /secur/i.test(g));
    if (secGroups.length) {
      badges.push({
        text: "security-restricted",
        cls: "psh-restricted",
        title: `Bug is in: ${secGroups.join(", ")}`,
      });
    } else if (info.groups.length) {
      badges.push({
        text: "restricted",
        cls: "psh-restricted",
        title: `Bug is in: ${info.groups.join(", ")}`,
      });
    }
  } else if (info?.state === "private") {
    badges.push({
      text: "private bug",
      cls: "psh-private",
      title:
        "Bugzilla refused access to this bug, so it is likely security-sensitive. " +
        "Set a Bugzilla API key in the add-on options to see its rating.",
    });
  } else if (info?.state === "error") {
    badges.push({ text: "BMO error", cls: "psh-error", title: info.message });
  }
  if (secureTag && !badges.some(b => b.cls !== "psh-error")) {
    badges.push({
      text: "secure-revision",
      cls: "psh-restricted",
      title: "This revision has the secure-revision project tag",
    });
  }
  return badges;
}

function makeBadges(badges) {
  const wrap = document.createElement("span");
  wrap.className = "psh-badges";
  for (const b of badges) {
    const el = document.createElement("span");
    el.className = `psh-badge ${b.cls}`;
    el.textContent = b.text;
    el.title = b.title || "";
    wrap.append(el);
  }
  return wrap;
}

function isSecurity(badges) {
  return badges.some(b => b.cls !== "psh-error");
}

function revisionTargets() {
  const link = document.querySelector(".phui-header-view a.bug-number");
  if (!link || link.hasAttribute(MARK)) {
    return [];
  }
  const id = new URL(link.href).searchParams.get("id");
  if (!id) {
    return [];
  }
  const secureTag = !!document.querySelector(
    '.phabricator-handle-tag-list a[href="/tag/secure-revision/"]'
  );
  return [{ id, kind: "revision", anchor: link, secureTag }];
}

function listTargets() {
  const out = [];
  for (const link of document.querySelectorAll(`a.phui-oi-link:not([${MARK}])`)) {
    if (!/^\/D\d+$/.test(link.getAttribute("href") || "")) {
      continue;
    }
    const m = /\bbug\s*(\d{4,8})\b/i.exec(link.textContent);
    link.setAttribute(MARK, "");
    if (m) {
      out.push({ id: m[1], kind: "list", anchor: link, secureTag: false });
    }
  }
  return out;
}

function render(target, info) {
  const badges = classify(info, target.secureTag);
  if (!badges.length) {
    return;
  }
  if (target.kind === "list") {
    target.anchor.before(makeBadges(badges), " ");
    return;
  }
  const title = target.anchor.closest(".phui-header-header") || target.anchor.parentElement;
  title.append(" ", makeBadges(badges));
  if (isSecurity(badges)) {
    const banner = document.createElement("div");
    banner.className = "psh-banner";
    const rating = badges.find(b => RATING_ORDER.includes(b.text));
    banner.textContent = rating
      ? `Security bug (${rating.text}). Check sec-approval and landing rules before landing.`
      : "This looks like a security-sensitive bug. Check sec-approval and landing rules before landing.";
    const header = target.anchor.closest(".phui-header-shell") || target.anchor.closest(".phui-header-view");
    header?.after(banner);
  }
}

let running = false;
let pending = false;

async function scan() {
  if (running) {
    pending = true;
    return;
  }
  running = true;
  try {
    const targets = [...revisionTargets(), ...listTargets()];
    for (const t of targets) {
      t.anchor.setAttribute(MARK, "");
    }
    if (targets.length) {
      const infos = await browser.runtime.sendMessage({
        type: "lookup",
        ids: targets.map(t => t.id),
      });
      for (const t of targets) {
        render(t, infos?.[t.id]);
      }
    }
  } catch (e) {
    console.error("phab-sec-hints:", e);
  } finally {
    running = false;
    if (pending) {
      pending = false;
      scan();
    }
  }
}

let timer = null;
new MutationObserver(() => {
  clearTimeout(timer);
  timer = setTimeout(scan, 250);
}).observe(document.body, { childList: true, subtree: true });

scan();
