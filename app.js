const API = "/api";

let state = {
  users: [],
  groups: [],
  shares: [],
  nfs: [],
  smbconfig: {},
  sysinfo: {}
};

const SAFE_NAME = /^[a-zA-Z0-9._-]{1,32}$/;
const SAFE_PATH = /^\/[a-zA-Z0-9._/\-]{1,240}$/;

const CONFIG_FIELDS = {
  "netbios name": "cfg-netbios-name",
  "workgroup": "cfg-workgroup",
  "server string": "cfg-server-string",
  "unix password sync": "cfg-unix-password-sync",
  "security": "cfg-security",
  "ntlm auth": "cfg-ntlm-auth",
  "guest account": "cfg-guest-account",
  "map to guest": "cfg-map-to-guest",
  "bind interfaces only": "cfg-bind-interfaces-only",
  "interfaces": "cfg-interfaces",
  "socket options": "cfg-socket-options",
  "aio read size": "cfg-aio-read-size",
  "aio write size": "cfg-aio-write-size",
  "use sendfile": "cfg-use-sendfile",
  "min receivefile size": "cfg-min-receivefile-size",
  "read raw": "cfg-read-raw",
  "write raw": "cfg-write-raw",
  "max xmit": "cfg-max-xmit",
  "change notify": "cfg-change-notify",
  "kernel change notify": "cfg-kernel-change-notify",
  "change notify timeout": "cfg-change-notify-timeout",
  "oplocks": "cfg-oplocks",
  "level2 oplocks": "cfg-level2-oplocks",
  "kernel oplocks": "cfg-kernel-oplocks",
  "vfs objects": "cfg-vfs-objects",
  "map acl inherit": "cfg-map-acl-inherit",
  "store dos attributes": "cfg-store-dos-attributes",
  "log level": "cfg-log-level",
  "max log size": "cfg-max-log-size",
  "logging": "cfg-logging",
  "log file": "cfg-log-file",
  "wins support": "cfg-wins-support",
  "local master": "cfg-local-master",
  "preferred master": "cfg-preferred-master",
  "domain master": "cfg-domain-master",
  "os level": "cfg-os-level",
  "force create mode": "cfg-force-create-mode",
  "force directory mode": "cfg-force-directory-mode",
  "server min protocol": "cfg-server-min-protocol",
  "server max protocol": "cfg-server-max-protocol",
  "pam password change": "cfg-pam-password-change",
  "obey pam restrictions": "cfg-obey-pam-restrictions",
};

function validateName(value, field = "naam") {
  if (!value || !SAFE_NAME.test(value)) throw new Error(`Ongeldige ${field}`);
  return value;
}

function validatePath(value) {
  if (!value || !SAFE_PATH.test(value) || value.includes("..")) throw new Error("Ongeldig pad");
  return value;
}

async function api(method, path, body) {
  const opts = {
    method,
    headers: {
      "X-Requested-With": "smbadmin",
      ...(body ? { "Content-Type": "application/json" } : {})
    },
    body: body ? JSON.stringify(body) : undefined
  };
  const res = await fetch(API + path, opts);
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}

document.querySelectorAll("[data-page]").forEach(btn => {
  btn.addEventListener("click", () => {
    document.querySelectorAll("[data-page]").forEach(b => b.classList.remove("active"));
    btn.classList.add("active");
    document.querySelectorAll(".page").forEach(p => p.classList.add("d-none"));
    document.getElementById("page-" + btn.dataset.page).classList.remove("d-none");
    // collapse sidebar on mobile after navigation
    const nav = document.getElementById("sidebarNav");
    if (nav && window.innerWidth < 768) {
      bootstrap.Collapse.getOrCreateInstance(nav).hide();
    }
  });
});

function alertMsg(type, msg) {
  const box = document.getElementById("alertBox");
  box.innerHTML = `
    <div class="alert alert-${type} alert-dismissible fade show" role="alert">
      ${escapeHtml(msg)}
      <button type="button" class="btn-close" data-bs-dismiss="alert"></button>
    </div>`;
  setTimeout(() => {
    const alert = box.querySelector(".alert");
    if (alert) {
      alert.classList.remove("show");
      alert.addEventListener("transitionend", () => alert.remove(), { once: true });
    }
  }, 4000);
}

function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, s => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;"
  }[s]));
}

function yesNoBadge(val) {
  if (val === "yes") return '<span class="badge bg-success">ja</span>';
  if (val === "no")  return '<span class="badge bg-secondary">nee</span>';
  return '<span class="badge bg-light text-dark">-</span>';
}

function render() {
  document.getElementById("statUsers").innerText = state.users.length;
  document.getElementById("statGroups").innerText = state.groups.length;
  document.getElementById("statShares").innerText = state.shares.length;
  const cfg = state.smbconfig || {};
  document.getElementById("cfgNetbiosName").innerText = cfg["netbios name"] || "-";
  document.getElementById("cfgWorkgroup").innerText = cfg["workgroup"] || "-";
  document.getElementById("cfgInterfaces").innerText = cfg["interfaces"] || "-";

  const si = state.sysinfo || {};
  document.getElementById("siHostname").innerText = si.hostname || "-";
  document.getElementById("siIp").innerText       = si.ip       || "-";
  document.getElementById("siDistro").innerText   = si.distro   || "-";
  document.getElementById("siKernel").innerText   = si.kernel   || "-";
  document.getElementById("siArch").innerText     = si.arch     || "-";
  document.getElementById("siSamba").innerText    = si.samba    || "-";
  document.getElementById("siUptime").innerText   = si.uptime   || "-";

  fillSmbConfigForm(cfg);

  ["cfg-guest-account", "cfg-log-level", "cfg-logging"].forEach(id => {
    const cfgKey = Object.entries(CONFIG_FIELDS).find(([, v]) => v === id)?.[0];
    if (!cfgKey) return;
    const el = document.getElementById(id);
    if (!el) return;
    const currentVal = cfg[cfgKey] || "";
    if (currentVal && !Array.from(el.options).some(o => o.value === currentVal)) {
      const opt = document.createElement("option");
      opt.value = currentVal;
      opt.text = currentVal;
      el.appendChild(opt);
    }
    el.value = currentVal;
  });

  const ifaceEl = document.getElementById("cfg-interfaces");
  if (ifaceEl) {
    const currentVal = cfg["interfaces"] || "";
    ifaceEl.innerHTML = '<option value="">-- niet ingesteld --</option>' +
      (state.interfaces || []).map(iface => `<option value="${escapeHtml(iface)}">${escapeHtml(iface)}</option>`).join("");
    if (currentVal && !(state.interfaces || []).includes(currentVal)) {
      const opt = document.createElement("option");
      opt.value = currentVal;
      opt.text = currentVal;
      ifaceEl.appendChild(opt);
    }
    ifaceEl.value = currentVal;
  }

  document.getElementById("usersTable").innerHTML = state.users.map(u => `
    <tr>
      <td class="mono">${escapeHtml(u.name)}</td>
      <td>${u.disabled ? '<span class="badge bg-warning text-dark">uitgeschakeld</span>' : '<span class="badge bg-success">ingeschakeld</span>'}</td>
      <td>
        <button class="btn btn-sm btn-outline-secondary" onclick="openPasswordModal('${escapeHtml(u.name)}')">Wachtwoord</button>
        ${u.disabled
          ? `<button class="btn btn-sm btn-outline-success" onclick="enableUser('${escapeHtml(u.name)}')">Inschakelen</button>`
          : `<button class="btn btn-sm btn-outline-warning" onclick="disableUser('${escapeHtml(u.name)}')">Uitschakelen</button>`}
        <button class="btn btn-sm btn-outline-danger" onclick="deleteUser('${escapeHtml(u.name)}')">Verwijderen</button>
      </td>
    </tr>`).join("");

  document.getElementById("groupsTable").innerHTML = state.groups.map(g => `
    <tr>
      <td class="mono">${escapeHtml(g.name)}</td>
      <td>${(g.members || []).map(m => `
        <span class="badge bg-secondary me-1">
          ${escapeHtml(m)}
          <button type="button" class="btn-close btn-close-white ms-1" style="font-size:.6em;vertical-align:middle;" title="Verwijder uit groep" onclick="removeUserFromGroup('${escapeHtml(m)}','${escapeHtml(g.name)}')"></button>
        </span>`).join("")}</td>
      <td><button class="btn btn-sm btn-outline-danger" onclick="deleteGroup('${escapeHtml(g.name)}')">Verwijderen</button></td>
    </tr>`).join("");

  document.getElementById("sharesTable").innerHTML = state.shares.map(s => {
    const sn = escapeHtml(s.name);
    const groupOptions = `<option value=""${!s.group ? ' selected' : ''}>-- geen groep --</option>` +
      state.groups.map(g => `<option value="${escapeHtml(g.name)}"${s.group === g.name ? ' selected' : ''}>${escapeHtml(g.name)}</option>`).join("") +
      (/^[A-Za-z0-9._-]+$/.test(s.group) && !state.groups.some(g => g.name === s.group)
        ? `<option value="${escapeHtml(s.group)}" selected>${escapeHtml(s.group)}</option>` : "");
    return `
    <tr>
      <td class="mono">${sn}</td>
      <td class="mono">${escapeHtml(s.path)}</td>
      <td><select class="form-select form-select-sm" id="sg-${sn}">${groupOptions}</select></td>
      <td>
        <select class="form-select form-select-sm" id="sro-${sn}">
          <option value="no"${s.read_only !== 'yes' ? ' selected' : ''}>Lezen + schrijven</option>
          <option value="yes"${s.read_only === 'yes' ? ' selected' : ''}>Lezen</option>
        </select>
      </td>
      <td class="text-center">
        <input type="checkbox" class="form-check-input" id="sb-${sn}"${s.browseable !== 'no' ? ' checked' : ''}>
      </td>
      <td class="text-center">
        <input type="checkbox" class="form-check-input" id="sgo-${sn}"${s.guest_ok === 'yes' ? ' checked' : ''}>
      </td>
      <td class="text-center">
        <input type="checkbox" class="form-check-input" id="sop-${sn}"${s.oplocks !== 'no' ? ' checked' : ''}>
      </td>
      <td class="text-center">
        <input type="checkbox" class="form-check-input" id="sl2-${sn}"${s.level2_oplocks !== 'no' ? ' checked' : ''}>
      </td>
      <td class="text-center">
        <input type="checkbox" class="form-check-input" id="scn-${sn}"${s.change_notify !== 'no' ? ' checked' : ''}>
      </td>
      <td>
        <button class="btn btn-sm btn-outline-danger" onclick="deleteShare('${sn}')">Verwijderen</button>
      </td>
    </tr>`;
  }).join("");

  fillSelect("groupUserSelect", state.users.map(u => u.name));
  fillSelect("groupSelect", state.groups.map(g => g.name));
  const shareGroupEl = document.getElementById("shareGroup");
  shareGroupEl.innerHTML = `<option value="none">-- geen groep --</option>` +
    state.groups.map(g => `<option value="${escapeHtml(g.name)}">${escapeHtml(g.name)}</option>`).join("");

  document.getElementById("nfsTable").innerHTML = (state.nfs || []).map(e => {
    const ep = escapeHtml(e.path);
    const eid = btoa(e.path);
    return `
    <tr>
      <td class="mono">${ep}</td>
      <td><input type="text" class="form-control form-control-sm" id="nc-${eid}" value="${escapeHtml(e.client)}"${e.mixed ? ' disabled title="Verschillende opties per client: pas /etc/exports handmatig aan"' : ""}></td>
      <td><input type="text" class="form-control form-control-sm" id="no-${eid}" value="${escapeHtml(e.options)}"${e.mixed ? " disabled" : ""}></td>
      <td>
        <button class="btn btn-sm btn-outline-danger" onclick="deleteNfsExport('${ep}')">Verwijderen</button>
      </td>
    </tr>`;
  }).join("");
}

function fillSelect(id, values) {
  const el = document.getElementById(id);
  el.innerHTML = values.map(v => `<option value="${escapeHtml(v)}">${escapeHtml(v)}</option>`).join("");
}

async function loadAll(silent = false) {
  try {
    const [stateData, smbconfig, interfaces, sysinfo, nfs] = await Promise.all([
      api("GET", "/state"),
      api("GET", "/smbconfig"),
      api("GET", "/interfaces"),
      api("GET", "/sysinfo"),
      api("GET", "/nfs")
    ]);
    state = { ...stateData, smbconfig, interfaces, sysinfo, nfs };
    render();
  } catch (e) {
    if (!silent) alertMsg("danger", "Kan gegevens niet laden: " + e.message);
  }
  await loadMounts(silent);
}

async function createUser() {
  try {
    const username = validateName(document.getElementById("newUsername").value, "gebruikersnaam");
    const password = document.getElementById("newPassword").value;
    const passwordConfirm = document.getElementById("newPasswordConfirm").value;
    if (password.length < 8) throw new Error("Wachtwoord moet minimaal 8 tekens zijn");
    if (password !== passwordConfirm) throw new Error("Wachtwoorden komen niet overeen");
    await api("POST", "/users", { username, password });
    document.getElementById("newUsername").value = "";
    document.getElementById("newPassword").value = "";
    document.getElementById("newPasswordConfirm").value = "";
    alertMsg("success", "Gebruiker aangemaakt");
  } catch (e) { alertMsg("danger", e.message); return; }
  await loadAll(true);
}

let passwordModalUser = null;

function openPasswordModal(username) {
  passwordModalUser = username;
  document.getElementById("passwordModalUser").innerText = username;
  document.getElementById("changePassword").value = "";
  document.getElementById("changePasswordConfirm").value = "";
  new bootstrap.Modal(document.getElementById("passwordModal")).show();
}

async function savePassword() {
  try {
    const password = document.getElementById("changePassword").value;
    const confirmValue = document.getElementById("changePasswordConfirm").value;
    if (password.length < 8) throw new Error("Wachtwoord moet minimaal 8 tekens zijn");
    if (password !== confirmValue) throw new Error("Wachtwoorden komen niet overeen");
    await api("POST", `/users/${encodeURIComponent(passwordModalUser)}/password`, { password });
    bootstrap.Modal.getInstance(document.getElementById("passwordModal")).hide();
    alertMsg("success", `Wachtwoord van ${passwordModalUser} gewijzigd`);
  } catch (e) { alertMsg("danger", e.message); }
}

async function disableUser(username) {
  if (!confirm(`Gebruiker ${username} uitschakelen?`)) return;
  try {
    await api("POST", `/users/${encodeURIComponent(username)}/disable`);
    alertMsg("success", "Gebruiker uitgeschakeld");
    const u = state.users.find(u => u.name === username);
    if (u) { u.disabled = true; render(); }
  } catch (e) { alertMsg("danger", e.message); }
}

async function enableUser(username) {
  if (!confirm(`Gebruiker ${username} inschakelen?`)) return;
  try {
    await api("POST", `/users/${encodeURIComponent(username)}/enable`);
    alertMsg("success", "Gebruiker ingeschakeld");
    const u = state.users.find(u => u.name === username);
    if (u) { u.disabled = false; render(); }
  } catch (e) { alertMsg("danger", e.message); }
}

async function deleteUser(username) {
  if (!confirm(`Gebruiker ${username} verwijderen?`)) return;
  try {
    await api("DELETE", `/users/${encodeURIComponent(username)}`);
    alertMsg("success", "Gebruiker verwijderd");
    state.users = state.users.filter(u => u.name !== username);
    render();
  } catch (e) { alertMsg("danger", e.message); return; }
  await loadAll(true);
}

async function createGroup() {
  try {
    const groupname = validateName(document.getElementById("newGroup").value, "groepsnaam");
    await api("POST", "/groups", { groupname });
    document.getElementById("newGroup").value = "";
    alertMsg("success", "Groep aangemaakt");
  } catch (e) { alertMsg("danger", e.message); return; }
  await loadAll(true);
}

async function addUserToGroup() {
  try {
    const username = document.getElementById("groupUserSelect").value;
    const groupname = document.getElementById("groupSelect").value;
    validateName(username, "gebruikersnaam");
    validateName(groupname, "groepsnaam");
    await api("POST", "/groups/add-user", { username, groupname });
    alertMsg("success", "Gebruiker toegevoegd aan groep");
  } catch (e) { alertMsg("danger", e.message); return; }
  await loadAll(true);
}

async function removeUserFromGroup(username, groupname) {
  if (!confirm(`Gebruiker ${username} uit groep ${groupname} verwijderen?`)) return;
  try {
    await api("POST", "/groups/remove-user", { username, groupname });
    alertMsg("success", `Gebruiker ${username} verwijderd uit groep ${groupname}`);
  } catch (e) { alertMsg("danger", e.message); return; }
  await loadAll(true);
}

async function deleteGroup(groupname) {
  if (!confirm(`Groep ${groupname} verwijderen?`)) return;
  try {
    await api("DELETE", `/groups/${encodeURIComponent(groupname)}`);
    alertMsg("success", "Groep verwijderd");
  } catch (e) { alertMsg("danger", e.message); return; }
  await loadAll(true);
}

async function createShare() {
  try {
    const name = validateName(document.getElementById("shareName").value, "share naam");
    const path = validatePath(document.getElementById("sharePath").value);
    const group = document.getElementById("shareGroup").value;
    if (group !== "none") validateName(group, "groepsnaam");
    await api("POST", "/shares", { name, path, group });
    document.getElementById("shareName").value = "";
    document.getElementById("sharePath").value = "";
    alertMsg("success", "Share aangemaakt");
  } catch (e) { alertMsg("danger", e.message); return; }
  await loadAll(true);
}

async function updateShare(sharename, silent = false) {
  try {
    validateName(sharename, "share naam");
    const group = document.getElementById("sg-" + sharename).value;
    const read_only = document.getElementById("sro-" + sharename).value;
    const browseable = document.getElementById("sb-" + sharename).checked ? "yes" : "no";
    const guest_ok = document.getElementById("sgo-" + sharename).checked ? "yes" : "no";
    const oplocks = document.getElementById("sop-" + sharename).checked ? "yes" : "no";
    const level2_oplocks = document.getElementById("sl2-" + sharename).checked ? "yes" : "no";
    const change_notify = document.getElementById("scn-" + sharename).checked ? "yes" : "no";
    if (group) validateName(group, "groepsnaam");
    await api("POST", `/shares/${encodeURIComponent(sharename)}/update`, { group, read_only, browseable, guest_ok, oplocks, level2_oplocks, change_notify });
    if (!silent) alertMsg("success", `Share ${escapeHtml(sharename)} opgeslagen`);
  } catch (e) { alertMsg("danger", `${sharename}: ${e.message}`); return false; }
  if (!silent) await loadAll(true);
  return true;
}

async function updateAllShares() {
  try {
    let failed = false;
    for (const s of state.shares) {
      if (!await updateShare(s.name, true)) failed = true;
    }
    if (!failed) alertMsg("success", "Alle shares opgeslagen");
  } catch (e) { alertMsg("danger", e.message); return; }
  await loadAll(true);
}

async function deleteShare(sharename) {
  if (!confirm(`Share ${sharename} verwijderen? De map op schijf blijft bewaard.`)) return;
  try {
    await api("DELETE", `/shares/${encodeURIComponent(sharename)}`);
    alertMsg("success", "Share verwijderd");
  } catch (e) { alertMsg("danger", e.message); return; }
  await loadAll(true);
}

function fillSmbConfigForm(cfg) {
  for (const [key, id] of Object.entries(CONFIG_FIELDS)) {
    const el = document.getElementById(id);
    if (el) setFieldValue(el, cfg[key] || "");
  }
}

// A select silently becomes empty for a value it does not offer, and saving
// would then delete the setting. Match without case, otherwise add the value.
function setFieldValue(el, value) {
  if (el.tagName === "SELECT" && value) {
    let option = Array.from(el.options).find(o => o.value.toLowerCase() === value.toLowerCase());
    if (!option) {
      option = document.createElement("option");
      option.value = value;
      option.text = value;
      el.appendChild(option);
    }
    option.value = value;
  }
  el.value = value;
}

async function saveSmbConfig() {
  try {
    const data = {};
    for (const [key, id] of Object.entries(CONFIG_FIELDS)) {
      const el = document.getElementById(id);
      if (el) data[key] = el.value;
    }
    await api("POST", "/smbconfig", data);
    alertMsg("success", "Configuratie opgeslagen");
  } catch (e) { alertMsg("danger", e.message); return; }
  await loadAll(true);
}

async function createNfsExport() {
  try {
    const path = validatePath(document.getElementById("nfsPath").value);
    const client = document.getElementById("nfsClient").value.trim() || "*";
    const options = document.getElementById("nfsOptions").value.trim() || "rw,sync,no_subtree_check";
    await api("POST", "/nfs", { path, client, options });
    document.getElementById("nfsPath").value = "";
    document.getElementById("nfsClient").value = "";
    document.getElementById("nfsOptions").value = "";
    alertMsg("success", "NFS export aangemaakt");
  } catch (e) { alertMsg("danger", e.message); return; }
  await loadAll(true);
}

async function updateNfsExport(path, silent = false) {
  try {
    validatePath(path);
    const eid = btoa(path);
    const client = document.getElementById("nc-" + eid).value.trim();
    const options = document.getElementById("no-" + eid).value.trim();
    await api("POST", "/nfs/update", { path, client, options });
    if (!silent) alertMsg("success", `NFS export ${escapeHtml(path)} opgeslagen`);
  } catch (e) { alertMsg("danger", `${path}: ${e.message}`); return false; }
  if (!silent) await loadAll(true);
  return true;
}

async function updateAllNfsExports() {
  try {
    // One at a time, and skip exports the page cannot edit (different options per client)
    let failed = false;
    for (const e of (state.nfs || []).filter(x => !x.mixed)) {
      if (!await updateNfsExport(e.path, true)) failed = true;
    }
    if (failed) return;
    alertMsg("success", "Alle NFS exports opgeslagen");
  } catch (e) { alertMsg("danger", e.message); return; }
  await loadAll(true);
}

async function deleteNfsExport(path) {
  if (!confirm(`NFS export ${path} verwijderen? De map op schijf blijft bewaard.`)) return;
  try {
    await api("DELETE", `/nfs/${path.slice(1)}`);
    alertMsg("success", "NFS export verwijderd");
  } catch (e) { alertMsg("danger", e.message); return; }
  await loadAll(true);
}

async function loadMounts(silent = false) {
  try {
    const [mounts, disks] = await Promise.all([
      api("GET", "/mounts"),
      api("GET", "/mounts/disks")
    ]);
    state.mounts = mounts;
    state.disks = disks;
    renderMounts();
  } catch (e) {
    if (!silent) alertMsg("danger", "Kan schijfgegevens niet laden: " + e.message);
  }
}

function renderMounts() {
  const disks = state.disks || [];
  const mountedUuids = new Set((state.mounts || []).map(m => m.uuid).filter(Boolean));
  document.getElementById("disksTable").innerHTML = disks.length
    ? disks.map(d => {
        const hasUuid = !!d.uuid && !mountedUuids.has(d.uuid);
        const btnUse = hasUuid
          ? `<button class="btn btn-sm btn-outline-primary" onclick="useDiskUuid('${escapeHtml(d.uuid)}','${escapeHtml(d.fstype)}')">Gebruik UUID</button>`
          : (d.uuid && mountedUuids.has(d.uuid)
              ? `<span class="badge bg-success">In gebruik</span>`
              : `<span class="text-muted">-</span>`);
        return `<tr>
          <td class="mono">${escapeHtml(d.name)}</td>
          <td><span class="badge bg-secondary">${escapeHtml(d.type)}</span></td>
          <td class="mono">${escapeHtml(d.uuid) || '<span class="text-muted">-</span>'}</td>
          <td>${escapeHtml(d.fstype) || '<span class="text-muted">-</span>'}</td>
          <td>${escapeHtml(d.size)}</td>
          <td>${escapeHtml(d.label) || '<span class="text-muted">-</span>'}</td>
          <td class="mono">${escapeHtml(d.mountpoint) || '<span class="text-muted">-</span>'}</td>
          <td>${btnUse}</td>
        </tr>`;
      }).join("")
    : '<tr><td colspan="8" class="text-muted">Geen schijven gevonden</td></tr>';

  const mounts = state.mounts || [];
  document.getElementById("mountsTable").innerHTML = mounts.length
    ? mounts.map(m => {
        const uuid = escapeHtml(m.uuid);
        const spec = escapeHtml(m.spec);
        const display = m.uuid ? `<span class="mono">${uuid}</span>` : `<span class="mono">${spec}</span>`;
        const autoBadge = m.auto
          ? '<span class="badge bg-success">ja</span>'
          : '<span class="badge bg-secondary">nee</span>';
        const editBtn = m.uuid
          ? `<button class="btn btn-sm btn-outline-secondary" onclick="openEditMount('${uuid}','${escapeHtml(m.mountpoint)}','${escapeHtml(m.fstype)}','${escapeHtml(m.options)}')">Bewerken</button> `
          : `<button class="btn btn-sm btn-outline-secondary" onclick="openEditMountBySpec('${escapeHtml(m.spec)}','${escapeHtml(m.mountpoint)}','${escapeHtml(m.fstype)}','${escapeHtml(m.options)}')">Bewerken</button> `;
        const delBtn = m.uuid
          ? `<button class="btn btn-sm btn-outline-danger" onclick="removeMount('${uuid}')">Verwijderen</button>`
          : `<button class="btn btn-sm btn-outline-danger" onclick="removeBySpec('${escapeHtml(m.spec)}')">Verwijderen</button>`;
        return `<tr>
          <td>${display}</td>
          <td class="mono">${escapeHtml(m.mountpoint)}</td>
          <td>${escapeHtml(m.fstype)}</td>
          <td class="mono">${escapeHtml(m.options)}</td>
          <td>${autoBadge}</td>
          <td>${editBtn}${delBtn}</td>
        </tr>`;
      }).join("")
    : '<tr><td colspan="6" class="text-muted">Geen mounts geconfigureerd</td></tr>';

  // Populate UUID dropdown with available (not yet in fstab) disk UUIDs
  const uuidSel = document.getElementById("mountUuid");
  if (uuidSel) {
    const currentVal = uuidSel.value;
    uuidSel.innerHTML = '<option value="">— Selecteer UUID —</option>';
    (state.disks || [])
      .filter(d => d.uuid && !mountedUuids.has(d.uuid))
      .forEach(d => {
        const opt = document.createElement("option");
        opt.value = d.uuid;
        const label = [d.uuid, d.name, d.label, d.fstype, d.size]
          .filter(Boolean).join(" · ");
        opt.textContent = label;
        uuidSel.appendChild(opt);
      });
    if ([...uuidSel.options].some(o => o.value === currentVal)) uuidSel.value = currentVal;
  }

  // Populate mountpoint datalist from all known paths: NFS exports, Samba share paths, existing fstab mountpoints
  const allPaths = [
    ...(state.nfs || []).map(e => e.path),
    ...(state.shares || []).map(s => s.path),
    ...(state.mounts || []).map(m => m.mountpoint),
  ].filter(Boolean);
  const uniquePaths = [...new Set(allPaths)].sort();
  const dl = document.getElementById("mountpointSuggestions");
  if (dl) {
    dl.innerHTML = "";
    uniquePaths.forEach(p => {
      const opt = document.createElement("option");
      opt.value = p;
      dl.appendChild(opt);
    });
  }
}

function onMountUuidChange() {
  const uuidSel = document.getElementById("mountUuid");
  const uuid = uuidSel ? uuidSel.value : "";
  if (!uuid) return;
  const disk = (state.disks || []).find(d => d.uuid === uuid);
  if (disk && disk.fstype) {
    const sel = document.getElementById("mountFstype");
    if (sel && [...sel.options].some(o => o.value === disk.fstype)) sel.value = disk.fstype;
  }
}

function useDiskUuid(uuid, fstype) {
  const sel = document.getElementById("mountUuid");
  if (sel && [...sel.options].some(o => o.value === uuid)) {
    sel.value = uuid;
  }
  if (fstype) {
    const fsSel = document.getElementById("mountFstype");
    if (fsSel && [...fsSel.options].some(o => o.value === fstype)) fsSel.value = fstype;
  }
  const btn = document.querySelector('[data-page="mounts"]');
  if (btn) btn.click();
  if (sel) sel.focus();
}

async function addMount() {
  try {
    const uuid = document.getElementById("mountUuid").value.trim();
    if (!uuid) throw new Error("UUID is verplicht");
    const mountpoint = validatePath(document.getElementById("mountPoint").value.trim());
    const fstype = document.getElementById("mountFstype").value;
    const options = document.getElementById("mountOptions").value.trim() || "defaults";
    await api("POST", "/mounts", { uuid, mountpoint, fstype, options });
    document.getElementById("mountUuid").value = "";
    document.getElementById("mountPoint").value = "";
    document.getElementById("mountOptions").value = "defaults";
    alertMsg("success", "Mount toegevoegd aan fstab");
    await loadMounts();
  } catch (e) { alertMsg("danger", e.message); }
}

function openEditMount(uuid, mountpoint, fstype, options) {
  document.getElementById("editMountUuid").value = uuid;
  document.getElementById("editMountSpec").value = "";
  const display = document.getElementById("editMountUuidDisplay");
  if (display) display.value = uuid;
  document.getElementById("editMountPoint").value = mountpoint;
  document.getElementById("editMountOptions").value = options;
  const fsSel = document.getElementById("editMountFstype");
  if ([...fsSel.options].some(o => o.value === fstype)) fsSel.value = fstype;
  new bootstrap.Modal(document.getElementById("editMountModal")).show();
}

function openEditMountBySpec(spec, mountpoint, fstype, options) {
  document.getElementById("editMountUuid").value = "";
  document.getElementById("editMountSpec").value = spec;
  const display = document.getElementById("editMountUuidDisplay");
  if (display) display.value = spec;
  document.getElementById("editMountPoint").value = mountpoint;
  document.getElementById("editMountOptions").value = options;
  const fsSel = document.getElementById("editMountFstype");
  if ([...fsSel.options].some(o => o.value === fstype)) fsSel.value = fstype;
  new bootstrap.Modal(document.getElementById("editMountModal")).show();
}

async function saveEditMount() {
  try {
    const uuid = document.getElementById("editMountUuid").value;
    const spec = document.getElementById("editMountSpec").value;
    const mountpoint = validatePath(document.getElementById("editMountPoint").value.trim());
    const fstype = document.getElementById("editMountFstype").value;
    const options = document.getElementById("editMountOptions").value.trim() || "defaults";
    if (spec) {
      await api("POST", "/mounts/update-by-spec", { spec, mountpoint, fstype, options });
    } else {
      await api("POST", "/mounts/update", { uuid, mountpoint, fstype, options });
    }
    bootstrap.Modal.getInstance(document.getElementById("editMountModal")).hide();
    alertMsg("success", "Mount bijgewerkt");
    await loadMounts();
  } catch (e) { alertMsg("danger", e.message); }
}

async function removeMount(uuid) {
  if (!confirm(`Mount met UUID ${uuid} verwijderen uit fstab?`)) return;
  try {
    await api("DELETE", `/mounts/${encodeURIComponent(uuid)}`);
    alertMsg("success", "Mount verwijderd uit fstab");
    await loadMounts();
  } catch (e) { alertMsg("danger", e.message); }
}

async function removeBySpec(spec) {
  if (!confirm(`Mount ${spec} verwijderen uit fstab?`)) return;
  try {
    await api("POST", "/mounts/remove-by-spec", { spec });
    alertMsg("success", "Mount verwijderd uit fstab");
    await loadMounts();
  } catch (e) { alertMsg("danger", e.message); }
}

async function waitForServerAndReload() {
  const deadline = Date.now() + 60000;
  while (Date.now() < deadline) {
    await new Promise(r => setTimeout(r, 2000));
    try {
      await api("GET", "/sysinfo");
      location.reload();
      return;
    } catch (_) {
      // server not yet ready, keep polling
    }
  }
  location.reload();
}

async function doUpdate() {
  if (!confirm("SMB WebAdmin updaten via git pull + install.sh update?")) return;
  const btn = document.getElementById("btnUpdate");
  const outputEl = document.getElementById("updateOutput");
  btn.disabled = true;
  btn.textContent = "⏳ Bezig...";
  outputEl.classList.add("d-none");
  outputEl.textContent = "";
  try {
    const result = await api("POST", "/update");
    outputEl.textContent = result.output || "Update klaar.";
    outputEl.classList.remove("d-none");
    alertMsg("success", "Update succesvol afgerond – pagina wordt herladen zodra de service terug is…");
    waitForServerAndReload();
  } catch (e) {
    alertMsg("danger", "Update mislukt: " + e.message);
    btn.disabled = false;
    btn.textContent = "🔄 Updaten";
  }
}

loadAll();

(async () => {
  try {
    const v = await api("GET", "/version");
    const verEl = document.getElementById("appVersion");
    const cpEl  = document.getElementById("appCopyright");
    if (verEl) verEl.textContent = v.version || "";
    if (cpEl)  cpEl.textContent  = v.copyright || "";
  } catch (_) {}
})();
