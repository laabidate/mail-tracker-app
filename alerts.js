// Three short, user-triggered examples of the synth voices in shared/sounds.ts.
(() => {
  const panel = document.querySelector(".tone-controls");
  const notice = document.querySelector("#sounds .notice");
  const label = document.querySelector("#demo-alert");
  const warning = document.querySelector(".audio-note");
  if (!panel || !notice || !label || !warning || !window.Audio) return;
  const samples = {
    bamboo: { text: "“Project brief” was sent", notes: [[390,0,.10],[585,.09,.15]] },
    harp: { text: "“Project brief” was opened", notes: [[392,0,.34],[493.88,.065,.37],[587.33,.13,.38],[783.99,.195,.45]] },
    piano: { text: "Follow up on “Project brief”", notes: [[261.63,0,.5],[329.63,.012,.45],[392,.025,.5]] },
  };
  // Render a short mono WAV locally. The native audio player also works in
  // browsers without Web Audio. No downloads, microphone or autoplay.
  function renderTone(tone) {
    const rate = 24000;
    const notes = samples[tone].notes;
    const frames = Math.ceil(rate * Math.max(...notes.map(([,at,len]) => at + len)));
    const bytes = new Uint8Array(44 + frames * 2);
    const wav = new DataView(bytes.buffer);
    const write = (offset, text) => bytes.set(new TextEncoder().encode(text),offset);
    write(0,"RIFF");
    wav.setUint32(4,bytes.length - 8,true);
    write(8,"WAVEfmt ");
    wav.setUint32(16,16,true);
    wav.setUint16(20,1,true);
    wav.setUint16(22,1,true);
    wav.setUint32(24,rate,true);
    wav.setUint32(28,rate*2,true);
    wav.setUint16(32,2,true);
    wav.setUint16(34,16,true);
    write(36,"data");
    wav.setUint32(40,frames*2,true);
    for (let i=0; i<frames; i++) {
      let value = 0;
      for (const [hz,at,len] of notes) {
        const t = i / rate - at;
        if (t < 0 || t >= len) continue;
        const sine = Math.sin(2 * Math.PI * hz * t);
        const wave = tone === "harp" ? sine : 2 * Math.asin(sine) / Math.PI;
        const envelope = t < .009 ? t/.009 : (len-t)/(len-.009);
        value += wave * .07 * Math.pow(.0001/.07,1-envelope);
      }
      wav.setInt16(44+i*2,Math.round(value*32767),true);
    }
    return URL.createObjectURL(new Blob([bytes],{type:"audio/wav"}));
  }
  let current;
  function stop() {
    if (!current) return;
    clearTimeout(current.timer);
    current.button.classList.remove("active");
    notice.classList.remove("playing");
    current.audio.pause();
    URL.revokeObjectURL(current.audio.src);
    current = null;
  }
  panel.hidden = false;
  for (const button of panel.querySelectorAll("button")) {
    const tone = button.dataset.tone;
    if (!Object.hasOwn(samples,tone)) continue;
    button.addEventListener("click", async () => {
      stop();
      warning.hidden = true;
      const audio = new Audio();
      current = {audio,button,timer:setTimeout(stop, 1800)};
      label.textContent = samples[tone].text;
      button.classList.add("active");
      requestAnimationFrame(() => {
        if (current?.audio === audio) notice.classList.add("playing");
      });
      try {
        audio.src = renderTone(tone);
        await audio.play();
        if (current?.audio === audio) {
          clearTimeout(current.timer);
          current.timer = setTimeout(stop, 850);
        }
      } catch {
        if (current?.audio !== audio) return;
        warning.hidden = false;
      }
    });
  }
  window.addEventListener("pagehide",stop);
})();
