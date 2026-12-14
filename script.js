const composer = document.getElementById("composer");
const input = document.getElementById("messageInput");
const chat = document.getElementById("chat");
const micButton = document.getElementById("micButton");
const sendButton = composer.querySelector('button[type="submit"]');
const imageButton = document.getElementById("imageButton");
const imageInput = document.getElementById("imageInput");
const imagePreview = document.getElementById("imagePreview");
const newChatButton = document.getElementById("newChatButton");
const historyButton = document.getElementById("historyButton");
const historyPanel = document.getElementById("historyPanel");
const historyList = document.getElementById("historyList");
const closeHistoryButton = document.getElementById("closeHistoryButton");
const historyOverlay = document.getElementById("historyOverlay");
const memoryButton = document.getElementById("memoryButton");
const memoryPanel = document.getElementById("memoryPanel");
const memoryList = document.getElementById("memoryList");
const closeMemoryButton = document.getElementById("closeMemoryButton");
const clearMemoriesButton = document.getElementById("clearMemoriesButton");
const memoryOverlay = document.getElementById("memoryOverlay");
const modeButton = document.getElementById("modeButton");
const modeMenu = document.getElementById("modeMenu");
const voiceButton = document.getElementById("voiceButton");
const voicePanel = document.getElementById("voicePanel");
const voiceList = document.getElementById("voiceList");
const voiceTestButton = document.getElementById("voiceTestButton");
const voiceSaveButton = document.getElementById("voiceSaveButton");
const voiceCloseButton = document.getElementById("voiceCloseButton");
const voiceOverlay = document.getElementById("voiceOverlay");

const MEMORY_KEY = "nexa_conversation";
const CONVERSATIONS_KEY = "nexa_conversations";
const ACTIVE_CONVERSATION_KEY = "nexa_active_conversation";
const USER_ID_KEY = "nexa_user_id";
const MODE_KEY = "nexa_response_mode";
const VOICE_KEY = "nexa_voice_name";
const API_URL = "https://nexa-2.pages.dev/api/chat";

const MODE_INFO = {
  none: {
    label: "Nenhum",
    icon: "⌕",
    description: "Resposta direta, com o mínimo de raciocínio."
  },
  low: {
    label: "Baixo",
    icon: "◔",
    description: "Rápido, mas com uma análise curta antes de responder."
  },
  medium: {
    label: "Médio",
    icon: "◑",
    description: "Equilíbrio entre velocidade e profundidade."
  },
  high: {
    label: "Alto",
    icon: "◉",
    description: "Mais análise para perguntas complexas."
  },
  maximum: {
    label: "Máximo",
    icon: "◉",
    description: "Maior profundidade, podendo demorar mais."
  }
};

const history = [];
let conversations = [];
let activeConversationId = null;

const savedResponseMode = localStorage.getItem(MODE_KEY);
let responseMode =
  savedResponseMode === "medium"
    ? "none"
    : savedResponseMode || "none";

if (!MODE_INFO[responseMode]) {
  responseMode = "medium";
}

function updateModeUI() {
  const info = MODE_INFO[responseMode];

  modeButton.textContent = info.icon;

  modeButton.title = "Modo: " + info.label;

  modeMenu.querySelectorAll("button[data-mode]").forEach(function(button) {
    button.classList.toggle(
      "active",
      button.dataset.mode === responseMode
    );
  });
}

modeButton.addEventListener("click", function(event) {
  event.stopPropagation();
  modeMenu.classList.toggle("open");
});

modeMenu.addEventListener("click", function(event) {
  const button = event.target.closest("button[data-mode]");

  if (!button) return;

  responseMode = button.dataset.mode;
  localStorage.setItem(MODE_KEY, responseMode);
  updateModeUI();
  modeMenu.classList.remove("open");
});

document.addEventListener("click", function(event) {
  if (!event.target.closest(".composer-mode")) {
    modeMenu.classList.remove("open");
  }
});

updateModeUI();


let selectedImageData = "";
let selectedImageName = "";
let conversationImageData = "";

function clearSelectedImage() {
  selectedImageData = "";
  selectedImageName = "";

  if (imageInput) imageInput.value = "";

  if (imagePreview) {
    imagePreview.classList.remove("open");
    imagePreview.innerHTML = "";
  }
}

function prepareImage(file) {
  return new Promise(function(resolve, reject) {
    if (!file || !file.type.startsWith("image/")) {
      reject(new Error("Escolha uma imagem válida."));
      return;
    }

    if (file.size > 15 * 1024 * 1024) {
      reject(new Error("Essa imagem é grande demais. Escolha uma de até 15 MB."));
      return;
    }

    const reader = new FileReader();

    reader.onload = function() {
      const image = new Image();

      image.onload = function() {
        const maxSide = 1024;
        const scale = Math.min(1, maxSide / Math.max(image.width, image.height));
        const width = Math.max(1, Math.round(image.width * scale));
        const height = Math.max(1, Math.round(image.height * scale));

        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;

        const context = canvas.getContext("2d");
        context.drawImage(image, 0, 0, width, height);

        const dataUrl = canvas.toDataURL("image/jpeg", 0.7);

        if (dataUrl.length > 16 * 1024 * 1024) {
          reject(new Error("Não consegui reduzir essa imagem o suficiente."));
          return;
        }

        resolve({
          dataUrl,
          name: file.name,
          width,
          height
        });
      };

      image.onerror = function() {
        reject(new Error("Não consegui ler essa imagem."));
      };

      image.src = reader.result;
    };

    reader.onerror = function() {
      reject(new Error("Não consegui carregar a imagem."));
    };

    reader.readAsDataURL(file);
  });
}

async function selectImage(file) {
  try {
    const result = await prepareImage(file);

    selectedImageData = result.dataUrl;
    selectedImageName = result.name;
    conversationImageData = result.dataUrl;
    saveActiveConversation();

    if (imagePreview) {
      imagePreview.classList.add("open");
      imagePreview.innerHTML = "";

      const thumb = document.createElement("img");
      thumb.src = result.dataUrl;
      thumb.alt = "Imagem selecionada";

      const info = document.createElement("span");
      info.textContent = result.name;

      const remove = document.createElement("button");
      remove.type = "button";
      remove.textContent = "×";
      remove.title = "Remover imagem";
      remove.setAttribute("aria-label", "Remover imagem");
      remove.addEventListener("click", clearSelectedImage);

      imagePreview.appendChild(thumb);
      imagePreview.appendChild(info);
      imagePreview.appendChild(remove);
    }

    input.focus();
  } catch (error) {
    clearSelectedImage();
    addMessage(error?.message || "Não consegui carregar essa imagem.", "nexa");
  }
}

if (imageButton && imageInput) {
  imageButton.addEventListener("click", function() {
    imageInput.click();
  });

  imageInput.addEventListener("change", function() {
    const file = imageInput.files?.[0];
    if (file) selectImage(file);
  });
}

/* =========================
   VOZ DA NEXA
========================= */

const SPEECH_ENABLED_KEY = "nexa_speech_enabled";
let speechEnabled = localStorage.getItem(SPEECH_ENABLED_KEY) !== "false";
let selectedVoice = null;
let availableVoices = [];
let elevenLabsAudio = null;
let elevenLabsRequestId = 0;

// Fila de fala do modo de voz.
// As frases entram enquanto a resposta do modelo ainda está sendo gerada,
// reduzindo pausas entre "pensar" e "falar".
let voiceSpeechQueue = [];
let voiceSpeechRunning = false;
let voiceSpeechToken = 0;
let voiceStreamPending = "";
let voiceStreamActive = false;
let voiceSpeechInterrupted = false;

async function loadNexaVoice() {
  if (!voiceList) return;

  const savedVoiceId = localStorage.getItem(VOICE_KEY);
  voiceList.innerHTML = '<div class="voice-empty">Carregando vozes da NEXA...</div>';

  try {
    const response = await fetch(API_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        action: "elevenlabs_voices",
        userId
      })
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data?.error || "Não consegui carregar as vozes.");
    }

    availableVoices = Array.isArray(data.voices)
      ? data.voices
      : [];

    const distinctVoices = getDistinctElevenVoices();

    selectedVoice =
      distinctVoices.find(function(voice) {
        return voice.id === savedVoiceId;
      }) ||
      distinctVoices[0] ||
      null;

    renderVoiceList();
  } catch (error) {
    availableVoices = [];
    selectedVoice = null;
    const detail = error?.message
      ? String(error.message).slice(0, 220)
      : "Erro desconhecido.";

    voiceList.innerHTML =
      '<div class="voice-empty">Não consegui carregar as vozes da ElevenLabs.<br><br><small>' +
      detail.replace(/[<>&"]/g, function(char) {
        return {
          "<": "&lt;",
          ">": "&gt;",
          "&": "&amp;",
          '"': "&quot;"
        }[char];
      }) +
      '</small></div>';

    console.error("Erro ao carregar vozes da ElevenLabs:", error);
  }
}

function getElevenVoiceFamilyKey(voice) {
  const labels = voice && voice.labels ? voice.labels : {};
  const baseName = String(voice?.name || "");

  return (
    baseName +
    "|" +
    String(labels.gender || "") +
    "|" +
    String(labels.age || "") +
    "|" +
    String(labels.accent || "")
  )
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function isPortugueseElevenVoice(voice) {
  const labels = voice && voice.labels ? voice.labels : {};
  const labelLanguage = String(labels.language || "").toLowerCase();

  if (
    labelLanguage === "pt" ||
    labelLanguage === "pt-br" ||
    labelLanguage === "pt-pt" ||
    labelLanguage.includes("portugu")
  ) {
    return true;
  }

  return Array.isArray(voice?.verifiedLanguages) &&
    voice.verifiedLanguages.some(function(language) {
      const code = String(
        language?.language || language?.locale || ""
      ).toLowerCase();

      return (
        code === "pt" ||
        code.startsWith("pt-") ||
        code.includes("portugu")
      );
    });
}

function getDistinctElevenVoices() {
  const seen = new Set();
  const result = [];

  availableVoices
    .forEach(function(voice) {
      const key = getElevenVoiceFamilyKey(voice);

      if (!key || seen.has(key)) return;

      seen.add(key);
      result.push(voice);
    });

  return result;
}

function renderVoiceList() {
  if (!voiceList) return;

  voiceList.innerHTML = "";

  const voices = getDistinctElevenVoices();

  if (!voices.length) {
    voiceList.innerHTML =
      '<div class="voice-empty">Nenhuma voz da ElevenLabs disponível.</div>';
    return;
  }

  voices.forEach(function(voice) {
    const option = document.createElement("button");
    option.type = "button";
    option.className =
      "voice-option" +
      (selectedVoice && selectedVoice.id === voice.id ? " active" : "");

    const name = document.createElement("strong");
    name.textContent = voice.name;

    const meta = document.createElement("span");
    const gender = voice.labels?.gender || "";
    const accent = voice.labels?.accent || "";
    meta.textContent = [gender, accent]
      .filter(Boolean)
      .join(" · ") || "ElevenLabs";

    option.appendChild(name);
    option.appendChild(meta);

    option.addEventListener("click", function() {
      selectedVoice = voice;
      renderVoiceList();
    });

    voiceList.appendChild(option);
  });
}

async function fetchElevenLabsAudio(text, token) {
  if (!selectedVoice || !text) return null;

  const response = await fetch(API_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      action: "elevenlabs_tts",
      voiceId: selectedVoice.id,
      text: text.slice(0, 1800),
      userId
    })
  });

  if (!response.ok) {
    const data = await response.json().catch(function() {
      return null;
    });

    throw new Error(
      data?.error || "Erro ao gerar áudio da ElevenLabs."
    );
  }

  if (token !== voiceSpeechToken) return null;

  const blob = await response.blob();

  if (token !== voiceSpeechToken) return null;

  return URL.createObjectURL(blob);
}

async function playElevenLabsStream(text, token) {
  if (!selectedVoice || !text || token !== voiceSpeechToken) return false;

  if (
    !window.MediaSource ||
    !MediaSource.isTypeSupported ||
    !MediaSource.isTypeSupported("audio/mpeg")
  ) {
    return false;
  }

  try {
    const response = await fetch(API_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        action: "elevenlabs_tts",
        voiceId: selectedVoice.id,
        text: text.slice(0, 1800),
        userId
      })
    });

    if (!response.ok || !response.body) return false;
    if (token !== voiceSpeechToken) return false;

    const mediaSource = new MediaSource();
    const objectUrl = URL.createObjectURL(mediaSource);
    const audio = new Audio();
    audio.preload = "auto";
    audio.volume = 1;
    audio.src = objectUrl;

    if (elevenLabsAudio) {
      try { elevenLabsAudio.pause(); } catch (error) {}
      try { URL.revokeObjectURL(elevenLabsAudio.src); } catch (error) {}
    }

    elevenLabsAudio = audio;

    return await new Promise(async function(resolve) {
      let settled = false;
      let sourceBuffer = null;
      let streamEnded = false;
      let playbackStarted = false;
      const chunks = [];
      const reader = response.body.getReader();

      function cleanup() {
        try { reader.cancel(); } catch (error) {}
        try { audio.pause(); } catch (error) {}
        try { URL.revokeObjectURL(objectUrl); } catch (error) {}
        if (elevenLabsAudio === audio) elevenLabsAudio = null;
      }

      function finish(success) {
        if (settled) return;
        settled = true;
        cleanup();
        resolve(success);
      }

      function appendNext() {
        if (
          settled ||
          !sourceBuffer ||
          sourceBuffer.updating ||
          !chunks.length
        ) {
          return;
        }

        try {
          sourceBuffer.appendBuffer(chunks.shift());
        } catch (error) {
          finish(false);
        }
      }

      sourceBuffer = null;

      mediaSource.addEventListener("sourceopen", function() {
        if (settled || token !== voiceSpeechToken) {
          finish(false);
          return;
        }

        try {
          sourceBuffer = mediaSource.addSourceBuffer("audio/mpeg");
          sourceBuffer.addEventListener("updateend", function() {
            if (
              streamEnded &&
              !sourceBuffer.updating &&
              !chunks.length &&
              mediaSource.readyState === "open"
            ) {
              try { mediaSource.endOfStream(); } catch (error) {}
            }

            appendNext();
          });
          appendNext();
        } catch (error) {
          finish(false);
        }
      }, { once: true });

      audio.onended = function() {
        finish(true);
      };

      audio.onerror = function() {
        finish(false);
      };

      audio.onpause = function() {
        if (token !== voiceSpeechToken) finish(false);
      };

      try {
        while (true) {
          const result = await reader.read();

          if (settled) return;
          if (token !== voiceSpeechToken) {
            finish(false);
            return;
          }

          if (result.done) {
            streamEnded = true;

            if (
              sourceBuffer &&
              !sourceBuffer.updating &&
              !chunks.length &&
              mediaSource.readyState === "open"
            ) {
              try { mediaSource.endOfStream(); } catch (error) {}
            }

            break;
          }

          if (result.value && result.value.byteLength) {
            chunks.push(result.value);

            if (!playbackStarted && sourceBuffer) {
              playbackStarted = true;
              audio.play().catch(function() {
                finish(false);
              });
            }

            appendNext();
          }
        }
      } catch (error) {
        finish(false);
      }
    });
  } catch (error) {
    console.error("Erro no TTS em streaming:", error);
    return false;
  }
}

async function speakWithElevenLabs(text, options) {
  if (!selectedVoice || !text) return false;

  const settings = options || {};
  const suppressResume = Boolean(settings.suppressResume);
  const requestId = ++elevenLabsRequestId;

  try {
    const url = await fetchElevenLabsAudio(text, voiceSpeechToken);

    if (!url || requestId !== elevenLabsRequestId) {
      if (url) {
        try { URL.revokeObjectURL(url); } catch (error) {}
      }
      return false;
    }

    if (elevenLabsAudio) {
      elevenLabsAudio.pause();
      try { URL.revokeObjectURL(elevenLabsAudio.src); } catch (error) {}
    }

    elevenLabsAudio = new Audio(url);
    elevenLabsAudio.preload = "auto";
    elevenLabsAudio.volume = 1;

    const finish = function() {
      try { URL.revokeObjectURL(url); } catch (error) {}
      elevenLabsAudio = null;

      if (!suppressResume) {
        if (window.NEXAVoiceMode?.isActive?.()) {
          window.NEXAVoiceMode.resumeListening();
        } else {
          scheduleWakeRestart();
        }
      }
    };

    elevenLabsAudio.onended = finish;
    elevenLabsAudio.onerror = finish;

    await elevenLabsAudio.play();
    return true;
  } catch (error) {
    console.error("Erro no TTS da ElevenLabs:", error);
    return false;
  }
}


function resetVoiceSpeechQueue() {
  voiceSpeechToken++;
  voiceSpeechQueue = [];
  voiceSpeechRunning = false;
  voiceStreamPending = "";
  voiceStreamActive = false;
}

function queueVoiceSpeech(text) {
  const clean = String(text || "")
    .replace(/[*_\`#]/g, "")
    .replace(/\n+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (!clean || !speechEnabled || !window.NEXAVoiceMode?.isActive?.()) {
    return;
  }

  voiceSpeechQueue.push({
    text: clean,
    audioPromise: null,
    audioUrl: null
  });

  // A primeira frase começa imediatamente; as próximas são pré-carregadas
  // em paralelo para eliminar os gargalos entre frases.
  prefetchVoiceQueue();
  processVoiceSpeechQueue();
}

async function processVoiceSpeechQueue() {
  if (
    voiceSpeechRunning ||
    !voiceSpeechQueue.length ||
    !speechEnabled ||
    !window.NEXAVoiceMode?.isActive?.()
  ) {
    if (
      !voiceSpeechRunning &&
      !voiceSpeechQueue.length &&
      !voiceStreamActive &&
      window.NEXAVoiceMode?.isActive?.()
    ) {
      window.NEXAVoiceMode.resumeListening();
    }
    return;
  }

  voiceSpeechRunning = true;
  const token = voiceSpeechToken;
  const item = voiceSpeechQueue.shift();

  // A fila restante já pode ser preparada enquanto esta frase toca.
  prefetchVoiceQueue();

  window.NEXAVoiceMode.setSpeaking();

  let url = item.audioUrl || null;
  let success = false;

  try {
    // Se o áudio já foi preparado enquanto a frase anterior tocava,
    // a troca acontece praticamente sem espera.
    if (!url && item.audioPromise) {
      url = await item.audioPromise;
    }

    if (!url && !item.audioPromise && selectedVoice) {
      success = await playElevenLabsStream(item.text, token);
    }

    if (!success && !url && item.audioPromise) {
      url = await item.audioPromise;
    }

    if (!success && !url && selectedVoice) {
      url = await fetchElevenLabsAudio(item.text, token);
    }

    if (!success && url && token === voiceSpeechToken) {
      const audio = new Audio(url);
      audio.preload = "auto";
      audio.volume = 1;
      elevenLabsAudio = audio;

      success = await new Promise(function(resolve) {
        let settled = false;

        const finish = function(ok) {
          if (settled) return;
          settled = true;

          try { URL.revokeObjectURL(url); } catch (error) {}
          if (elevenLabsAudio === audio) elevenLabsAudio = null;

          resolve(ok);
        };

        audio.onended = function() {
          finish(true);
        };

        audio.onerror = function() {
          finish(false);
        };

        audio.onpause = function() {
          if (token !== voiceSpeechToken) finish(false);
        };

        audio.play().catch(function() {
          finish(false);
        });
      });
    }
  } catch (error) {
    console.error("Erro na fila de voz:", error);
  }

  if (
    !success &&
    "speechSynthesis" in window &&
    token === voiceSpeechToken &&
    window.NEXAVoiceMode?.isActive?.()
  ) {
    await new Promise(function(resolve) {
      const utterance = new SpeechSynthesisUtterance(item.text);
      utterance.lang = "pt-BR";
      utterance.rate = 1.02;
      utterance.pitch = 1;
      utterance.volume = 1;
      utterance.onend = resolve;
      utterance.onerror = resolve;
      window.speechSynthesis.speak(utterance);
    });
  }

  if (token !== voiceSpeechToken) return;

  voiceSpeechRunning = false;

  if (voiceSpeechQueue.length) {
    // Começa a próxima frase imediatamente. Ela pode já ter áudio
    // pré-carregado em segundo plano.
    processVoiceSpeechQueue();
  } else if (!voiceStreamActive) {
    window.NEXAVoiceMode.resumeListening();
  }
}

function prefetchVoiceQueue() {
  if (
    !speechEnabled ||
    !selectedVoice ||
    !window.NEXAVoiceMode?.isActive?.() ||
    !voiceSpeechQueue.length
  ) {
    return;
  }

  const token = voiceSpeechToken;

  // A primeira frase usa TTS em streaming para começar a falar
  // o mais cedo possível. Enquanto ela toca, pré-carregamos a próxima.
  const candidates = voiceSpeechRunning
    ? voiceSpeechQueue.slice(0, 2)
    : voiceSpeechQueue.slice(1, 3);

  candidates.forEach(function(item) {
    if (item.audioPromise || item.audioUrl) return;

    item.audioPromise = fetchElevenLabsAudio(item.text, token)
      .then(function(url) {
        if (token !== voiceSpeechToken) {
          if (url) {
            try { URL.revokeObjectURL(url); } catch (error) {}
          }
          return null;
        }

        item.audioUrl = url;
        return url;
      })
      .catch(function(error) {
        console.error("Erro ao pré-carregar fala:", error);
        return null;
      });
  });
}


function feedVoiceSpeechStream(text) {
  if (voiceSpeechInterrupted || !window.NEXAVoiceMode?.isActive?.() || !speechEnabled) return;

  voiceStreamActive = true;
  voiceStreamPending += String(text || "");

  // Só envia frases completas para o TTS. Assim a primeira frase pode
  // começar a tocar enquanto o restante da resposta ainda está chegando.
  while (true) {
    const match = voiceStreamPending.match(
      /^(.+?[.!?](?:["'”»])?)(?:\s+|$)/
    );

    if (!match) break;

    const sentence = match[1].trim();
    voiceStreamPending = voiceStreamPending.slice(match[0].length).trimStart();

    if (sentence) {
      queueVoiceSpeech(sentence);
    }
  }
}

function finishVoiceSpeechStream() {
  if (!window.NEXAVoiceMode?.isActive?.()) return;
  if (voiceSpeechInterrupted) {
    voiceStreamActive = false;
    voiceStreamPending = "";
    return;
  }

  voiceStreamActive = false;
  const remaining = voiceStreamPending.trim();
  voiceStreamPending = "";

  if (remaining) {
    queueVoiceSpeech(remaining);
  } else if (!voiceSpeechRunning && !voiceSpeechQueue.length) {
    window.NEXAVoiceMode.resumeListening();
  }
}
async function testNexaVoice() {
  if (!selectedVoice) return;

  const text =
    "Oi. Essa é a minha voz. Agora a NEXA pode falar com uma voz de verdade.";

  const success = await speakWithElevenLabs(text);

  if (!success && "speechSynthesis" in window) {
    window.speechSynthesis.cancel();

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = "pt-BR";
    window.speechSynthesis.speak(utterance);
  }
}

function saveNexaVoice() {
  if (!selectedVoice) return;

  localStorage.setItem(VOICE_KEY, selectedVoice.id);
  closeVoicePanel();
}

function openVoicePanel() {
  if (!voicePanel) return;

  voicePanel.classList.add("open");
  voiceOverlay.classList.add("open");

  loadNexaVoice();
}

function closeVoicePanel() {
  if (!voicePanel) return;

  voicePanel.classList.remove("open");
  voiceOverlay.classList.remove("open");
}

function stopNexaSpeech() {
  elevenLabsRequestId++;
  voiceSpeechToken++;
  voiceSpeechQueue = [];
  voiceSpeechRunning = false;
  voiceStreamPending = "";

  if ("speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }

  if (elevenLabsAudio) {
    elevenLabsAudio.pause();
    try {
      URL.revokeObjectURL(elevenLabsAudio.src);
    } catch (error) {}
    elevenLabsAudio = null;
  }

  if (wakeRestartTimer) {
    clearTimeout(wakeRestartTimer);
    wakeRestartTimer = null;
  }
}

function setNexaSpeechEnabled(enabled) {
  speechEnabled = Boolean(enabled);
  localStorage.setItem(SPEECH_ENABLED_KEY, speechEnabled ? "true" : "false");

  if (!speechEnabled) {
    stopNexaSpeech();
  }

  updateSpeechButton();
}

function updateSpeechButton() {
  const button = document.getElementById("speechToggleButton");
  if (!button) return;

  button.textContent = speechEnabled ? "◖" : "◌";
  button.title = speechEnabled ? "NEXA falando — toque para calar" : "NEXA muda — toque para ativar";
  button.setAttribute("aria-label", speechEnabled ? "Calar a NEXA" : "Ativar voz da NEXA");
  button.classList.toggle("muted", !speechEnabled);
}

function speakNexa(text) {
  if (!speechEnabled || !text) return;

  // No modo de voz, a fala é alimentada durante o streaming.
  // O fallback aqui evita duplicação caso uma resposta não tenha sido
  // processada pelo fluxo de streaming.
  if (window.NEXAVoiceMode?.isActive?.()) {
    if (!voiceSpeechRunning && !voiceSpeechQueue.length && !voiceStreamPending) {
      queueVoiceSpeech(text);
    }
    return;
  }

  if ("speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }

  if (elevenLabsAudio) {
    elevenLabsAudio.pause();
  }

  const cleanText = text
    .replace(/[*_\`#]/g, "")
    .replace(/\n+/g, " ")
    .trim();

  if (!cleanText) return;

  if (selectedVoice) {
    speakWithElevenLabs(cleanText).then(function(success) {
      if (!success && "speechSynthesis" in window) {
        const utterance = new SpeechSynthesisUtterance(cleanText);
        utterance.lang = "pt-BR";
        utterance.rate = 1.02;
        utterance.pitch = 1;
        utterance.volume = 1;
        utterance.onend = function() {
          if (window.NEXAVoiceMode?.isActive?.()) {
            window.NEXAVoiceMode.resumeListening();
          } else {
            scheduleWakeRestart();
          }
        };
        window.speechSynthesis.speak(utterance);
      }
    });
    return;
  }

  if ("speechSynthesis" in window) {
    const utterance = new SpeechSynthesisUtterance(cleanText);
    utterance.lang = "pt-BR";
    utterance.rate = 1.02;
    utterance.pitch = 1;
    utterance.volume = 1;
    utterance.onend = function() {
      if (window.NEXAVoiceMode?.isActive?.()) {
        window.NEXAVoiceMode.resumeListening();
      } else {
        scheduleWakeRestart();
      }
    };
    window.speechSynthesis.speak(utterance);
  }
}

const speechToggleButton = document.getElementById("speechToggleButton");

if (speechToggleButton) {
  speechToggleButton.addEventListener("click", function() {
    setNexaSpeechEnabled(!speechEnabled);
  });
}

document.addEventListener("visibilitychange", function() {
  if (document.hidden) {
    stopNexaSpeech();
  }
});

window.addEventListener("pagehide", stopNexaSpeech);
window.addEventListener("beforeunload", stopNexaSpeech);

updateSpeechButton();

if (voiceButton) voiceButton.addEventListener("click", openVoicePanel);
if (voiceCloseButton) voiceCloseButton.addEventListener("click", closeVoicePanel);
if (voiceOverlay) voiceOverlay.addEventListener("click", closeVoicePanel);
if (voiceTestButton) voiceTestButton.addEventListener("click", testNexaVoice);
if (voiceSaveButton) voiceSaveButton.addEventListener("click", saveNexaVoice);

/* =========================
   PALAVRA DE ATIVAÇÃO — "NEXA"
========================= */

let wakeRecognition = null;
let wakeListening = false;
let wakeRestartTimer = null;
let wakeCommandMode = false;
let wakePermissionGranted = false;

function startWakeWord() {
  const SpeechRecognition =
    window.SpeechRecognition ||
    window.webkitSpeechRecognition;

  if (!SpeechRecognition || wakeListening) return;

  if (wakeRecognition) {
    try {
      wakeRecognition.stop();
    } catch (error) {}
  }

  wakeRecognition = new SpeechRecognition();
  wakeRecognition.lang = "pt-BR";
  wakeRecognition.continuous = true;
  wakeRecognition.interimResults = false;
  wakeRecognition.maxAlternatives = 3;

  wakeRecognition.onstart = function() {
    wakeListening = true;
  };

  wakeRecognition.onresult = async function(event) {
    for (let i = event.resultIndex; i < event.results.length; i++) {
      if (!event.results[i].isFinal) continue;

      const heard = event.results[i][0].transcript
        .trim()
        .replace(/^[,.:;!?\s]+|[,.:;!?\s]+$/g, "");

      if (!heard) continue;

      const normalized = heard
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .trim();

      const wakeMatch = normalized.match(
        /^(?:oi\s+)?nexa\b(?:[,.:;!?\s]+(.*))?$/i
      );

      if (!wakeMatch) continue;

      const command = (wakeMatch[1] || "").trim();

      if (!command) {
        speakNexa("Tô ouvindo.");
        continue;
      }

      if (sendButton.disabled) continue;

      input.value = command;
      composer.requestSubmit();
    }
  };

  wakeRecognition.onerror = function(event) {
    wakeListening = false;

    if (
      event.error === "not-allowed" ||
      event.error === "service-not-allowed"
    ) {
      return;
    }

    scheduleWakeRestart();
  };

  wakeRecognition.onend = function() {
    wakeListening = false;
    scheduleWakeRestart();
  };

  try {
    wakeRecognition.start();
  } catch (error) {
    wakeListening = false;
    scheduleWakeRestart();
  }
}

function scheduleWakeRestart() {
  if (wakeRestartTimer) return;

  wakeRestartTimer = setTimeout(function() {
    wakeRestartTimer = null;

    if (!wakeListening && !wakeCommandMode) {
      startWakeWord();
    }
  }, 700);
}

function enableWakeWord() {
  if (
    !("SpeechRecognition" in window) &&
    !("webkitSpeechRecognition" in window)
  ) {
    return false;
  }

  wakePermissionGranted = true;
  startWakeWord();
  return true;
}

if (
  "SpeechRecognition" in window ||
  "webkitSpeechRecognition" in window
) {
  // Browsers often block microphone recognition until the user
  // performs a gesture. The first microphone interaction unlocks it.
  micButton.title = "Ativar escuta da NEXA";
}

/* =========================
   ID PERMANENTE
========================= */

function getUserId() {
  let userId = localStorage.getItem(USER_ID_KEY);

  if (!userId) {
    userId = "user_" + crypto.randomUUID();

    localStorage.setItem(USER_ID_KEY, userId);
  }

  return userId;
}

const userId = getUserId();

async function restoreSavedNexaVoice() {
  const savedVoiceId = localStorage.getItem(VOICE_KEY);
  if (!savedVoiceId) return;

  try {
    const response = await fetch(API_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "elevenlabs_voices",
        userId
      })
    });

    if (!response.ok) return;

    const data = await response.json();
    availableVoices = Array.isArray(data.voices) ? data.voices : [];

    const voices = getDistinctElevenVoices();
    selectedVoice =
      voices.find(function(voice) {
        return voice.id === savedVoiceId;
      }) || null;
  } catch (error) {
    console.error("Erro ao restaurar voz da NEXA:", error);
  }
}

/* =========================
   MEMÓRIA LOCAL
========================= */

function saveMemory() {
  localStorage.setItem(
    MEMORY_KEY,
    JSON.stringify(history)
  );

  saveActiveConversation();
}

function makeConversationTitle(messages) {
  const firstUserMessage = messages.find(function(item) {
    return item && item.role === "user" && item.content;
  });

  if (!firstUserMessage) return "Nova conversa";

  const title = String(firstUserMessage.content)
    .replace(/\s+/g, " ")
    .trim();

  return title.length > 42
    ? title.slice(0, 42).trimEnd() + "..."
    : title;
}

function saveConversations() {
  localStorage.setItem(
    CONVERSATIONS_KEY,
    JSON.stringify(conversations)
  );
}

function saveActiveConversation() {
  if (!activeConversationId) return;

  const conversation = conversations.find(function(item) {
    return item.id === activeConversationId;
  });

  if (!conversation) return;

  conversation.messages = history.slice();
  conversation.imageData = conversationImageData || "";
  conversation.title = makeConversationTitle(history);
  conversation.updatedAt = Date.now();

  saveConversations();
  renderHistory();
}

function createConversation() {
  const conversation = {
    id: "conversation_" + crypto.randomUUID(),
    title: "Nova conversa",
    messages: [],
    imageData: "",
    updatedAt: Date.now()
  };

  conversations.unshift(conversation);
  activeConversationId = conversation.id;

  saveConversations();
  localStorage.setItem(
    ACTIVE_CONVERSATION_KEY,
    activeConversationId
  );

  return conversation;
}

function loadConversations() {
  try {
    const saved = localStorage.getItem(CONVERSATIONS_KEY);

    if (saved) {
      const parsed = JSON.parse(saved);

      if (Array.isArray(parsed)) {
        conversations = parsed.filter(function(item) {
          return (
            item &&
            typeof item.id === "string" &&
            Array.isArray(item.messages)
          );
        });
      }
    }
  } catch (error) {
    conversations = [];
  }

  activeConversationId =
    localStorage.getItem(ACTIVE_CONVERSATION_KEY);

  if (
    !activeConversationId ||
    !conversations.some(function(item) {
      return item.id === activeConversationId;
    })
  ) {
    const existingMessages = history.slice();

    const current = createConversation();

    if (existingMessages.length) {
      current.messages = existingMessages;
      current.title = makeConversationTitle(existingMessages);
      saveConversations();
    }
  }

  renderHistory();
}

function renderHistory() {
  if (!historyList) return;

  historyList.innerHTML = "";

  const ordered = conversations
    .slice()
    .sort(function(a, b) {
      return (b.updatedAt || 0) - (a.updatedAt || 0);
    });

  if (!ordered.length) {
    const empty = document.createElement("div");
    empty.className = "history-empty";
    empty.textContent = "Nenhuma conversa salva.";
    historyList.appendChild(empty);
    return;
  }

  ordered.forEach(function(conversation) {
    const item = document.createElement("div");
    item.className =
      "history-item" +
      (conversation.id === activeConversationId ? " active" : "");

    const openButton = document.createElement("button");
    openButton.type = "button";
    openButton.className = "history-open";
    openButton.textContent = conversation.title || "Nova conversa";
    openButton.addEventListener("click", function() {
      openConversation(conversation.id);
    });

    const deleteButton = document.createElement("button");
    deleteButton.type = "button";
    deleteButton.className = "history-delete";
    deleteButton.textContent = "×";
    deleteButton.title = "Excluir conversa";
    deleteButton.addEventListener("click", function(event) {
      event.stopPropagation();
      deleteConversation(conversation.id);
    });

    item.appendChild(openButton);
    item.appendChild(deleteButton);
    historyList.appendChild(item);
  });
}

function openHistoryPanel() {
  renderHistory();
  historyPanel.classList.add("open");
  historyOverlay.classList.add("open");
  document.body.classList.add("history-open");
}

function closeHistoryPanel() {
  historyPanel.classList.remove("open");
  historyOverlay.classList.remove("open");
  document.body.classList.remove("history-open");
}

function openConversation(conversationId) {
  const conversation = conversations.find(function(item) {
    return item.id === conversationId;
  });

  if (!conversation) return;

  history.length = 0;
  history.push(
    ...conversation.messages.filter(function(item) {
      return (
        item &&
        typeof item.role === "string" &&
        typeof item.content === "string"
      );
    })
  );

  activeConversationId = conversation.id;

  localStorage.setItem(
    ACTIVE_CONVERSATION_KEY,
    activeConversationId
  );

  localStorage.setItem(
    MEMORY_KEY,
    JSON.stringify(history)
  );

  restoreConversation();
  closeHistoryPanel();
}

function deleteConversation(conversationId) {
  const conversation = conversations.find(function(item) {
    return item.id === conversationId;
  });

  if (!conversation) return;

  conversations = conversations.filter(function(item) {
    return item.id !== conversationId;
  });

  if (activeConversationId === conversationId) {
    const replacement = conversations
      .slice()
      .sort(function(a, b) {
        return (b.updatedAt || 0) - (a.updatedAt || 0);
      })[0];

    if (replacement) {
      openConversation(replacement.id);
    } else {
      const fresh = createConversation();

      history.length = 0;
      localStorage.removeItem(MEMORY_KEY);
      restoreConversation();

      activeConversationId = fresh.id;
      localStorage.setItem(
        ACTIVE_CONVERSATION_KEY,
        activeConversationId
      );
    }
  }

  saveConversations();
  renderHistory();
}

function startNewConversation() {
  if (history.length) {
    saveActiveConversation();
  }

  history.length = 0;
  conversationImageData = "";
  clearSelectedImage();

  const fresh = createConversation();

  activeConversationId = fresh.id;

  localStorage.setItem(
    ACTIVE_CONVERSATION_KEY,
    activeConversationId
  );

  localStorage.removeItem(MEMORY_KEY);

  hideTyping();

  chat.innerHTML = `
    <div class="message nexa">
      <span class="label">NEXA</span>
      <p>E aí. Nova conversa. Manda a boa.</p>
    </div>
  `;

  renderHistory();
  closeHistoryPanel();

  input.value = "";
  input.focus();
}

function loadMemory() {
  try {
    const saved = localStorage.getItem(MEMORY_KEY);

    if (!saved) return;

    const savedHistory = JSON.parse(saved);

    if (!Array.isArray(savedHistory)) return;

    history.push(
      ...savedHistory.filter(
        item =>
          item &&
          typeof item.role === "string" &&
          typeof item.content === "string"
      )
    );
  } catch (error) {
    console.error("Erro ao carregar memória:", error);
  }
}


/* =========================
   MEMÓRIAS DE VERDADE
========================= */

async function requestMemories(action, memoryId, memoryText) {
  const response = await fetch(API_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      action,
      memoryId,
      memory: memoryText,
      userId
    })
  });

  if (!response.ok) {
    let data = null;

    try {
      data = await response.json();
    } catch {}

    throw new Error(
      data?.error || `Erro ao acessar memórias (HTTP ${response.status}).`
    );
  }

  return response.json();
}

function renderMemories(memories) {
  if (!memoryList) return;

  memoryList.innerHTML = "";

  if (!Array.isArray(memories) || !memories.length) {
    const empty = document.createElement("div");
    empty.className = "memory-empty";

    const icon = document.createElement("span");
    icon.className = "memory-empty-icon";
    icon.textContent = "◈";

    const title = document.createElement("strong");
    title.textContent = "Ainda não há memórias";

    const text = document.createElement("p");
    text.textContent = "Conforme você conversa comigo, informações úteis sobre você podem ser lembradas automaticamente.";

    empty.appendChild(icon);
    empty.appendChild(title);
    empty.appendChild(text);
    memoryList.appendChild(empty);
    return;
  }

  memories.forEach(function(memory) {
    const item = document.createElement("div");
    item.className = "memory-item";

    const body = document.createElement("div");
    body.className = "memory-item-body";

    const icon = document.createElement("span");
    icon.className = "memory-item-icon";
    icon.textContent = "◈";

    const category = document.createElement("span");
    const categoryMatch = String(memory.memory || "").match(/^\[([^\]]+)\]\s*/);
    category.className = "memory-category";
    category.textContent = categoryMatch ? categoryMatch[1] : "Memória";
    const text = document.createElement("p");
    text.textContent = String(memory.memory || "").replace(/^\[[^\]]+\]\s*/, "");

    body.appendChild(icon);
    body.appendChild(category);
    body.appendChild(text);

    const actions = document.createElement("div");
    actions.className = "memory-item-actions";
    const editButton = document.createElement("button");
    editButton.type = "button";
    editButton.className = "memory-edit";
    editButton.textContent = "Editar";
    editButton.addEventListener("click", async function() {
      const current = String(memory.memory || "").replace(/^\[[^\]]+\]\s*/, "");
      const next = window.prompt("Editar esta memória:", current);
      if (next === null || !next.trim()) return;
      editButton.disabled = true;
      try {
        const data = await requestMemories("update_memory", Number(memory.id), next.trim());
        renderMemories(data.memories);
      } catch (error) {
        editButton.disabled = false;
        console.error("Erro ao editar memória:", error);
      }
    });

    const deleteButton = document.createElement("button");
    deleteButton.type = "button";
    deleteButton.className = "memory-delete";
    deleteButton.textContent = "×";
    deleteButton.title = "Esquecer esta memória";
    deleteButton.setAttribute("aria-label", "Esquecer esta memória");

    deleteButton.addEventListener("click", async function() {
      deleteButton.disabled = true;

      try {
        const data = await requestMemories("delete_memory", Number(memory.id));
        renderMemories(data.memories);
      } catch (error) {
        deleteButton.disabled = false;
        console.error("Erro ao apagar memória:", error);
      }
    });

    actions.appendChild(editButton);
    actions.appendChild(deleteButton);
    item.appendChild(body);
    item.appendChild(actions);
    memoryList.appendChild(item);
  });
}

async function loadMemories() {
  if (!memoryList) return;

  memoryList.innerHTML = `<div class="memory-loading">Carregando memórias...</div>`;

  try {
    const data = await requestMemories("get_memories");
    renderMemories(data.memories);
  } catch (error) {
    memoryList.innerHTML = `<div class="memory-error">Não consegui carregar as memórias.</div>`;
    console.error("Erro ao carregar memórias:", error);
  }
}

async function openMemoryPanel() {
  if (!memoryPanel) return;

  loadMemories();
  memoryPanel.classList.add("open");
  memoryOverlay.classList.add("open");
  document.body.classList.add("memory-open");
}

function closeMemoryPanel() {
  if (!memoryPanel) return;

  memoryPanel.classList.remove("open");
  memoryOverlay.classList.remove("open");
  document.body.classList.remove("memory-open");
}

async function clearAllMemories() {
  if (!clearMemoriesButton) return;

  const confirmed = window.confirm(
    "Apagar todas as memórias da NEXA?"
  );

  if (!confirmed) return;

  clearMemoriesButton.disabled = true;

  try {
    const data = await requestMemories("clear_memories");
    renderMemories(data.memories);
  } catch (error) {
    console.error("Erro ao apagar memórias:", error);
  } finally {
    clearMemoriesButton.disabled = false;
  }
}

/* =========================
   MENSAGENS
========================= */

function escapeHtml(text) {
  return String(text || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function renderMarkdown(text) {
  const parts = String(text || "").split("\x60\x60\x60");
  let html = "";

  parts.forEach(function(part, index) {
    if (index % 2 === 1) {
      const lines = part.split(/\r?\n/);
      let language = "";
      let code = part;

      if (/^[a-zA-Z0-9_+-]+\n/.test(part)) {
        language = lines.shift();
        code = lines.join("\n");
      }

      html +=
        '<div class="code-block">' +
          '<div class="code-header">' +
            (language ? '<span class="code-language">' + escapeHtml(language) + '</span>' : '') +
            '<button type="button" class="code-copy" aria-label="Copiar código">Copiar</button>' +
          '</div>' +
          '<pre><code>' + escapeHtml(code.trim()) + '</code></pre>' +
        '</div>';
      return;
    }

    let formatted = escapeHtml(part);

    formatted = formatted
      .replace(/^### (.+)$/gm, "<h4>$1</h4>")
      .replace(/^## (.+)$/gm, "<h3>$1</h3>")
      .replace(/^# (.+)$/gm, "<h3>$1</h3>")
      .replace(/^[-*] (.+)$/gm, "<li>$1</li>")
      .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
      .replace(/\*([^*\n]+)\*/g, "<em>$1</em>")
      .replace(/\x60([^\x60]+)\x60/g, '<code class="inline-code">$1</code>')
      .replace(/\n/g, "<br>");

    html += formatted;
  });

  return html;
}

function renderMessageContent(message, text) {
  if (!message) return null;

  const oldContent = message.querySelector(".message-content, p");
  if (oldContent) oldContent.remove();

  const content = document.createElement("div");
  content.className = "message-content";
  content.innerHTML = renderMarkdown(text);

  content.querySelectorAll(".code-copy").forEach(function(button) {
    button.addEventListener("click", async function() {
      const code = button.closest(".code-block")?.querySelector("code")?.textContent || "";
      try {
        await navigator.clipboard.writeText(code);
        button.textContent = "Copiado";
        setTimeout(function() {
          button.textContent = "Copiar";
        }, 1400);
      } catch (error) {
        button.textContent = "Falhou";
      }
    });
  });

  message.appendChild(content);
  return content;
}

function addMessage(text, type) {
  const message = document.createElement("div");
  message.className = "message " + type;

  const label = document.createElement("span");
  label.className = "label";
  label.textContent = type === "user" ? "VOCÊ" : "NEXA";

  message.appendChild(label);
  renderMessageContent(message, text);
  chat.appendChild(message);

  message.scrollIntoView({
    behavior: "smooth",
    block: "end"
  });
}

function showTyping() {
  if (document.getElementById("nexaTyping")) return;

  const message = document.createElement("div");
  message.className = "message nexa typing-message";
  message.id = "nexaTyping";

  const label = document.createElement("span");
  label.className = "label";
  label.textContent = "NEXA";

  const typing = document.createElement("p");
  typing.className = "typing";

  typing.innerHTML = `
    <span></span>
    <span></span>
    <span></span>
  `;

  message.appendChild(label);
  message.appendChild(typing);
  chat.appendChild(message);

  message.scrollIntoView({
    behavior: "smooth",
    block: "end"
  });
}

function hideTyping() {
  const typing = document.getElementById("nexaTyping");

  if (typing) typing.remove();
}

function renderWebSources(sources, message) {
  if (!Array.isArray(sources) || !sources.length || !message) return;

  const validSources = sources
    .filter(function(source) {
      return (
        source &&
        typeof source.url === "string" &&
        (source.url.startsWith("https://") || source.url.startsWith("http://")) &&
        typeof source.title === "string" &&
        source.title.trim()
      );
    })
    .filter(function(source, index, array) {
      return array.findIndex(function(item) {
        return item.url === source.url;
      }) === index;
    })
    .slice(0, 8);

  if (!validSources.length) return;

  const oldBox = message.querySelector(".web-sources");
  if (oldBox) oldBox.remove();

  const box = document.createElement("div");
  box.className = "web-sources";

  const title = document.createElement("div");
  title.className = "web-sources-title";
  title.textContent = "Fontes da pesquisa";

  const list = document.createElement("div");
  list.className = "web-sources-list";

  validSources.forEach(function(source) {
    const link = document.createElement("a");
    link.className = "web-source";
    link.href = source.url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.textContent = source.title.trim();
    list.appendChild(link);
  });

  box.appendChild(title);
  box.appendChild(list);
  message.appendChild(box);
}

function addResponseActions(message, text, userText) {
  if (!message || !text) return;

  const oldActions = message.querySelector(".message-actions");
  if (oldActions) oldActions.remove();

  const actions = document.createElement("div");
  actions.className = "message-actions";

  const createAction = function(icon, label, handler) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "message-action";
    button.textContent = icon;
    button.title = label;
    button.setAttribute("aria-label", label);
    button.addEventListener("click", handler);
    actions.appendChild(button);
  };

  createAction("↻", "Gerar novamente", function() {
    regenerateNexaResponse(message, userText);
  });

  createAction("🔊", "Ouvir novamente", function() {
    speakNexa(text);
  });

  createAction("⧉", "Copiar resposta", async function() {
    try {
      await navigator.clipboard.writeText(text);
      const button = actions.children[2];
      button.textContent = "✓";
      setTimeout(function() {
        button.textContent = "⧉";
      }, 1400);
    } catch (error) {}
  });

  message.appendChild(actions);
}

function addReplayButton(message, text, userText) {
  addResponseActions(message, text, userText);
}

async function regenerateNexaResponse(message, userText) {
  if (!message || !userText || sendButton.disabled) return;

  sendButton.disabled = true;
  micButton.disabled = true;
  newChatButton.disabled = true;
  modeButton.disabled = true;

  if ("speechSynthesis" in window) window.speechSynthesis.cancel();
  if (elevenLabsAudio) elevenLabsAudio.pause();

  const modelIndex = history.map(function(item) {
    return item.role;
  }).lastIndexOf("model");

  if (modelIndex >= 0) history.splice(modelIndex, 1);

  const oldContent = message.querySelector(".message-content, p");
  if (oldContent) oldContent.textContent = "";
  const oldActions = message.querySelector(".message-actions");
  if (oldActions) oldActions.remove();

  try {
    const response = await fetch(API_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        message: userText,
        history: history.slice(-12),
        userId,
        mode: responseMode
      })
    });

    if (!response.ok || !response.body) {
      throw new Error("Não consegui gerar outra resposta.");
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let fullReply = "";
    let sources = [];

    function processEvent(event) {
      event.split(/\r?\n/).forEach(function(line) {
        if (!line.startsWith("data:")) return;
        const raw = line.slice(5).trim();
        if (!raw) return;

        let data;
        try { data = JSON.parse(raw); } catch { return; }

        if (data.type === "text" && typeof data.text === "string") {
          fullReply += data.text;
          const live = message.querySelector(".message-content, p");
          if (live) live.textContent = fullReply;
          chat.scrollTop = chat.scrollHeight;
        }

        if (data.type === "done") sources = data.sources || [];
        if (data.type === "error") throw new Error(data.error || "Erro ao regenerar.");
      });
    }

    while (true) {
      const result = await reader.read();
      if (result.done) break;

      buffer += decoder.decode(result.value, { stream: true });
      const events = buffer.split(/\r?\n\r?\n/);
      buffer = events.pop() || "";
      events.forEach(processEvent);
    }

    if (buffer.trim()) processEvent(buffer);

    if (!fullReply.trim()) throw new Error("A NEXA não retornou nenhuma resposta.");

    renderMessageContent(message, fullReply);
    renderWebSources(sources, message);
    history.push({ role: "model", content: fullReply });
    saveMemory();
    addResponseActions(message, fullReply, userText);
    speakNexa(fullReply);
  } catch (error) {
    addMessage("Erro ao regenerar: " + (error?.message || "erro desconhecido"), "nexa");
  } finally {
    sendButton.disabled = false;
    micButton.disabled = false;
    newChatButton.disabled = false;
    modeButton.disabled = false;
    input.focus();
  }
}

function createStreamingMessage() {
  const message = document.createElement("div");
  message.className = "message nexa";

  const label = document.createElement("span");
  label.className = "label";
  label.textContent = "NEXA";

  const paragraph = document.createElement("p");
  paragraph.textContent = "";

  message.appendChild(label);
  message.appendChild(paragraph);
  chat.appendChild(message);

  message.scrollIntoView({
    behavior: "smooth",
    block: "end"
  });

  return { message, paragraph };
}

function updateStreamingMessage(paragraph, text) {
  paragraph.textContent = text;
  chat.scrollTop = chat.scrollHeight;
}

/* =========================
   STREAMING DA NEXA
========================= */


async function askNexaWithImage(text, imageData) {
  conversationImageData = imageData;
  saveActiveConversation();

  const response = await fetch(API_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      action: "analyze_image",
      message: text || "Analise esta imagem.",
      image: imageData,
      userId
    })
  });

  if (!response.ok) {
    let data = null;

    try {
      data = await response.json();
    } catch {}

    throw new Error(
      data?.error || `Erro na análise da imagem (HTTP ${response.status}).`
    );
  }

  if (!response.body) {
    throw new Error("O navegador não conseguiu iniciar a análise da imagem.");
  }

  hideTyping();

  const streamingMessage = createStreamingMessage();
  const paragraph = streamingMessage.paragraph;
  const reader = response.body.getReader();
  const decoder = new TextDecoder();

  let buffer = "";
  let fullReply = "";

  function processEvent(event) {
    event.split(/\r?\n/).forEach(function(line) {
      if (!line.startsWith("data:")) return;

      const raw = line.slice(5).trim();
      if (!raw) return;

      let data;
      try {
        data = JSON.parse(raw);
      } catch {
        return;
      }

      if (data.type === "text" && typeof data.text === "string") {
        fullReply += data.text;
        updateStreamingMessage(paragraph, fullReply);
      }

      if (data.type === "error") {
        throw new Error(data.error || "Erro durante a análise da imagem.");
      }
    });
  }

  while (true) {
    const result = await reader.read();
    if (result.done) break;

    buffer += decoder.decode(result.value, { stream: true });
    const events = buffer.split(/\r?\n\r?\n/);
    buffer = events.pop() || "";
    events.forEach(processEvent);
  }

  if (buffer.trim()) processEvent(buffer);

  if (!fullReply.trim()) {
    throw new Error("A NEXA não conseguiu analisar essa imagem.");
  }

  renderMessageContent(streamingMessage.message, fullReply);

  history.push({
    role: "user",
    content: text || "Analisei uma imagem."
  });

  history.push({
    role: "model",
    content: fullReply
  });

  saveMemory();
  addResponseActions(
    streamingMessage.message,
    fullReply,
    text || "Analisei uma imagem."
  );
  speakNexa(fullReply);

  return fullReply;
}

async function askNexa(text) {
  if (window.NEXAVoiceMode?.isActive?.()) {
    voiceStreamActive = true;
    voiceStreamPending = "";
  }

  const response = await fetch(API_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      message: text,
      history: history.slice(-12),
      userId,
      // No modo de voz, priorizamos resposta rápida em vez de raciocínio profundo.
      mode: window.NEXAVoiceMode?.isActive?.() ? "none" : responseMode,
      imageContext: conversationImageData
    })
  });

  if (!response.ok) {
    let data = null;

    try {
      data = await response.json();
    } catch {}

    throw new Error(
      data?.error ||
      `Erro na API (HTTP ${response.status}).`
    );
  }

  if (!response.body) {
    throw new Error(
      "O navegador não conseguiu iniciar o streaming."
    );
  }

  hideTyping();

  const streamingMessage = createStreamingMessage();
  const paragraph = streamingMessage.paragraph;

  const reader = response.body.getReader();
  const decoder = new TextDecoder();

  let buffer = "";
  let fullReply = "";
  let finished = false;

  function processEvent(event) {
    const lines = event.split(/\r?\n/);

    for (const line of lines) {
      if (!line.startsWith("data:")) continue;

      const dataText = line.slice(5).trim();

      if (!dataText) continue;

      let data;

      try {
        data = JSON.parse(dataText);
      } catch {
        continue;
      }

      if (
        data.type === "text" &&
        typeof data.text === "string"
      ) {
        fullReply += data.text;

        updateStreamingMessage(
          paragraph,
          fullReply
        );

        if (window.NEXAVoiceMode?.isActive?.()) {
          feedVoiceSpeechStream(data.text);
        }
      }

      if (data.type === "done") {
        finished = true;
        renderWebSources(data.sources, streamingMessage.message);
      }

      if (data.type === "error") {
        throw new Error(
          data.error ||
          "Erro durante a resposta da NEXA."
        );
      }
    }
  }

  while (true) {
    const { value, done } = await reader.read();

    if (done) break;

    buffer += decoder.decode(
      value,
      { stream: true }
    );

    const events = buffer.split(/\r?\n\r?\n/);
    buffer = events.pop() || "";

    for (const event of events) {
      processEvent(event);
    }
  }

  if (buffer.trim()) {
    processEvent(buffer);
  }

  if (!fullReply.trim()) {
    throw new Error(
      "A NEXA não retornou nenhum texto."
    );
  }

  history.push({
    role: "user",
    content: text
  });

  history.push({
    role: "model",
    content: fullReply
  });

  renderMessageContent(streamingMessage.message, fullReply);
  saveMemory();

  const previousUser = history
    .slice(0, -1)
    .reverse()
    .find(function(item) {
      return item.role === "user";
    });

  addResponseActions(
    streamingMessage.message,
    fullReply,
    previousUser?.content || text
  );

  if (window.NEXAVoiceMode?.isActive?.()) {
    finishVoiceSpeechStream();
  } else {
    speakNexa(fullReply);
  }

  return {
    reply: fullReply,
    finished
  };
}

/* =========================
   NOVA CONVERSA
========================= */

function clearConversation() {
  if ("speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }

  history.length = 0;
  localStorage.removeItem(MEMORY_KEY);

  hideTyping();

  chat.innerHTML = `
    <div class="message nexa">
      <span class="label">NEXA</span>
      <p>Conversa limpa. Minha memória dessa conversa foi apagada. O que eu já aprendi sobre você continua guardado.</p>
    </div>
  `;

  input.value = "";
  input.focus();
}

newChatButton.addEventListener(
  "click",
  startNewConversation
);

if (historyButton) {
  historyButton.addEventListener("click", openHistoryPanel);
}

if (closeHistoryButton) {
  closeHistoryButton.addEventListener("click", closeHistoryPanel);
}

if (historyOverlay) {
  historyOverlay.addEventListener("click", closeHistoryPanel);
}

if (memoryButton) {
  memoryButton.addEventListener("click", openMemoryPanel);
}

if (closeMemoryButton) {
  closeMemoryButton.addEventListener("click", closeMemoryPanel);
}

if (memoryOverlay) {
  memoryOverlay.addEventListener("click", closeMemoryPanel);
}

if (clearMemoriesButton) {
  clearMemoriesButton.addEventListener("click", clearAllMemories);
}

document.addEventListener("keydown", function(event) {
  if (event.key === "Escape" && historyPanel.classList.contains("open")) {
    closeHistoryPanel();
  }

  if (event.key === "Escape" && memoryPanel.classList.contains("open")) {
    closeMemoryPanel();
  }
});

/* =========================
   ENVIO
========================= */

async function handleAndroidNativeCommand(text) {
  const normalized = String(text || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/^\s*nexa[,:]?\s*/, "")
    .replace(/[.!?。！？]+\s*$/, "")
    .trim();

  const nativePlugin = window.NEXAAndroidPlugin || window.Capacitor?.Plugins?.NEXAAndroid;

  if (/^(?:diagnostico|status)\s+(?:do\s+)?android$/.test(normalized)) {
    if (!nativePlugin?.getStatus) {
      return {
        handled: true,
        reply: "A ponte nativa da NEXA não foi carregada. Este APK ainda não reconheceu o plugin Android."
      };
    }

    try {
      const status = await nativePlugin.getStatus();
      return {
        handled: true,
        reply: status?.available
          ? "Diagnóstico concluído: plugin Android conectado. Versão " + status.version + ", Android SDK " + status.androidSdk + "."
          : "O plugin Android respondeu, mas informou que não está disponível."
      };
    } catch (error) {
      console.error("NEXA Android plugin diagnostic:", error);
      const detail = error?.message ? String(error.message).slice(0, 240) : String(error || "Erro desconhecido.").slice(0, 240);
      return { handled: true, reply: "Falha no diagnóstico nativo: " + detail };
    }
  }

  const volumeMatch = normalized.match(
    /^(?:por favor\s+)?(?:aument(?:a|e|ar)|sobe|suba|eleva(?:r)?|dimin(?:ui|ua|uir)|abaix(?:a|e|ar)|baix(?:a|e|ar)|reduza|reduz|silencia(?:r)?|coloca(?:r)?|define|ajusta(?:r)?)\s+(?:o\s+)?volume(?:\s+(?:do\s+)?(?:celular|telefone|som|midia))?(?:\s+(?:para|em)\s+(\d{1,3})\s*%)?$/ 
  );
  if (volumeMatch) {
    if (!nativePlugin?.adjustVolume) {
      return { handled: true, reply: "O controle de volume ainda não está disponível neste APK." };
    }
    const command = normalized;
    let direction = "up";
    if (/\b(dimin|abaix|baix|reduz)\w*\b/.test(command)) direction = "down";
    if (/\b(silencia|silenciar)\b/.test(command)) direction = "mute";
    if (/\b(coloca|colocar|define|ajusta|ajustar)\b/.test(command) && volumeMatch[1]) direction = "set";
    try {
      const args = { direction };
      if (direction === "set") args.percent = Math.max(0, Math.min(100, Number(volumeMatch[1])));
      const result = await nativePlugin.adjustVolume(args);
      return { handled: true, reply: result.message || (result.success ? "Volume ajustado." : "Não consegui ajustar o volume.") };
    } catch (error) {
      console.error("NEXA Android adjustVolume:", error);
      return { handled: true, reply: "Falha ao ajustar o volume do Android: " + (error?.message || "erro desconhecido") };
    }
  }

  const settingsMatch = normalized.match(
    /^(?:abre|abrir|abra|vai para|ir para|mostra|mostrar)\s+(?:as?\s+)?(?:configuracoes|ajustes)(?:\s+(?:do|de|da)\s+(wifi|wi-fi|bluetooth|tela|som|bateria|localizacao|aplicativos|notificacoes))?$/
  );

  const directSettingsMatch = normalized.match(
    /^(?:abre|abrir|abra)\s+(?:o\s+)?(wifi|wi-fi|bluetooth)$/
  );

  if (settingsMatch || directSettingsMatch) {
    const section = (settingsMatch && settingsMatch[1]) || (directSettingsMatch && directSettingsMatch[1]) || "general";
    const key = section === "wi-fi" ? "wifi" : section;

    if (!nativePlugin?.openSettings) {
      return { handled: true, reply: "O plugin de controle do Android não está disponível neste APK." };
    }

    try {
      const result = await nativePlugin.openSettings({ section: key });
      return { handled: true, reply: result.message || (result.success ? "Abrindo configurações." : "Não consegui abrir as configurações.") };
    } catch (error) {
      console.error("NEXA Android openSettings:", error);
      return { handled: true, reply: "Não consegui acessar as configurações do Android." };
    }
  }

  const appMatch = normalized.match(
    /^(?:abre|abrir|abra|inicia|iniciar|executa|execute)\s+(?:(?:o|a)\s+)?(?:(?:app|aplicativo)\s+)?(.+)$/
  );
  if (!appMatch) return null;

  const requested = appMatch[1]
    .replace(/^(?:app|aplicativo)\s+(?:do|da|de)?\s*/, "")
    .replace(/^(?:o|a)\s+/, "")
    .trim();

  const aliases = {
    "whatsapp": "whatsapp",
    "whats app": "whatsapp",
    "youtube": "youtube",
    "you tube": "youtube",
    "chrome": "chrome",
    "google chrome": "chrome",
    "maps": "maps",
    "google maps": "maps",
    "gmail": "gmail",
    "email": "gmail",
    "e-mail": "gmail",
    "calendario": "calendar",
    "agenda": "calendar",
    "play store": "play store",
    "google play": "play store",
    "camera": "camera",
    "camera do celular": "camera",
    "telefone": "phone",
    "ligacoes": "phone",
    "configuracoes": "settings",
    "configuracoes do celular": "settings"
  };
  const app = aliases[requested];
  if (!app) return null;

  if (!nativePlugin?.openApp) {
    return { handled: true, reply: "O plugin de controle do Android não está disponível neste APK." };
  }

  try {
    const result = await nativePlugin.openApp({ app });
    return { handled: true, reply: result.message || (result.success ? "Abrindo aplicativo." : "Não consegui abrir esse aplicativo.") };
  } catch (error) {
    console.error("NEXA Android openApp:", error);
    const detail = error?.message ? String(error.message).slice(0, 240) : String(error || "Erro desconhecido.").slice(0, 240);
    return { handled: true, reply: "Falha ao executar comando Android: " + detail };
  }
}

function handleNaturalLocalCommand(text) {
  const normalized = String(text || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();

  if (/^(nexa[,:]?\s*)?(abre|abrir|mostra|mostrar|veja|ver)\s+(meu\s+)?historico$/.test(normalized) ||
      /^(nexa[,:]?\s*)?(historico|conversas)$/.test(normalized)) {
    openHistoryPanel();
    return "done";
  }

  if (/^(nexa[,:]?\s*)?(abre|abrir|mostra|mostrar|veja|ver)\s+(minhas\s+)?memorias$/.test(normalized) ||
      /^(nexa[,:]?\s*)?(memorias)$/.test(normalized)) {
    openMemoryPanel();
    return "done";
  }

  if (/^(nexa[,:]?\s*)?(nova\s+conversa|nova\s+conversa\s+agora|comecar\s+de\s+novo)$/.test(normalized)) {
    startNewConversation();
    return "done";
  }

  const openMatch = normalized.match(
    /^(?:nexa[,:]?\s*)?(?:abre|abrir|volta|voltar|retoma|retomar)\s+(?:a\s+)?(?:conversa|chat)\s+(?:sobre|do|da|de)\s+(.+)$/
  );

  if (openMatch) {
    const query = openMatch[1].trim();
    const conversation = conversations.find(function(item) {
      const title = String(item.title || "").toLowerCase();
      const content = (item.messages || [])
        .map(function(message) {
          return message && message.content
            ? String(message.content).toLowerCase()
            : "";
        })
        .join(" ");

      return title.includes(query) || content.includes(query);
    });

    if (conversation) {
      openConversation(conversation.id);
      return "done";
    }

    addMessage("Não achei uma conversa sobre isso no histórico.", "nexa");
    return "done";
  }

  if (/^(?:nexa[,:]?\s*)?(?:volta|voltar|retoma|retomar)\s+(?:pra|para)\s+(?:aquela|essa)\s+conversa$/.test(normalized)) {
    if (conversations.length > 1) {
      const previous = conversations
        .filter(function(item) {
          return item.id !== activeConversationId;
        })
        .sort(function(a, b) {
          return (b.updatedAt || 0) - (a.updatedAt || 0);
        })[0];

      if (previous) {
        openConversation(previous.id);
        return "done";
      }
    }

    addMessage("Não encontrei outra conversa para voltar.", "nexa");
    return "done";
  }

  if (/^(nexa[,:]?\s*)?(fecha|feche|fechar)\s+(o\s+)?(historico|painel)$/.test(normalized)) {
    closeHistoryPanel();
    return "done";
  }

  if (/^(nexa[,:]?\s*)?(fecha|feche|fechar)\s+(o\s+)?(memorias|painel)$/.test(normalized)) {
    closeMemoryPanel();
    return "done";
  }

  return null;
}

composer.addEventListener(
  "submit",
  async function(event) {
    wakeCommandMode = true;
    voiceSpeechInterrupted = false;
    event.preventDefault();

    const text = input.value.trim();

    if (!text || sendButton.disabled) return;

    if ("speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }

    if (!wakePermissionGranted) {
      enableWakeWord();
    }

    const localCommand = handleNaturalLocalCommand(text);

    addMessage(text, "user");
    input.value = "";

    if (localCommand === "done") {
      sendButton.disabled = false;
      micButton.disabled = false;
      newChatButton.disabled = false;
      modeButton.disabled = false;
      input.focus();
      return;
    }

    if (window.NEXAGodEyes?.handleCommand) {
      try {
        const godEyesCommand = await window.NEXAGodEyes.handleCommand(text);
        if (godEyesCommand?.handled) {
          if (godEyesCommand.reply) addMessage(godEyesCommand.reply, "nexa");
          saveActiveConversation();
          sendButton.disabled = false;
          micButton.disabled = false;
          newChatButton.disabled = false;
          modeButton.disabled = false;
          wakeCommandMode = false;
          scheduleWakeRestart();
          input.focus();
          return;
        }
      } catch (godEyesError) {
        console.error("NEXA God Eyes error:", godEyesError);
      }
    }

    const androidCommand = await handleAndroidNativeCommand(text);
    if (androidCommand?.handled) {
      addMessage(androidCommand.reply, "nexa");
      saveActiveConversation();
      sendButton.disabled = false;
      micButton.disabled = false;
      newChatButton.disabled = false;
      modeButton.disabled = false;
      wakeCommandMode = false;
      scheduleWakeRestart();
      input.focus();
      return;
    }

    if (window.NEXAAutomation?.handle) {
      try {
        const automation = await window.NEXAAutomation.handle(text);

        if (automation?.handled) {
          addMessage(automation.reply, "nexa");
          saveActiveConversation();

          sendButton.disabled = false;
          micButton.disabled = false;
          newChatButton.disabled = false;
          modeButton.disabled = false;
          wakeCommandMode = false;
          scheduleWakeRestart();
          input.focus();
          return;
        }
      } catch (automationError) {
        console.error("NEXA automation error:", automationError);
      }
    }

    sendButton.disabled = true;
    micButton.disabled = true;
    newChatButton.disabled = true;
    modeButton.disabled = true;

    showTyping();

    try {
      if (selectedImageData) {
        await askNexaWithImage(text, selectedImageData);
        clearSelectedImage();
      } else {
        await askNexa(text);
      }
    } catch (error) {
      console.error("NEXA error:", error);

      hideTyping();

      addMessage(
        "Erro ao conectar com a NEXA: " +
        (error?.message || "erro desconhecido"),
        "nexa"
      );
    } finally {
      sendButton.disabled = false;
      micButton.disabled = false;
      newChatButton.disabled = false;

      modeButton.disabled = false;
      wakeCommandMode = false;
      scheduleWakeRestart();

      input.focus();
    }
  }
);

/* =========================
   MICROFONE
========================= */

micButton.addEventListener(
  "click",
  function() {
    if (enableWakeWord()) {
      micButton.title = "Escuta da NEXA ativa";
    }
    return;

    const SpeechRecognition =
      window.SpeechRecognition ||
      window.webkitSpeechRecognition;

    if (!SpeechRecognition) {
      addMessage(
        "Seu navegador não disponibilizou reconhecimento de voz nesta versão.",
        "nexa"
      );

      return;
    }

    const recognition = new SpeechRecognition();

    recognition.lang = "pt-BR";
    recognition.interimResults = false;

    recognition.onstart = function() {
      micButton.textContent = "●";
      micButton.disabled = true;
    };

    recognition.onresult = function(event) {
      input.value =
        event.results[0][0].transcript;

      input.focus();
    };

    recognition.onerror = function() {
      addMessage(
        "Não consegui entender o áudio. Tente falar novamente.",
        "nexa"
      );
    };

    recognition.onend = function() {
      micButton.textContent = "◉";
      micButton.disabled = false;
    };

    recognition.start();
  }
);

/* =========================
   RESTAURAÇÃO
========================= */

function restoreConversation() {
  if (history.length === 0) return;

  chat.innerHTML = "";

  history.forEach(item => {
    addMessage(
      item.content,
      item.role === "user" ? "user" : "nexa"
    );

    if (item.role !== "user") {
      const message = chat.lastElementChild;
      const previousUser = history
        .slice(0, history.indexOf(item))
        .reverse()
        .find(function(previous) {
          return previous.role === "user";
        });

      addResponseActions(
        message,
        item.content,
        previousUser?.content || ""
      );
    }
  });
}

loadMemory();
loadConversations();

if (activeConversationId) {
  const active = conversations.find(function(item) {
    return item.id === activeConversationId;
  });

  if (active) {
    conversationImageData = typeof active.imageData === "string" ? active.imageData : "";

    if (active.messages && Array.isArray(active.messages) && active.messages.length) {
    history.length = 0;
      history.push(...active.messages);
    }
  }
}

restoreConversation();
renderHistory();
restoreSavedNexaVoice();


/* =========================
   CENTRAL DE AUTOMAÇÕES
========================= */

(function initNexaAutomationCenter() {
  const automationButton = document.getElementById("automationButton");
  const automationPanel = document.getElementById("automationPanel");
  const automationOverlay = document.getElementById("automationOverlay");
  const closeAutomationButton = document.getElementById("closeAutomationButton");
  const automationList = document.getElementById("automationList");
  const automationSummary = document.getElementById("automationSummary");

  if (!automationButton || !automationPanel || !automationList) return;

  let automationTab = "reminders";

  function openAutomationPanel() {
    automationPanel.classList.add("open");
    automationOverlay?.classList.add("open");
    renderAutomationCenter();
  }

  function closeAutomationPanel() {
    automationPanel.classList.remove("open");
    automationOverlay?.classList.remove("open");
  }

  function formatAutomationDate(timestamp) {
    const date = new Date(Number(timestamp));
    if (Number.isNaN(date.getTime())) return "data desconhecida";

    return date.toLocaleString("pt-BR", {
      day: "2-digit",
      month: "2-digit",
      hour: "2-digit",
      minute: "2-digit"
    });
  }

  function renderAutomationCenter() {
    const reminders = window.NEXAAutomation?.list?.() || [];
    const routines = window.NEXAAutomation?.routines?.() || [];

    automationSummary.textContent =
      reminders.length +
      (reminders.length === 1 ? " lembrete" : " lembretes") +
      " • " +
      routines.length +
      (routines.length === 1 ? " rotina salva" : " rotinas salvas");

    automationList.innerHTML = "";

    if (automationTab === "routines") {
      if (!routines.length) {
        automationList.innerHTML =
          '<div class="automation-empty">Nenhuma rotina salva ainda.<br>Ex.: “Cria uma rotina estudo: ...”</div>';
        return;
      }

      routines.forEach(function(routine) {
        const card = document.createElement("article");
        card.className = "automation-card";

        const title = document.createElement("div");
        title.className = "automation-card-title";
        title.textContent = routine.name;

        const meta = document.createElement("div");
        meta.className = "automation-card-meta";
        meta.textContent = routine.commands.join(" • ");

        const actions = document.createElement("div");
        actions.className = "automation-card-actions";

        const run = document.createElement("button");
        run.type = "button";
        run.textContent = "Executar";
        run.addEventListener("click", async function() {
          const result = await window.NEXAAutomation?.handle?.(
            "NEXA, executa a rotina " + routine.name
          );
          if (result?.reply) addMessage(result.reply, "nexa");
          renderAutomationCenter();
        });

        const remove = document.createElement("button");
        remove.type = "button";
        remove.textContent = "Excluir";
        remove.addEventListener("click", function() {
          if (!confirm("Excluir a rotina " + routine.name + "?")) return;

          const updated = (window.NEXAAutomation?.routines?.() || [])
            .filter(item => item.id !== routine.id);

          localStorage.setItem(
            "nexa_routines",
            JSON.stringify(updated)
          );

          renderAutomationCenter();
        });

        actions.append(run, remove);
        card.append(title, meta, actions);
        automationList.appendChild(card);
      });

      return;
    }

    if (!reminders.length) {
      automationList.innerHTML =
        '<div class="automation-empty">Nenhum lembrete agendado.</div>';
      return;
    }

    reminders.forEach(function(reminder) {
      const card = document.createElement("article");
      card.className = "automation-card" +
        (reminder.status === "paused" ? " paused" : "");

      const title = document.createElement("div");
      title.className = "automation-card-title";
      title.textContent = reminder.text;

      const remaining = Math.max(
        1,
        Math.round((Number(reminder.triggerAt) - Date.now()) / 1000)
      );

      const meta = document.createElement("div");
      meta.className = "automation-card-meta";
      meta.textContent =
        (reminder.status === "paused"
          ? "Pausado"
          : "Agendado para " + formatAutomationDate(reminder.triggerAt)) +
        (reminder.recurrence ? " • recorrente" : "");

      const actions = document.createElement("div");
      actions.className = "automation-card-actions";

      if (reminder.status !== "paused") {
        const pause = document.createElement("button");
        pause.type = "button";
        pause.textContent = "Pausar";
        pause.addEventListener("click", async function() {
          await window.NEXAAutomation?.pause?.(reminder.id);
          renderAutomationCenter();
        });
        actions.appendChild(pause);
      } else {
        const resume = document.createElement("button");
        resume.type = "button";
        resume.textContent = "Retomar";
        resume.addEventListener("click", async function() {
          await window.NEXAAutomation?.resume?.(reminder.id);
          renderAutomationCenter();
        });
        actions.appendChild(resume);
      }

      const cancel = document.createElement("button");
      cancel.type = "button";
      cancel.textContent = "Excluir";
      cancel.addEventListener("click", async function() {
        await window.NEXAAutomation?.cancelById?.(reminder.id);
        renderAutomationCenter();
      });

      actions.appendChild(cancel);
      card.append(title, meta, actions);
      automationList.appendChild(card);
    });
  }

  automationButton.addEventListener("click", openAutomationPanel);
  closeAutomationButton?.addEventListener("click", closeAutomationPanel);
  automationOverlay?.addEventListener("click", closeAutomationPanel);

  document.addEventListener("keydown", function(event) {
    if (event.key === "Escape" && automationPanel.classList.contains("open")) {
      closeAutomationPanel();
    }
  });

  document.querySelectorAll("[data-automation-tab]").forEach(function(tab) {
    tab.addEventListener("click", function() {
      automationTab = tab.dataset.automationTab;
      document.querySelectorAll("[data-automation-tab]").forEach(function(item) {
        item.classList.toggle("active", item === tab);
      });
      renderAutomationCenter();
    });
  });

  window.addEventListener("nexa:automation-changed", renderAutomationCenter);
})();


/* =========================
   MODO DE VOZ CONTÍNUO
========================= */

(function initNexaVoiceMode() {
  const button = document.getElementById("voiceModeButton");
  const panel = document.getElementById("voiceMode");
  const overlay = document.getElementById("voiceModeOverlay");
  const close = document.getElementById("voiceModeClose");
  const mic = document.getElementById("voiceModeMic");
  const state = document.getElementById("voiceModeState");
  const caption = document.getElementById("voiceModeCaption");

  if (!button || !panel || !mic) return;

  let recognition = null;
  let recognitionActive = false;
  let recognitionEnded = true;
  let voiceModeActive = false;
  let waitingForReply = false;
  let selectedVoiceModeText = "";
  let restartTimer = null;
  let recognitionGeneration = 0;
  let recognitionBlocked = false;
  let nextRestartDelay = 350;

  function setState(mode, title, detail) {
    panel.classList.remove("listening", "thinking", "speaking");
    if (mode) panel.classList.add(mode);

    if (state) state.textContent = title;
    if (caption) caption.textContent = detail;

    mic.textContent =
      mode === "listening" ? "◉" :
      mode === "speaking" ? "◌" :
      "◉";
  }

  function getRecognitionConstructor() {
    return window.SpeechRecognition || window.webkitSpeechRecognition;
  }

  function clearRestartTimer() {
    if (restartTimer) {
      clearTimeout(restartTimer);
      restartTimer = null;
    }
  }

  function stopRecognition() {
    const current = recognition;

    if (!current) {
      recognitionActive = false;
      recognitionEnded = true;
      return;
    }

    recognitionActive = false;
    recognitionEnded = false;

    try {
      current.stop();
    } catch (error) {
      recognitionEnded = true;
    }
  }

  function scheduleRecognitionRestart(delay) {
    clearRestartTimer();

    restartTimer = setTimeout(function() {
      restartTimer = null;

      if (
        !voiceModeActive ||
        waitingForReply ||
        recognitionActive ||
        !recognitionEnded
      ) {
        return;
      }

      startRecognition();
    }, delay);
  }

  function startRecognition() {
    const SpeechRecognition = getRecognitionConstructor();

    if (!SpeechRecognition) {
      setState(
        "",
        "Reconhecimento indisponível",
        "Seu navegador não disponibilizou reconhecimento de voz."
      );
      return false;
    }

    if (
      !voiceModeActive ||
      waitingForReply ||
      recognitionActive ||
      !recognitionEnded ||
      recognitionBlocked
    ) {
      return false;
    }

    if (wakeRecognition && wakeListening) {
      try { wakeRecognition.stop(); } catch (error) {}
      wakeListening = false;
    }

    const generation = ++recognitionGeneration;
    const current = new SpeechRecognition();

    recognition = current;
    recognitionActive = false;
    recognitionEnded = false;

    current.lang = "pt-BR";
    // Mantém uma única sessão de reconhecimento sempre que o navegador permitir.
    // Alguns navegadores móveis encerram a sessão mesmo assim; o onend faz a retomada
    // sem alternar a interface para um estado de espera a cada encerramento.
    current.continuous = true;
    current.interimResults = true;
    current.maxAlternatives = 1;

    current.onstart = function() {
      if (generation !== recognitionGeneration || !voiceModeActive) return;

      recognitionActive = true;
      recognitionEnded = false;

      setState(
        "listening",
        "Ouvindo...",
        "Fale normalmente. A NEXA responde quando você terminar."
      );
    };

    current.onresult = function(event) {
      if (generation !== recognitionGeneration || !voiceModeActive) return;

      let transcript = "";

      for (let i = event.resultIndex; i < event.results.length; i++) {
        transcript += event.results[i][0].transcript;
      }

      selectedVoiceModeText = transcript.trim();

      // Interrompe a fala assim que o microfone detectar a voz do usuário.
      // A escuta permanece ativa para capturar o restante do comando.
      if (
        panel.classList.contains("speaking") &&
        selectedVoiceModeText.length >= 2
      ) {
        stopNexaSpeech();
        voiceStreamActive = false;
        waitingForReply = false;
        setState(
          "listening",
          "Ouvindo você...",
          "Parei de falar. Pode continuar."
        );
      }

      if (caption && selectedVoiceModeText) {
        caption.textContent = selectedVoiceModeText;
      }

      const last = event.results[event.results.length - 1];

      if (last?.isFinal && selectedVoiceModeText) {
        waitingForReply = true;

        setState(
          "thinking",
          "Pensando...",
          "A NEXA está processando sua fala."
        );

        input.value = selectedVoiceModeText;
        selectedVoiceModeText = "";

        // O reconhecimento será encerrado pelo onend.
        // Só depois disso permitimos uma nova sessão.
        try {
          current.stop();
        } catch (error) {}

        composer.requestSubmit();
      }
    };

    current.onerror = function(event) {
      if (generation !== recognitionGeneration) return;

      recognitionActive = false;

      if (!voiceModeActive) return;

      if (
        event.error === "not-allowed" ||
        event.error === "service-not-allowed"
      ) {
        recognitionBlocked = true;
        recognitionEnded = true;
        clearRestartTimer();
        setState(
          "",
          "Microfone bloqueado",
          "Permita o acesso ao microfone nas configurações do navegador e tente novamente."
        );
        return;
      }

      // "no-speech" é comum quando há uma pausa; não é uma falha
      // que deva trocar a interface para "Pronta para ouvir".
      // O onend retoma a escuta sem piscar entre estados.
      if (event.error === "network") {
        nextRestartDelay = Math.min(Math.max(nextRestartDelay * 2, 900), 5000);
        setState(
          "",
          "Reconectando...",
          "A conexão de voz oscilou. Estou retomando a escuta."
        );
      } else if (event.error !== "no-speech" && event.error !== "aborted") {
        nextRestartDelay = Math.min(Math.max(nextRestartDelay * 1.5, 700), 4000);
      }
    };

    current.onend = function() {
      if (generation !== recognitionGeneration) return;

      recognitionActive = false;
      recognitionEnded = true;

      if (voiceModeActive && !waitingForReply && !recognitionBlocked) {
        // Alguns navegadores Android encerram o SpeechRecognition após silêncio,
        // mesmo com continuous=true. Retomamos em segundo plano e aumentamos
        // gradualmente a espera se o navegador continuar encerrando a sessão.
        const delay = nextRestartDelay;
        nextRestartDelay = Math.min(Math.max(nextRestartDelay * 1.5, 700), 5000);
        scheduleRecognitionRestart(delay);
      }
    };

    try {
      current.start();
      return true;
    } catch (error) {
      recognitionActive = false;
      recognitionEnded = true;

      if (voiceModeActive && !waitingForReply) {
        scheduleRecognitionRestart(650);
      }

      return false;
    }
  }

  function openVoiceMode() {
    voiceModeActive = true;
    waitingForReply = false;
    selectedVoiceModeText = "";
    recognitionEnded = true;
    recognitionBlocked = false;
    nextRestartDelay = 350;

    clearRestartTimer();

    panel.classList.add("open");
    panel.setAttribute("aria-hidden", "false");
    overlay?.classList.add("open");

    stopNexaSpeech();
    resetVoiceSpeechQueue();
    voiceStreamActive = false;

    setState(
      "listening",
      "Ouvindo...",
      "Pode falar. A NEXA está escutando."
    );

    // Inicia imediatamente durante o toque do usuário para permitir
    // que o navegador solicite a permissão do microfone corretamente.
    startRecognition();
  }

  function closeVoiceMode() {
    voiceModeActive = false;
    waitingForReply = false;
    selectedVoiceModeText = "";
    recognitionBlocked = false;

    clearRestartTimer();

    recognitionGeneration++;

    if (recognition) {
      try { recognition.stop(); } catch (error) {}
    }

    recognition = null;
    recognitionActive = false;
    recognitionEnded = true;

    stopNexaSpeech();
    resetVoiceSpeechQueue();

    panel.classList.remove("open", "listening", "thinking", "speaking");
    panel.setAttribute("aria-hidden", "true");
    overlay?.classList.remove("open");

    scheduleWakeRestart();
  }

  function toggleListening() {
    if (!voiceModeActive) return;

    // Durante a fala, o botão funciona como interrupção manual.
    // Não deixamos o reconhecimento aberto enquanto o alto-falante
    // reproduz a voz da NEXA, evitando que ela reconheça a própria fala.
    if (panel.classList.contains("speaking")) {
      voiceSpeechInterrupted = true;
      stopNexaSpeech();
      voiceStreamActive = false;
      voiceSpeechRunning = false;
      voiceSpeechQueue = [];
      voiceStreamPending = "";
      waitingForReply = false;
      selectedVoiceModeText = "";
      setState(
        "",
        "Pronta para ouvir",
        "Fala interrompida. Pode falar agora."
      );

      if (recognitionEnded) {
        startRecognition();
      } else {
        clearRestartTimer();
      }
      return;
    }

    if (recognitionActive || waitingForReply || !recognitionEnded) return;
    startRecognition();
  }

  function resumeVoiceListening() {
    if (!voiceModeActive) return;

    waitingForReply = false;
    selectedVoiceModeText = "";

    // Não mostre "Pronta para ouvir" antes de o microfone realmente abrir.
    // Esse estado alternava com "Ouvindo..." a cada retomada no Android.
    // A interface só muda para "Ouvindo..." dentro de recognition.onstart.
    if (!recognitionEnded || recognitionActive) {
      return;
    }

    scheduleRecognitionRestart(450);
  }

  window.NEXAVoiceMode = {
    open: openVoiceMode,
    close: closeVoiceMode,
    resumeListening: resumeVoiceListening,
    isActive: function() {
      return voiceModeActive;
    },
    setThinking: function() {
      if (voiceModeActive) {
        waitingForReply = true;
        setState("thinking", "Pensando...", "A NEXA está processando.");
      }
    },
    setSpeaking: function() {
      if (voiceModeActive) {
        // Modo sem sobreposição: pausa o reconhecimento enquanto o
        // alto-falante reproduz a NEXA. Isso evita eco/realimentação,
        // que fazia a fala dela ser interpretada como comando do usuário.
        waitingForReply = true;
        clearRestartTimer();
        if (recognitionActive) stopRecognition();
        setState(
          "speaking",
          "NEXA falando...",
          "Toque no microfone para interromper e falar."
        );
      }
    }
  };

  button.addEventListener("click", openVoiceMode);
  close?.addEventListener("click", closeVoiceMode);
  overlay?.addEventListener("click", closeVoiceMode);
  mic.addEventListener("click", toggleListening);

  document.addEventListener("keydown", function(event) {
    if (event.key === "Escape" && voiceModeActive) {
      closeVoiceMode();
    }
  });

  setState(
    "",
    "Modo de voz",
    "Fale agora. A NEXA já está ouvindo."
  );
})();


/* =========================
   CONFIGURAÇÕES
========================= */
const settingsButton = document.getElementById("settingsButton");
const settingsPanel = document.getElementById("settingsPanel");
const settingsOverlay = document.getElementById("settingsOverlay");
const settingsCloseButton = document.getElementById("settingsCloseButton");

function openNexaSettings() {
  settingsPanel?.classList.add("open");
  settingsOverlay?.classList.add("open");
}

function closeNexaSettings() {
  settingsPanel?.classList.remove("open");
  settingsOverlay?.classList.remove("open");
}

settingsButton?.addEventListener("click", openNexaSettings);
settingsCloseButton?.addEventListener("click", closeNexaSettings);
settingsOverlay?.addEventListener("click", closeNexaSettings);

document.addEventListener("keydown", function(event) {
  if (event.key === "Escape" && settingsPanel?.classList.contains("open")) {
    closeNexaSettings();
  }
});

const settingsModeSelect = document.getElementById("settingsModeSelect");
const settingsSpeechToggle = document.getElementById("settingsSpeechToggle");
const settingsMotionToggle = document.getElementById("settingsMotionToggle");
const REDUCED_MOTION_KEY = "nexa_reduce_motion";

function updateSettingsControls() {
  if (settingsModeSelect) settingsModeSelect.value = responseMode;
  if (settingsSpeechToggle) {
    settingsSpeechToggle.classList.toggle("active", speechEnabled);
    settingsSpeechToggle.setAttribute("aria-checked", String(speechEnabled));
    settingsSpeechToggle.setAttribute("aria-label", speechEnabled ? "Desativar fala automática" : "Ativar fala automática");
  }
  const reduced = localStorage.getItem(REDUCED_MOTION_KEY) === "true";
  document.body.classList.toggle("nexa-reduced-motion", reduced);
  if (settingsMotionToggle) {
    settingsMotionToggle.classList.toggle("active", reduced);
    settingsMotionToggle.setAttribute("aria-checked", String(reduced));
  }
}

settingsModeSelect?.addEventListener("change", function() {
  const nextMode = settingsModeSelect.value;
  if (!MODE_INFO[nextMode]) return;
  responseMode = nextMode;
  localStorage.setItem(MODE_KEY, responseMode);
  updateModeUI();
});

settingsSpeechToggle?.addEventListener("click", function() {
  setNexaSpeechEnabled(!speechEnabled);
  updateSettingsControls();
});

settingsMotionToggle?.addEventListener("click", function() {
  const reduced = localStorage.getItem(REDUCED_MOTION_KEY) !== "true";
  localStorage.setItem(REDUCED_MOTION_KEY, String(reduced));
  updateSettingsControls();
});

updateSettingsControls();

const settingsVoiceItem = document.querySelector(".settings-item:not(.static)");
settingsVoiceItem?.addEventListener("click", function() {
  closeNexaSettings();
  voicePanel?.classList.add("open");
  voiceOverlay?.classList.add("open");
  loadNexaVoice();
});
