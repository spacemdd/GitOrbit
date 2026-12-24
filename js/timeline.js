// Timeline slider: from the first event of the profile to now.
const REPLAY_SECONDS = 14;
const STEPS = 1000;
const format = new Intl.DateTimeFormat('en', { month: 'short', year: 'numeric' });

export function createTimeline({ range, play, output, onChange }) {
  const state = { min: 0, max: 1, date: 1, playing: false };

  function show(date) {
    state.date = Math.min(state.max, Math.max(state.min, date));
    range.value = Math.round(((state.date - state.min) / (state.max - state.min)) * STEPS);
    output.textContent = format.format(state.date);
    range.setAttribute('aria-valuetext', output.textContent);
    onChange(state.date, state);
  }
  function setPlaying(playing) {
    state.playing = playing;
    play.textContent = playing ? 'Stop' : 'Replay';
  }

  range.addEventListener('input', () => {
    setPlaying(false);
    show(state.min + (range.value / STEPS) * (state.max - state.min));
  });
  play.addEventListener('click', () => {
    setPlaying(!state.playing);
    if (state.playing && state.date >= state.max) show(state.min);
  });

  return {
    state,
    reset(scene, now = Date.now()) {
      state.max = now;
      state.min = Math.min(scene.createdAt, now - 86400000, ...scene.planets.map((p) => p.createdAt));
      setPlaying(false);
      show(now);
    },
    update(dt) {
      if (!state.playing) return;
      show(state.date + ((state.max - state.min) * dt) / REPLAY_SECONDS);
      if (state.date >= state.max) setPlaying(false);
    },
  };
}
