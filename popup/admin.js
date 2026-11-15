"use strict";

/* ---------- CONFIG ---------- */
const CONFIG = {
    // Your Cloudflare Worker URL, no trailing slash, e.g.
    // "https://mandulas-popup.yourname.workers.dev"
    API_URL: "https://mandulas-admin.bnjmnsmk.workers.dev",
};

const $ = (id) => document.getElementById(id);

// The password only lives in memory. It is checked by the Worker, never in the browser.
let adminPassword = null;

function authHeaders(extra) {
    return Object.assign({ "X-Admin-Password": encodeURIComponent(adminPassword || "") }, extra);
}

/* ---------- VIEWS ---------- */
function showView(name) {
    $("login-view").hidden = name !== "login";
    $("upload-view").hidden = name !== "upload";
}

function showMessage(el, text) {
    el.textContent = text || "";
    el.hidden = !text;
}

/* ---------- LOGIN ---------- */
$("toggle-password").addEventListener("click", () => {
    const input = $("password");
    const show = input.type === "password";
    input.type = show ? "text" : "password";
    $("toggle-password").textContent = show ? "Elrejt" : "Mutat";
});

$("login-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const errorEl = $("login-error");
    const button = $("login-submit");
    showMessage(errorEl, "");

    if (!CONFIG.API_URL) {
        showMessage(errorEl, "Az API_URL nincs beállítva az admin.js-ben.");
        return;
    }
    const password = $("password").value;
    if (!password) {
        showMessage(errorEl, "Kérlek, add meg a jelszót.");
        return;
    }

    button.disabled = true;
    button.textContent = "Ellenőrzés…";
    adminPassword = password;
    try {
        const res = await fetch(CONFIG.API_URL + "/check", {
            method: "POST",
            headers: authHeaders(),
        });
        if (res.ok) {
            $("password").value = "";
            showView("upload");
        } else {
            adminPassword = null;
            showMessage(errorEl, res.status === 401 ? "Hibás jelszó." : "Szerverhiba (HTTP " + res.status + ").");
            $("password").value = "";
        }
    } catch {
        adminPassword = null;
        showMessage(errorEl, "A szerver nem érhető el. Ellenőrizd az API_URL-t és az internetkapcsolatot.");
    } finally {
        button.disabled = false;
        button.textContent = "Belépés";
    }
});

$("logout").addEventListener("click", () => {
    adminPassword = null;
    clearFile();
    showView("login");
});

/* ---------- UPLOADER ---------- */
let selectedFile = null;
let previewUrl = null;

const dropzone = $("dropzone");
const fileInput = $("file-input");

$("mode-hint").textContent = "A kép a szerverre kerül, és popup.jpg néven mentődik.";

function pickFile(file) {
    if (!file) return;
    showMessage($("upload-error"), "");
    showMessage($("upload-success"), "");
    if (!file.type.startsWith("image/")) {
        showMessage($("upload-error"), "Kérlek, képfájlt válassz.");
        return;
    }
    selectedFile = file;
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    previewUrl = URL.createObjectURL(file);
    $("preview").src = previewUrl;
    $("preview").hidden = false;
    $("dropzone-text").hidden = true;
    $("file-name").textContent = file.name;
    $("upload-btn").disabled = false;
}

function clearFile() {
    selectedFile = null;
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    previewUrl = null;
    $("preview").hidden = true;
    $("preview").removeAttribute("src");
    $("dropzone-text").hidden = false;
    $("file-name").textContent = "";
    $("upload-btn").disabled = true;
}

dropzone.addEventListener("click", () => fileInput.click());
dropzone.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        fileInput.click();
    }
});
dropzone.addEventListener("dragover", (e) => {
    e.preventDefault();
    dropzone.classList.add("dragging");
});
dropzone.addEventListener("dragleave", () => dropzone.classList.remove("dragging"));
dropzone.addEventListener("drop", (e) => {
    e.preventDefault();
    dropzone.classList.remove("dragging");
    pickFile(e.dataTransfer.files[0]);
});
fileInput.addEventListener("change", () => {
    pickFile(fileInput.files[0]);
    fileInput.value = "";
});

// The homepage loads popup/popup.jpg, so everything is converted to JPEG.
async function toJpeg(file) {
    const bitmap = await createImageBitmap(file);
    const canvas = document.createElement("canvas");
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#ffffff"; // JPEG has no transparency
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0);
    bitmap.close();
    return new Promise((resolve, reject) =>
        canvas.toBlob(
            (blob) => (blob ? resolve(blob) : reject(new Error("Az átalakítás nem sikerült."))),
            "image/jpeg",
            0.92
        )
    );
}

$("upload-btn").addEventListener("click", async () => {
    if (!selectedFile) return;
    const button = $("upload-btn");
    showMessage($("upload-error"), "");
    showMessage($("upload-success"), "");
    button.disabled = true;
    button.textContent = "Feltöltés…";
    try {
        const jpeg = await toJpeg(selectedFile);
        const res = await fetch(CONFIG.API_URL + "/upload", {
            method: "POST",
            headers: authHeaders({ "Content-Type": "image/jpeg" }),
            body: jpeg,
        });

        if (!res.ok) {
            let message = "A feltöltés nem sikerült (HTTP " + res.status + ").";
            try {
                const data = await res.json();
                if (data && data.error) message = data.error;
            } catch { /* keep the generic message */ }
            throw new Error(message);
        }

        showMessage($("upload-success"), "A popup kép lecserélve.");
        clearFile();
    } catch (err) {
        showMessage($("upload-error"), err instanceof TypeError
            ? "A szerver nem érhető el."
            : err.message || "A feltöltés nem sikerült.");
        button.disabled = !selectedFile;
    } finally {
        button.textContent = "Feltöltés és csere";
    }
});

$("delete-btn").addEventListener("click", async () => {
  if (!confirm("Biztosan törlöd a jelenlegi popup képet?")) {
    return;
  }
  const button = $("delete-btn")
  showMessage($("upload-error"), "")
  showMessage($("upload-success"), "")
  button.disabled = true
  button.textContent = "Törlés…"
  try {
    const res = await fetch(CONFIG.API_URL + "/delete", {
        method: "POST",
        headers: authHeaders()
    })
    if (!res.ok) {
        let message = "A törlés nem sikerült: " + res.status 
        throw new Error(message)
    }
    showMessage($("upload-success"), "A popup kép törölve.")
  } catch (err) {
    showMessage($("upload-error"), err instanceof TypeError
        ? "A szerver nem érhető el."
        : err.message || "A törlés nem sikerült.");
  } finally {
    button.disabled = false
    button.textContent = "Jelenlegi popup törlése"
  }
});

/* ---------- START ---------- */
showView("login");
