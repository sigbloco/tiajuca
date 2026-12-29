// Fundo de carregando (logo e raios), igual ao cabeçalho do site: mesma logo no mesmo lugar, mesmos raios, cores e ângulo (pelo relógio).
// Fica FORA do #root e é um só durante todo o carregamento: aparece antes de o app abrir e o app só manda mostrar e esconder
// (src/core/loadingStage.ts), sem recriar nada entre uma etapa e outra. O site grava a configuração dos raios num cookie do domínio
// comum, para os outros subdomínios desenharem o mesmo fundo.
// Arquivo próprio (e não inline no index.html) por causa da política de segurança (CSP).
// A logo tem de estar pronta (baixada e decodificada) antes de o fundo aparecer e antes de ele dar lugar à página; READY_MAX_MS é o limite
// da espera, para uma rede ruim não prender o site.
// DEFAULTS são valores da instância (primeira visita): trocar junto com src/core/brand.ts.
(function () {
  var DEFAULTS = { bg: '#E2301D', color: '#FFED00', backing: '#E2301D', outline: null, on: true, count: 8, opacity: 100, rotation: 0, animate: true, speed: 3, logo: (window.sigblocoLogo || {}).src || '/brand/tiajuca.svg' }
  var HEX = /^#[0-9a-f]{6}$/i
  var FADE_MS = 400
  var READY_MAX_MS = 3000
  var inline = window.sigblocoLogo || {} // logo embutida (public/brand/logo.js)

  function config() {
    var c = {}, k
    for (k in DEFAULTS) c[k] = DEFAULTS[k]
    var brand = null
    try { brand = JSON.parse(localStorage.getItem('sigbloco:brand') || 'null') } catch (e) { /* sem armazenamento */ }
    if (brand && brand.logo_path) c.logo = brand.logo_path
    try {
      var m = document.cookie.match(/(?:^|; )sigbloco_fundo=([^;]*)/)
      var s = m && JSON.parse(decodeURIComponent(m[1]))
      if (s) {
        ;['bg', 'color', 'backing', 'outline'].forEach(function (n) { if (HEX.test(s[n])) c[n] = s[n] })
        ;['count', 'opacity', 'rotation', 'speed'].forEach(function (n) { if (typeof s[n] === 'number' && isFinite(s[n])) c[n] = s[n] })
        c.on = s.on !== false
        c.animate = s.animate !== false
        if (/^(https:\/\/|\/)/.test(s.logo || '')) c.logo = s.logo
      }
    } catch (e) { /* cookie inválido: usa a reserva */ }
    if (c.logo === inline.src) { c.logo = inline.data; return c }
    try {
      var saved = JSON.parse(localStorage.getItem('sigbloco:brand-logo') || 'null')
      if (saved && saved.src === c.logo && saved.data) c.logo = saved.data
    } catch (e) { /* usa o endereço */ }
    return c
  }

  // Os raios são pintados uma vez num canvas e só o canvas gira (a placa de vídeo cuida): leve mesmo com o app carregando.
  function paint(canvas, c) {
    var css = 2 * Math.ceil(Math.hypot(window.innerWidth / 2, window.innerHeight)) // cobre a tela em qualquer ângulo, a partir da logo
    if (canvas.offsetWidth === css) return
    var px = Math.min(2400, Math.round(css * (window.devicePixelRatio || 1)))
    canvas.style.width = canvas.style.height = css + 'px'
    canvas.style.margin = -css / 2 + 'px 0 0 ' + -css / 2 + 'px'
    canvas.width = canvas.height = px
    var g = canvas.getContext('2d')
    if (!g) return
    var n = Math.max(2, c.count), step = 2 * Math.PI / n, start = (c.rotation - 90) * Math.PI / 180
    g.translate(px / 2, px / 2)
    g.fillStyle = c.color
    for (var i = 0; i < n; i++) { g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, px / 2, start + i * step, start + (i + 0.5) * step); g.fill() }
  }

  var el = null, timer = 0, repaint = null, ready = Promise.resolve(), isReady = true, wanted = false

  function build(fade) {
    var c = config()
    el = document.createElement('div')
    el.id = 'boot'
    el.setAttribute('aria-hidden', 'true')
    el.style.cssText = 'position:fixed;inset:0;z-index:60;overflow:hidden;transition:opacity ' + FADE_MS + 'ms ease;opacity:' + (fade ? 0 : 1) + ';background:' + c.bg
    var box = document.createElement('div')
    box.style.cssText = 'visibility:hidden;position:relative;width:9rem;height:9rem;margin:2.5rem auto 0'
    if (c.on) {
      var canvas = document.createElement('canvas')
      canvas.style.cssText = 'position:absolute;left:50%;top:50%;max-width:none;will-change:transform;opacity:' + c.opacity / 100
      box.appendChild(canvas)
      repaint = function () { paint(canvas, c) }
      window.addEventListener('resize', repaint)
    }
    var back = document.createElement('span')
    back.style.cssText = 'position:absolute;inset:0;border-radius:9999px;background:' + c.backing + (c.outline ? ';box-shadow:0 0 0 4px ' + c.outline : '')
    box.appendChild(back)
    var img = document.createElement('img')
    img.alt = ''
    img.src = c.logo
    img.style.cssText = 'position:relative;display:block;width:9rem;height:9rem;border-radius:9999px;object-fit:cover'
    box.appendChild(img)
    el.appendChild(box)
    document.body.appendChild(el)
    // Raios e logo aparecem juntos, com a logo já decodificada: nunca um círculo vazio.
    isReady = false
    ready = Promise.race([
      img.decode ? img.decode().catch(function () { /* logo indisponível: segue sem ela */ }) : Promise.resolve(),
      new Promise(function (r) { setTimeout(r, READY_MAX_MS) }),
    ]).then(function () { isReady = true; box.style.visibility = '' })
    if (c.on) {
      repaint()
      if (c.animate && canvas.animate && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        var ms = 720000 / Math.min(20, Math.max(1, c.speed))
        var spin = canvas.animate([{ transform: 'rotate(0deg)' }, { transform: 'rotate(360deg)' }], { duration: ms, iterations: Infinity })
        spin.startTime = performance.now() - (Date.now() % ms) // ângulo pelo relógio, igual em todas as telas (ver Rays.tsx)
      }
    }
  }

  window.sigblocoStage = {
    /** O fundo está na tela? */
    isUp: function () { return !!el },
    /** Resolve quando o fundo terminou de entrar em fade, com a logo pronta. */
    entered: function () { return ready.then(function () { return new Promise(function (r) { setTimeout(r, FADE_MS) }) }) },
    /** Mostra o fundo; com `fade`, ele entra por cima do que está na tela. */
    show: function (fade) {
      clearTimeout(timer)
      wanted = true
      if (!el) {
        build(fade)
        void getComputedStyle(el).opacity // fixa o ponto de partida do fade
      }
      el.style.pointerEvents = ''
      // Por cima do site, só começa a entrar com a logo pronta (senão ela sumiria por um instante).
      if (isReady || !fade) el.style.opacity = '1'
      else ready.then(function () { if (el && wanted) el.style.opacity = '1' })
    },
    /** Esconde o fundo em fade (ou na hora, com `now`). */
    hide: function (now) {
      if (!el) return
      clearTimeout(timer)
      wanted = false
      if (!isReady && !now) { ready.then(function () { if (!wanted) window.sigblocoStage.hide() }); return }
      var done = function () {
        if (repaint) window.removeEventListener('resize', repaint)
        el.remove(); el = null; repaint = null
      }
      if (now) return done()
      el.style.pointerEvents = 'none'
      el.style.opacity = '0'
      timer = setTimeout(done, FADE_MS)
    },
  }
  window.sigblocoStage.show()
})()
