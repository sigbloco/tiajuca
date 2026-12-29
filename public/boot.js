// Desenha a tela de carregando antes de o app abrir, igual à do app (src/components/shared/LoadingScreen.tsx): mesma logo, no mesmo
// lugar, e raios no mesmo ângulo (pelo relógio). Assim, ao trocar de subdomínio, a tela não pisca em branco. O React a substitui ao abrir.
// Fica em arquivo próprio (e não inline no index.html) por causa da política de segurança (CSP).
// Valores da instância (cores e logo de reserva): trocar junto com src/core/brand.ts.
(function () {
  var root = document.getElementById('root')
  if (!root || root.firstChild) return
  var primary = '#E2301D', secondary = '#FFED00', logo = '/brand/tiajuca.svg'
  var hex = /^#[0-9a-f]{6}$/i
  try {
    var brand = JSON.parse(localStorage.getItem('sigbloco:brand') || 'null')
    if (brand) {
      var t = brand.theme || {}, p = t.palette || []
      if (hex.test(t.primary || p[0])) primary = t.primary || p[0]
      if (hex.test(t.secondary || p[1])) secondary = t.secondary || p[1]
      if (brand.logo_path) logo = brand.logo_path
      var saved = JSON.parse(localStorage.getItem('sigbloco:brand-logo') || 'null')
      if (saved && saved.src === logo && saved.data) logo = saved.data
    }
  } catch (e) { /* sem armazenamento: usa a reserva */ }
  var pt = function (deg) { var r = (deg - 90) * Math.PI / 180; return (100 * Math.cos(r)).toFixed(3) + ' ' + (100 * Math.sin(r)).toFixed(3) }
  var d = ''
  for (var i = 0; i < 9; i++) d += 'M0 0 L' + pt(i * 40) + ' A100 100 0 0 1 ' + pt(i * 40 + 20) + ' Z '
  var el = document.createElement('div')
  el.id = 'boot'
  el.setAttribute('role', 'status')
  el.setAttribute('aria-label', 'Carregando')
  el.style.cssText = 'position:relative;box-sizing:border-box;min-height:100vh;overflow:hidden;padding-top:2.5rem;background:' + secondary
  el.innerHTML = '<div style="position:relative;width:9rem;height:9rem;margin:0 auto">'
    + '<div aria-hidden="true" style="position:absolute;left:50%;top:50%;width:260vmax;height:260vmax;transform:translate(-50%,-50%)">'
    + '<svg class="rays-spin" viewBox="-100 -100 200 200" style="display:block;width:100%;height:100%;animation-duration:90s;animation-delay:-' + (Date.now() % 90000) + 'ms"><path fill="' + primary + '" d="' + d + '"/></svg></div>'
    + '<img alt="" style="position:relative;display:block;width:9rem;height:9rem;border-radius:9999px;object-fit:cover"></div>'
  el.querySelector('img').src = logo
  root.appendChild(el)
})()
