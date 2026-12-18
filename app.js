const $ = (s) => document.querySelector(s);
const TEXT_MODEL = "gemini-3.5-flash-lite";
const TTS_MODELS = ["gemini-2.5-flash-preview-tts", "gemini-3.1-flash-tts-preview"];

const MODE_DESC = {
  studio1:
    "Studio review produk: meja kayu cokelat, kadang memakai alas putar hitam. Produk ditampilkan dari sisi depan, belakang, dan sudut lain. Kamera selalu fokus ke produk.",
  studio2:
    "Studio 2 yang harus sama persis di semua sudut: meja putih bertekstur, pencahayaan lembut. Di kiri ada dinding busa peredam piramida dengan logo BOSS AUDIO 88 di bagian atas busa dan neon ungu di sekelilingnya. Di kanan ada etalase kaca tinggi berlampu sedikit hangat berisi pajangan mic dinamis dan headphone (Shure SM58, SM58 Beta, Shure MV7 hitam, ATH-M20x, AKG, Maono HM700, lengkap dengan box). Miniatur drum, gitar, dan keyboard di atas etalase. Pot kecil tanaman hijau di meja review. Latar blur saat fokus ke produk.",
  outdoor:
    "Outdoor: produk dipegang tangan, sesekali di atas alas putar hitam di meja berpermukaan rumput. Latar banyak tanaman hijau segar. Kamera wajib tetap fokus ke produk.",
};

let images = []; // {mime, data}
let data = null;

/* ---------- API key ---------- */
const getKey = () => localStorage.getItem("sapb_key") || "";
function refreshKeyStatus() {
  $("#keyStatus").textContent = getKey() ? "Key tersimpan di browser ini." : "Belum ada key.";
}
$("#saveKey").onclick = () => {
  const v = $("#apiKey").value.trim();
  if (!v) return;
  localStorage.setItem("sapb_key", v);
  $("#apiKey").value = "";
  refreshKeyStatus();
};
$("#clearKey").onclick = () => {
  localStorage.removeItem("sapb_key");
  refreshKeyStatus();
};
$("#toggleKey").onclick = () => {
  const i = $("#apiKey");
  i.type = i.type === "password" ? "text" : "password";
  $("#toggleKey").textContent = i.type === "password" ? "Lihat" : "Sembunyi";
};
refreshKeyStatus();

/* ---------- Tab ---------- */
document.querySelectorAll(".tab").forEach((b) => {
  b.onclick = () => {
    document.querySelectorAll(".tab").forEach((x) => x.classList.remove("active"));
    document.querySelectorAll(".panel").forEach((x) => x.classList.remove("active"));
    b.classList.add("active");
    $("#" + b.dataset.tab).classList.add("active");
  };
});

/* ---------- Foto produk ---------- */
function resizeImage(file) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const max = 1024;
      const r = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * r);
      c.height = Math.round(img.height * r);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      resolve({ mime: "image/jpeg", data: c.toDataURL("image/jpeg", 0.85).split(",")[1] });
    };
    img.src = URL.createObjectURL(file);
  });
}
$("#files").onchange = async (e) => {
  for (const f of e.target.files) {
    if (images.length >= 5) break;
    images.push(await resizeImage(f));
  }
  e.target.value = "";
  renderThumbs();
};
function renderThumbs() {
  $("#thumbs").innerHTML = "";
  images.forEach((im, i) => {
    const d = document.createElement("div");
    d.innerHTML = `<img src="data:${im.mime};base64,${im.data}"><button type="button">×</button>`;
    d.querySelector("button").onclick = () => {
      images.splice(i, 1);
      renderThumbs();
    };
    $("#thumbs").appendChild(d);
  });
}

/* ---------- Panggil Gemini ---------- */
async function gemini(model, body) {
  const key = getKey();
  if (!key) throw new Error("API key belum diisi. Buka Pengaturan API Key di atas.");
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify(body),
    }
  );
  const json = await res.json();
  if (!res.ok) throw new Error(json.error?.message || "Permintaan gagal.");
  return json;
}

/* ---------- Buat konten ---------- */
$("#btnGenerate").onclick = async () => {
  if (!images.length) return ($("#status").textContent = "Unggah minimal 1 foto produk.");
  const n = Math.min(10, Math.max(1, parseInt($("#sceneCount").value) || 5));
  const mode = $("#mode").value;
  const prompt = `Kamu adalah kreator konten affiliate TikTok profesional. Lihat foto produk yang dilampirkan.
Buat konten video review REALISTIS 100% (bukan animasi) berbahasa Indonesia, gaya santai dan meyakinkan. Jangan sebut harga.
Nama produk dari pengguna: ${$("#namaProduk").value || "(baca dari foto)"}
Topik/judul dari pengguna: ${$("#topik").value || "(buatkan yang menarik)"}
Keunggulan dari pengguna: ${$("#keunggulan").value || "(tentukan sendiri dari foto)"}
Mode lokasi: ${MODE_DESC[mode]}
Jumlah scene: ${n}, masing-masing 10 detik, jadi naskah voice over total sekitar ${n * 25} kata.
Aturan: SEMUA isi (ide visual, gerakan, latar, deskripsi presenter, prompt) wajib bahasa Indonesia. Setiap prompt_flow harus mandiri, menyebut produk, latar, gerakan kamera, dan pencahayaan, serta kamera fokus ke produk. Latar harus konsisten di semua scene.
Balas HANYA JSON dengan bentuk:
{"nama_produk":"","judul":"","keunggulan":["",""],"naskah":"",
"scenes":[{"ide_visual":"","gerakan":"","latar":"","presenter":"","prompt_flow":""}],
"cover":{"teks":"","prompt":""},"caption":"","hashtag":["#..."]}`;

  $("#btnGenerate").disabled = true;
  $("#status").textContent = "Sedang membuat konten...";
  try {
    const parts = images.map((im) => ({ inline_data: { mime_type: im.mime, data: im.data } }));
    parts.push({ text: prompt });
    const json = await gemini(TEXT_MODEL, {
      contents: [{ parts }],
      generationConfig: { responseMimeType: "application/json" },
    });
    data = JSON.parse(json.candidates[0].content.parts[0].text);
    fillAll();
    $("#status").textContent = "Selesai. Cek tab 2, 3, dan 4.";
  } catch (e) {
    $("#status").textContent = "Gagal: " + e.message;
  }
  $("#btnGenerate").disabled = false;
};

function fillAll() {
  if (!$("#namaProduk").value) $("#namaProduk").value = data.nama_produk || "";
  if (!$("#topik").value) $("#topik").value = data.judul || "";
  if (!$("#keunggulan").value) $("#keunggulan").value = (data.keunggulan || []).join("\n");
  $("#naskahWrap").classList.remove("hidden");
  $("#naskah").value = data.naskah || "";
  $("#voText").value = data.naskah || "";
  $("#coverText").value = data.cover?.teks || "";
  $("#coverPrompt").value = data.cover?.prompt || "";
  $("#caption").value = data.caption || "";
  $("#hashtag").value = (data.hashtag || []).join(" ");
  renderScenes();
}
$("#naskah").oninput = () => ($("#voText").value = $("#naskah").value);

/* ---------- Scene ---------- */
const FIELDS = [
  ["ide_visual", "Ide visual"],
  ["gerakan", "Gerakan"],
  ["latar", "Latar"],
  ["presenter", "Deskripsi presenter"],
  ["prompt_flow", "Prompt untuk Flow"],
];
function renderScenes() {
  const box = $("#scenes");
  box.innerHTML = "";
  document.querySelector("#t2 > .hint").classList.add("hidden");
  data.scenes.forEach((sc, i) => {
    const d = document.createElement("div");
    d.className = "scene";
    d.innerHTML = `<h3>Scene ${i + 1} (10 detik)</h3>`;
    FIELDS.forEach(([k, label]) => {
      const l = document.createElement("label");
      l.textContent = label;
      const t = document.createElement("textarea");
      t.rows = k === "prompt_flow" ? 5 : 2;
      t.value = sc[k] || "";
      t.oninput = () => (sc[k] = t.value);
      d.append(l, t);
      if (k === "prompt_flow") {
        const b = document.createElement("button");
        b.className = "copy";
        b.textContent = "Salin prompt";
        b.onclick = () => copyText(t.value, b);
        d.append(b);
      }
    });
    box.appendChild(d);
  });
}

/* ---------- Salin ---------- */
function copyText(text, btn) {
  navigator.clipboard.writeText(text).then(() => {
    const old = btn.textContent;
    btn.textContent = "Tersalin ✓";
    setTimeout(() => (btn.textContent = old), 1200);
  });
}
document.querySelectorAll("button.copy[data-target]").forEach((b) => {
  b.onclick = () => copyText($("#" + b.dataset.target).value, b);
});

/* ---------- Voice over (Gemini TTS) ---------- */
function pcmToWav(pcm, rate = 24000) {
  const h = new ArrayBuffer(44);
  const v = new DataView(h);
  const w = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  w(0, "RIFF");
  v.setUint32(4, 36 + pcm.length, true);
  w(8, "WAVE");
  w(12, "fmt ");
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, rate, true);
  v.setUint32(28, rate * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  w(36, "data");
  v.setUint32(40, pcm.length, true);
  return new Blob([h, pcm], { type: "audio/wav" });
}
$("#btnTTS").onclick = async () => {
  const text = $("#voText").value.trim();
  if (!text) return ($("#ttsStatus").textContent = "Naskah masih kosong.");
  $("#btnTTS").disabled = true;
  $("#ttsStatus").textContent = "Membuat suara...";
  try {
    const body = {
      contents: [{ parts: [{ text: `${$("#voStyle").value} ${text}` }] }],
      generationConfig: {
        responseModalities: ["AUDIO"],
        speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: $("#voVoice").value } } },
      },
    };
    let audio = null;
    let lastErr = "tidak ada audio";
    for (const m of TTS_MODELS) {
      try {
        const json = await gemini(m, body);
        const parts = json.candidates?.[0]?.content?.parts || [];
        audio = parts.map((p) => p.inlineData || p.inline_data).find((x) => x && x.data);
        if (audio) break;
        lastErr = json.candidates?.[0]?.finishReason || json.promptFeedback?.blockReason || "tidak ada audio";
      } catch (err) {
        lastErr = err.message;
      }
    }
    if (!audio) throw new Error(lastErr);
    const b64 = audio.data;
    const bin = atob(b64);
    const pcm = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) pcm[i] = bin.charCodeAt(i);
    const url = URL.createObjectURL(pcmToWav(pcm));
    $("#player").src = url;
    $("#player").classList.remove("hidden");
    $("#dlAudio").href = url;
    $("#dlAudio").classList.remove("hidden");
    $("#ttsStatus").textContent = "Selesai.";
  } catch (e) {
    $("#ttsStatus").textContent = "Gagal: " + e.message;
  }
  $("#btnTTS").disabled = false;
};

/* ---------- Pasang sebagai aplikasi (PWA) ---------- */
if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("sw.js").catch(() => {});
}
