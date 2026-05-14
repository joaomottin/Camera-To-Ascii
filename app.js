const video = document.querySelector("#camera");
const canvas = document.querySelector("#asciiCanvas");
const ctx = canvas.getContext("2d", { alpha: false });

const startButton = document.querySelector("#startButton");
const stopButton = document.querySelector("#stopButton");
const emptyState = document.querySelector("#emptyState");
const statusDot = document.querySelector("#statusDot");
const statusText = document.querySelector("#statusText");
const resetAdjustmentsButton = document.querySelector("#resetAdjustments");

const controls = {
  density: document.querySelector("#density"),
  contrast: document.querySelector("#contrast"),
  brightness: document.querySelector("#brightness"),
  charset: document.querySelector("#charset"),
  colorMode: document.querySelector("#colorMode"),
  mirrorMode: document.querySelector("#mirrorMode"),
};

const charsets = {
  letters: " .,:;ilItfLCG08@",
  binary: " 001101011111",
  dense: " .'`^\",:;Il!i><~+_-?][}{1)(|\\/tfjrxnuvczXYUJCLQ0OZmwqpdbkhao*#MW&8%B@$",
};

const sampleCanvas = document.createElement("canvas");
const sampleCtx = sampleCanvas.getContext("2d", { willReadFrequently: true });

let stream = null;
let animationFrame = null;
let isRunning = false;

function setStatus(text, state = "idle") {
  statusText.textContent = text;
  statusDot.classList.toggle("is-live", state === "live");
  statusDot.classList.toggle("is-error", state === "error");
}

function resizeCanvas() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const { innerWidth, innerHeight } = window;
  canvas.width = Math.floor(innerWidth * dpr);
  canvas.height = Math.floor(innerHeight * dpr);
  canvas.style.width = `${innerWidth}px`;
  canvas.style.height = `${innerHeight}px`;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function drawFrame() {
  if (!isRunning || video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA || !video.videoWidth || !video.videoHeight) {
    animationFrame = requestAnimationFrame(drawFrame);
    return;
  }

  const width = window.innerWidth;
  const height = window.innerHeight;
  const fontSize = Number(controls.density.value);
  const cellWidth = fontSize * 0.62;
  const cellHeight = fontSize;
  const columns = Math.max(12, Math.floor(width / cellWidth));
  const rows = Math.max(12, Math.floor(height / cellHeight));
  const contrast = Number(controls.contrast.value) / 100;
  const brightness = Number(controls.brightness.value);
  const chars = charsets[controls.charset.value] || charsets.letters;
  const lastCharIndex = chars.length - 1;
  const useOriginalColor = controls.colorMode.checked;

  if (sampleCanvas.width !== columns) {
    sampleCanvas.width = columns;
  }

  if (sampleCanvas.height !== rows) {
    sampleCanvas.height = rows;
  }

  sampleCtx.imageSmoothingEnabled = false;

  const videoRatio = video.videoWidth / video.videoHeight;
  const canvasRatio = columns / rows;
  let drawWidth = columns;
  let drawHeight = rows;
  let offsetX = 0;
  let offsetY = 0;

  if (videoRatio > canvasRatio) {
    drawHeight = rows;
    drawWidth = rows * videoRatio;
    offsetX = (columns - drawWidth) / 2;
  } else {
    drawWidth = columns;
    drawHeight = columns / videoRatio;
    offsetY = (rows - drawHeight) / 2;
  }

  sampleCtx.save();
  if (controls.mirrorMode.checked) {
    sampleCtx.translate(columns, 0);
    sampleCtx.scale(-1, 1);
    sampleCtx.drawImage(video, offsetX, offsetY, drawWidth, drawHeight);
  } else {
    sampleCtx.drawImage(video, offsetX, offsetY, drawWidth, drawHeight);
  }
  sampleCtx.restore();

  const pixels = sampleCtx.getImageData(0, 0, columns, rows).data;

  ctx.fillStyle = "#02080c";
  ctx.fillRect(0, 0, width, height);
  ctx.font = `${fontSize}px "Cascadia Mono", "Consolas", monospace`;
  ctx.textBaseline = "top";
  ctx.shadowBlur = 0;
  ctx.shadowColor = "transparent";

  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < columns; x += 1) {
      const pixelIndex = (y * columns + x) * 4;
      const red = pixels[pixelIndex];
      const green = pixels[pixelIndex + 1];
      const blue = pixels[pixelIndex + 2];
      const rawLuma = red * 0.2126 + green * 0.7152 + blue * 0.0722;
      const luma = clamp((rawLuma - 128) * contrast + 128 + brightness, 0, 255);
      const normalized = 1 - luma / 255;
      const charIndex = clamp(Math.floor(normalized * lastCharIndex), 0, lastCharIndex);
      const char = chars[charIndex];

      if (char === " ") {
        continue;
      }

      if (useOriginalColor) {
        const glow = luma;
        ctx.fillStyle = `rgb(${Math.max(red, glow * 0.18)}, ${Math.max(green, glow * 0.52)}, ${Math.max(blue, glow * 0.82)})`;
      } else {
        const gray = Math.round(luma);
        ctx.fillStyle = `rgb(${gray}, ${gray}, ${gray})`;
      }

      ctx.fillText(char, x * cellWidth, y * cellHeight);
    }
  }

  animationFrame = requestAnimationFrame(drawFrame);
}

async function startCamera() {
  try {
    setStatus("pedindo acesso", "idle");
    startButton.disabled = true;
    stopButton.disabled = true;

    stream = await navigator.mediaDevices.getUserMedia({
      video: {
        facingMode: "user",
        width: { ideal: 640 },
        height: { ideal: 480 },
        frameRate: { ideal: 60 },
      },
      audio: false,
    });

    video.srcObject = stream;
    await video.play();

    isRunning = true;
    emptyState.classList.add("is-hidden");
    startButton.textContent = "Reiniciar camera";
    startButton.disabled = false;
    stopButton.disabled = false;
    setStatus("ao vivo", "live");
    drawFrame();
  } catch (error) {
    console.error(error);
    emptyState.classList.remove("is-hidden");
    startButton.textContent = "Iniciar camera";
    startButton.disabled = false;
    stopButton.disabled = true;
    setStatus("sem acesso a camera", "error");
  }
}

function stopCamera({ showEmptyState = false } = {}) {
  if (animationFrame) {
    cancelAnimationFrame(animationFrame);
  }

  if (stream) {
    stream.getTracks().forEach((track) => track.stop());
  }

  video.pause();
  video.srcObject = null;
  stream = null;
  animationFrame = null;
  isRunning = false;

  if (showEmptyState) {
    ctx.fillStyle = "#02080c";
    ctx.fillRect(0, 0, window.innerWidth, window.innerHeight);
    emptyState.classList.remove("is-hidden");
    startButton.textContent = "Iniciar camera";
    startButton.disabled = false;
    stopButton.disabled = true;
    setStatus("desativada", "idle");
  }
}

startButton.addEventListener("click", async () => {
  stopCamera();
  await startCamera();
});

stopButton.addEventListener("click", () => {
  stopCamera({ showEmptyState: true });
});

resetAdjustmentsButton.addEventListener("click", () => {
  controls.density.value = controls.density.defaultValue;
  controls.contrast.value = controls.contrast.defaultValue;
  controls.brightness.value = controls.brightness.defaultValue;
});

window.addEventListener("resize", resizeCanvas);
resizeCanvas();
setStatus("pronto", "idle");
stopButton.disabled = true;
