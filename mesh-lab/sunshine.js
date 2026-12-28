// 取景框 12 × 10。太阳方向、美术配色和机位由小院负责，动作时钟仍归播放器。
const lightKeys = [
  [6,     [.47, .56, .71],    [.74, .435, .206]],
  [9,     [.667, .737, .841], [.477, .369, .224]],
  [12.5,  [.725, .785, .873], [.363, .303, .215]],
  [15,    [.608, .678, .81],  [.566, .437, .229]],
  [17.7,  [.547, .528, .715], [.805, .461, .136]],
  [18.6,  [.503, .477, .665], [.615, .259, .091]],
  [19.25, [.38, .417, .63],   [0, 0, 0]],
  [20,    [.289, .36, .571],  [0, 0, 0]]
]

function yardLight(hour, flat) {
  const i = lightKeys.findIndex(([end], j) => j > 0 && end >= hour)
  const [a, b] = [lightKeys[i - 1], lightKeys[i]]
  const t = (hour - a[0]) / (b[0] - a[0])
  const tilt = (hour - 12.5) / 6.5
  return {
    hour,
    slope: [1.35 * tilt + .48 * tilt ** 3, .48 + .29 * tilt ** 2],
    sky: flat ? [.91, .92, .94] : mix(a[1], b[1], t),
    key: flat ? [.106, .092, .07] : mix(a[2], b[2], t),
    dusk: flat ? 0 : ease(hour, 17.94, 19.62)
  }
}

function setupDayPanel(panel, refresh) {
  const clock = $('dayClock'), readout = $('dayReadout'), cycleButton = $('playDay')
  const presets = [...panel.querySelectorAll('[data-hour]')]
  let automatic = false, light, flat, shownMinutes
  function setCycle(run) {
    automatic = run
    cycleButton.textContent = run ? '停止播放' : '播放一天'
    cycleButton.setAttribute('aria-pressed', run)
  }
  function update(hour, plain = false) {
    const minutes = Math.round(hour * 60)
    light = yardLight(hour, plain)
    if (flat === plain && shownMinutes === minutes) return
    flat = plain
    shownMinutes = minutes
    clock.value = minutes
    clock.style.setProperty('--progress', (minutes - clock.min) / (clock.max - clock.min) * 100 + '%')
    readout.textContent = flat ? '平光' : [Math.floor(minutes / 60), minutes % 60].map(n => String(n).padStart(2, '0')).join(':')
    clock.setAttribute('aria-valuetext', readout.textContent)
    presets.forEach(b => b.setAttribute('aria-pressed', !flat && +b.dataset.hour * 60 === minutes))
    $('plain').setAttribute('aria-pressed', flat)
  }
  function select(hour, plain = false, run = false) {
    setCycle(run)
    update(hour, plain)
    refresh()
  }
  presets.forEach(b => b.onclick = () => select(+b.dataset.hour))
  clock.oninput = () => select(clock.valueAsNumber / 60)
  cycleButton.onclick = () => automatic ? select(light.hour) : select(6, false, true)
  $('plain').onclick = () => select(light.hour, !flat)
  window.addEventListener('keydown', e => {
    if (!panel.hidden && !guide.open && !e.metaKey && !e.ctrlKey && !e.altKey && ['1', '2'].includes(e.key)) {
      select(light.hour, e.key === '1')
    }
  })
  return {
    get active() { return automatic },
    get light() { return light },
    show(visible) {
      panel.hidden = !visible
      if (!visible) setCycle(false)
    },
    reset() {
      setCycle(false)
      update(15.5)
    },
    advance(dt) {
      update(Math.min(20, light.hour + dt * .43))
      if (light.hour >= 20) setCycle(false)
    }
  }
}
