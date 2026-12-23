"use strict";

const ORIGINS = {
  origins: ["https://phabricator.services.mozilla.com/*", "https://bugzilla.mozilla.org/*"],
};

const input = document.getElementById("apiKey");
const status = document.getElementById("status");
const perm = document.getElementById("perm");

browser.storage.local.get("apiKey").then(({ apiKey }) => {
  input.value = apiKey || "";
});

document.getElementById("save").addEventListener("click", async () => {
  await browser.storage.local.set({ apiKey: input.value.trim() });
  status.textContent = "Saved";
  setTimeout(() => (status.textContent = ""), 1500);
});

async function checkPermissions() {
  perm.hidden = await browser.permissions.contains(ORIGINS);
}

document.getElementById("grant").addEventListener("click", async () => {
  await browser.permissions.request(ORIGINS);
  checkPermissions();
});

checkPermissions();
