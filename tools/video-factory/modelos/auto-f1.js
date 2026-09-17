/**
 * El auto de F1 en 3D, como modulo: lo usan el prototipo (auto-f1-3d.html) y
 * las piezas (gran-premio-3d.html), donde el nuestro y los rivales son EL
 * MISMO modelo con otra pintura. Pedido de Valentin el 2026-09-14: "los otros
 * autos deberian ser igual que el auto nuestro".
 *
 *   import { crearAuto } from './modelos/auto-f1.js'
 *   const { auto, ruedas } = crearAuto(T, { principal: 0x1456C8, acento: 0xFF5FA2, bandera: true })
 *
 * Medidas reales de un F1 2026 en metros. x a lo largo (trompa en +x), y
 * arriba, z a lo ancho. La carroceria es un LOFT de secciones superelipticas;
 * los alerones, perfiles de ala extruidos; los neumaticos, torneados.
 *
 * Materiales aprendidos en el prototipo:
 *   - pintura con metalness .08 + clearcoat: con .35 parecia cromo
 *   - carbono MATE (envMapIntensity .12): con barniz reflejaba el estudio y el
 *     fondo plano salia blanco
 */
export function crearAuto(T, { principal = 0x1456C8, oscuro = 0x0A2A66, acento = 0xFF5FA2, bandera = true } = {}) {
  const pinta = (color) => new T.MeshPhysicalMaterial({ color, metalness: .08, roughness: .3, clearcoat: 1, clearcoatRoughness: .05 })
  const M = {
    azul: pinta(principal),
    azulOsc: pinta(oscuro),
    rosa: pinta(acento),
    carbono: new T.MeshStandardMaterial({ color: 0x0B0C0F, metalness: .1, roughness: .78, envMapIntensity: .12 }),
    goma: new T.MeshStandardMaterial({ color: 0x141416, roughness: .88, metalness: 0 }),
    llanta: new T.MeshStandardMaterial({ color: 0x1C1F26, roughness: .3, metalness: .85 }),
    visor: new T.MeshPhysicalMaterial({ color: 0x07080B, metalness: .6, roughness: .08, clearcoat: 1 }),
    toma: new T.MeshStandardMaterial({ color: 0x050507, roughness: .9 }),
  }
  const matBandera = bandera ? (() => {
    const c = document.createElement('canvas'); c.width = 256; c.height = 256
    const x = c.getContext('2d')
    x.fillStyle = '#74ACDF'; x.fillRect(0, 0, 256, 256)
    x.fillStyle = '#FFFFFF'; x.fillRect(0, 85, 256, 86)
    x.fillStyle = '#F6B40E'; x.beginPath(); x.arc(128, 128, 22, 0, 7); x.fill()
    const tex = new T.CanvasTexture(c); tex.colorSpace = T.SRGBColorSpace
    return new T.MeshPhysicalMaterial({ map: tex, roughness: .35, clearcoat: 1 })
  })() : M.carbono

  function loft(estaciones, { seg = 40, p = 3.2, sub = 8, material }) {
    const densas = []
    for (let i = 0; i < estaciones.length - 1; i++) {
      const a = estaciones[i], b = estaciones[i + 1]
      for (let k = 0; k < sub; k++) {
        const u = k / sub, s = u * u * (3 - 2 * u)
        densas.push([a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * s, a[2] + (b[2] - a[2]) * s, a[3] + (b[3] - a[3]) * s])
      }
    }
    densas.push(estaciones[estaciones.length - 1])
    const pos = [], idx = []
    const e = 2 / p
    for (const [x, w, h, yc] of densas) {
      for (let j = 0; j <= seg; j++) {
        const ang = j / seg * Math.PI * 2, c = Math.cos(ang), s = Math.sin(ang)
        pos.push(x, yc + Math.sign(s) * Math.pow(Math.abs(s), e) * h / 2, Math.sign(c) * Math.pow(Math.abs(c), e) * w / 2)
      }
    }
    const fila = seg + 1
    for (let i = 0; i < densas.length - 1; i++)
      for (let j = 0; j < seg; j++) {
        const a = i * fila + j, b = a + fila
        idx.push(a, b, a + 1, b, b + 1, a + 1)
      }
    for (const [i, dir] of [[0, 1], [densas.length - 1, -1]]) {
      const [x, , , yc] = densas[i]
      const centro = pos.length / 3
      pos.push(x, yc, 0)
      for (let j = 0; j < seg; j++) {
        const a = i * fila + j
        if (dir > 0) idx.push(centro, a + 1, a); else idx.push(centro, a, a + 1)
      }
    }
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
    g.setIndex(idx)
    g.computeVertexNormals()
    const m = new T.Mesh(g, material)
    m.castShadow = true; m.receiveShadow = true
    return m
  }
  function ala(c, e, envergadura, material, curvatura = .06) {
    const s = new T.Shape(), n = 16
    const esp = (u) => 5 * e * c * (.2969 * Math.sqrt(u) - .126 * u - .3516 * u * u + .2843 * u ** 3 - .1015 * u ** 4)
    const cam = (u) => curvatura * c * 4 * u * (1 - u)
    for (let i = 0; i <= n; i++) { const u = i / n; i === 0 ? s.moveTo(c * (1 - u), cam(u) + esp(u)) : s.lineTo(c * (1 - u), cam(u) + esp(u)) }
    for (let i = n; i >= 0; i--) { const u = i / n; s.lineTo(c * (1 - u), cam(u) - esp(u)) }
    const g = new T.ExtrudeGeometry(s, { depth: envergadura, bevelEnabled: false, steps: 1 })
    g.translate(-c / 2, 0, -envergadura / 2)
    const m = new T.Mesh(g, material)
    m.castShadow = true
    return m
  }
  const caja = (w, h, d, material, x, y, z) => {
    const m = new T.Mesh(new T.BoxGeometry(w, h, d), material)
    m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true
    return m
  }
  function tubo(puntos, radio, material) {
    const curva = new T.CatmullRomCurve3(puntos.map((p) => new T.Vector3(...p)))
    const m = new T.Mesh(new T.TubeGeometry(curva, 60, radio, 12, false), material)
    m.castShadow = true
    return m
  }
  function barra(a, b, radio, material) {
    const va = new T.Vector3(...a), vb = new T.Vector3(...b)
    const m = new T.Mesh(new T.CylinderGeometry(radio, radio, va.distanceTo(vb), 8), material)
    m.position.copy(va).add(vb).multiplyScalar(.5)
    m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), vb.clone().sub(va).normalize())
    m.castShadow = true
    return m
  }
  /* la rueda: el grupo externo va al eje, el interno (`giro`) rota con la velocidad */
  function rueda(radio, ancho) {
    const g = new T.Group(), giro = new T.Group()
    g.add(giro)
    const r0 = radio * .64, pts = [], w = ancho / 2
    pts.push(new T.Vector2(r0, -w * .92))
    for (let i = 0; i <= 12; i++) {
      const a = -Math.PI / 2 + i / 12 * Math.PI
      pts.push(new T.Vector2(radio - .045 + .045 * Math.cos(a), w * .82 * Math.sin(a)))
    }
    pts.push(new T.Vector2(r0, w * .92))
    const neum = new T.Mesh(new T.LatheGeometry(pts, 64), M.goma)
    neum.rotation.x = Math.PI / 2
    neum.castShadow = true
    giro.add(neum)
    const ll = new T.Mesh(new T.CylinderGeometry(r0, r0, ancho * .86, 40), M.llanta)
    ll.rotation.x = Math.PI / 2
    giro.add(ll)
    for (let k = 0; k < 10; k++) {
      const rayo = caja(.03, r0 * 1.7, .02, M.carbono, 0, 0, ancho * .44)
      rayo.rotation.z = k / 10 * Math.PI
      giro.add(rayo)
    }
    const centro = new T.Mesh(new T.CylinderGeometry(.05, .05, ancho * .95, 20), M.rosa)
    centro.rotation.x = Math.PI / 2
    giro.add(centro)
    g.giro = giro
    return g
  }

  const auto = new T.Group()

  auto.add(loft([
    [2.52, .06, .06, .28], [2.25, .16, .12, .30], [1.80, .26, .20, .34], [1.20, .38, .30, .40],
    [0.70, .56, .42, .46], [0.20, .74, .46, .46], [-0.40, .76, .50, .46], [-1.10, .52, .44, .42],
    [-1.70, .28, .30, .38], [-2.05, .10, .16, .34],
  ], { material: M.azul }))
  auto.add(loft([[2.40, .03, .02, .315], [1.80, .07, .03, .445], [1.10, .09, .03, .56], [0.72, .10, .03, .665]], { material: M.rosa, p: 2.2 }))
  auto.add(loft([[0.10, .06, .06, .84], [-0.05, .24, .26, .86], [-0.40, .30, .34, .82], [-1.00, .18, .30, .70], [-1.60, .06, .16, .52]], { material: M.azulOsc }))
  {
    const boca = new T.Mesh(new T.CircleGeometry(.09, 24), M.toma)
    boca.position.set(-.02, .88, 0); boca.rotation.y = Math.PI / 2
    auto.add(boca)
  }
  for (const lado of [-1, 1]) {
    const pon = loft([[0.42, .08, .20, .42], [0.25, .36, .34, .40], [-0.30, .44, .36, .37], [-0.95, .36, .28, .32], [-1.40, .12, .14, .28]], { material: M.azul })
    pon.position.z = lado * .42
    auto.add(pon)
    const boca = loft([[0.47, .20, .15, .41], [0.40, .22, .17, .41], [0.30, .16, .11, .41]], { material: M.toma, p: 2.6, sub: 4 })
    boca.position.z = lado * .45
    auto.add(boca)
    const labio = loft([[0.49, .23, .02, .495], [0.40, .25, .03, .50], [0.30, .20, .02, .49]], { material: M.azulOsc, p: 2, sub: 4 })
    labio.position.z = lado * .45
    auto.add(labio)
    const fr = loft([[0.2, .02, .03, .50], [-0.5, .02, .03, .48], [-1.1, .02, .03, .40]], { material: M.rosa, p: 2 })
    fr.position.z = lado * .64
    auto.add(fr)
  }
  {
    const s = new T.Shape()
    s.moveTo(1.0, -.18); s.lineTo(.45, -.80); s.lineTo(-1.25, -.80); s.lineTo(-1.95, -.52)
    s.lineTo(-1.95, .52); s.lineTo(-1.25, .80); s.lineTo(.45, .80); s.lineTo(1.0, .18); s.closePath()
    const g = new T.ExtrudeGeometry(s, { depth: .025, bevelEnabled: false })
    g.rotateX(Math.PI / 2)
    const piso = new T.Mesh(g, M.carbono)
    piso.position.y = .09
    piso.castShadow = true
    auto.add(piso)
  }
  {
    auto.add(loft([[0.48, .02, .02, .62], [0.35, .42, .16, .64], [-0.05, .46, .16, .66], [-0.15, .02, .02, .66]], { material: M.toma, p: 2.4 }))
    const casco = new T.Mesh(new T.SphereGeometry(.125, 32, 24), M.azul)
    casco.scale.set(1.15, 1, .95); casco.position.set(.12, .77, 0)
    casco.castShadow = true
    auto.add(casco)
    const visor = new T.Mesh(new T.SphereGeometry(.127, 32, 16, -.9, 1.8, 1.2, .55), M.visor)
    visor.scale.set(1.15, 1, .95); visor.position.copy(casco.position)
    auto.add(visor)
    const raya = new T.Mesh(new T.SphereGeometry(.128, 32, 16, 0, Math.PI * 2, 0, .35), M.rosa)
    raya.scale.set(1.15, 1, .95); raya.position.copy(casco.position)
    auto.add(raya)
  }
  auto.add(tubo([[-.30, .66, .30], [-.10, .86, .33], [.22, .93, .26], [.46, .92, 0], [.22, .93, -.26], [-.10, .86, -.33], [-.30, .66, -.30]], .022, M.carbono))
  auto.add(barra([.46, .92, 0], [.70, .64, 0], .02, M.carbono))
  for (const lado of [-1, 1]) {
    auto.add(barra([.55, .62, lado * .30], [.57, .74, lado * .46], .01, M.carbono))
    const carcasa = loft([[.66, .02, .02, .76], [.61, .16, .07, .76], [.55, .15, .065, .76]], { material: M.azul, p: 2.4, sub: 5 })
    carcasa.position.z = lado * .50
    auto.add(carcasa)
    const vidrio = new T.Mesh(new T.PlaneGeometry(.14, .055), M.visor)
    vidrio.position.set(.549, .76, lado * .50); vidrio.rotation.y = -Math.PI / 2
    auto.add(vidrio)
  }
  {
    const planos = [[.34, .10, .12, M.azul], [.22, .09, .18, M.rosa], [.16, .09, .24, M.carbono]]
    planos.forEach(([c, e, y, mat], i) => {
      const a = ala(c, e, 1.70, mat, .08)
      a.position.set(2.34 - i * .12, y, 0)
      a.rotation.z = -.06 - i * .12
      auto.add(a)
    })
    for (const lado of [-1, 1]) auto.add(caja(.52, .26, .02, M.carbono, 2.26, .19, lado * .86))
    auto.add(barra([2.30, .26, 0], [2.30, .10, 0], .02, M.carbono))
  }
  {
    const main = ala(.36, .12, 1.0, M.azul, .1); main.position.set(-2.02, .80, 0); main.rotation.z = .12
    const flap = ala(.22, .10, 1.0, M.rosa, .1); flap.position.set(-2.24, .93, 0); flap.rotation.z = .42
    auto.add(main, flap)
    const beam = ala(.22, .12, .80, M.carbono, .06); beam.position.set(-1.98, .42, 0)
    auto.add(beam)
    for (const lado of [-1, 1]) {
      const placa = new T.Mesh(new T.BoxGeometry(.62, .62, .025), [M.carbono, M.carbono, M.carbono, M.carbono, matBandera, matBandera])
      placa.position.set(-2.08, .68, lado * .51)
      placa.castShadow = true
      auto.add(placa)
    }
    auto.add(barra([-1.92, .40, 0], [-2.02, .80, 0], .03, M.carbono))
  }
  const ruedas = []
  for (const [x, r, w, z] of [[1.72, .36, .30, .80], [-1.58, .36, .40, .78]]) for (const lado of [-1, 1]) {
    const rd = rueda(r, w)
    rd.position.set(x, r, lado * z)
    if (lado < 0) rd.rotation.y = Math.PI
    auto.add(rd)
    ruedas.push(rd)
    const cuerpoZ = lado * (x > 0 ? .16 : .30)
    auto.add(barra([x + .02, r + .10, lado * (z - w / 2)], [x > 0 ? .95 : -1.0, .46, cuerpoZ], .014, M.carbono))
    auto.add(barra([x - .02, r - .08, lado * (z - w / 2)], [x > 0 ? 1.05 : -1.1, .30, cuerpoZ], .014, M.carbono))
    auto.add(barra([x + .06, r + .02, lado * (z - w / 2)], [x > 0 ? 1.35 : -1.35, .40, cuerpoZ], .012, M.carbono))
  }
  /** gira las ruedas segun la distancia recorrida en metros */
  const rodar = (metros) => ruedas.forEach((rd) => { rd.giro.rotation.z = -metros / .36 * (rd.rotation.y ? -1 : 1) })
  return { auto, ruedas, rodar }
}
