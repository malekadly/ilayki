import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const gsap = window.gsap;
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ── the poem (verified text; tashkeel copied from the vocalised sources) ── */
const POEM = [
  { poet: 'الشريف الرضي', from: 'من «يا ظبية البان»', bayts: [
    ['أَنْتِ النَّعِيمُ لِقَلْبِي وَالْعَذَابُ لَهُ', 'فَمَا أَمَرُّكِ فِي قَلْبِي وَأَحْلَاكِ'],
    ['عِنْدِي رَسَائِلُ شَوْقٍ لَسْتُ أَذْكُرُهَا', 'لَوْلَا الرَّقِيبُ لَقَدْ بَلَّغْتُهَا فَاكِ']
  ]},
  { poet: 'جرير', from: 'من «بان الخليط»', bayts: [
    ['إِنَّ الْعُيُونَ الَّتِي فِي طَرْفِهَا حَوَرٌ', 'قَتَلْنَنَا ثُمَّ لَمْ يُحْيِينَ قَتْلَانَا'],
    ['يَصْرَعْنَ ذَا اللُّبِّ حَتَّى لَا حَرَاكَ بِهِ', 'وَهُنَّ أَضْعَفُ خَلْقِ اللَّهِ أَرْكَانَا']
  ]},
  { poet: 'الوأواء الدمشقي', from: 'من «يا من نفت عني لذيذ رقادي»', bayts: [
    ['وَأَقُولُ مَا شِئْتِ اصْنَعِي يَا مُنْيَتِي', 'مَا لِي سِوَاكِ وَلَوْ حُرِمْتُ مُرَادِي']
  ]}
];
const STEPS = [];   // 10 touches: one per hemistich
POEM.forEach((p, pi) => p.bayts.forEach((b, bi) => b.forEach((h, hi) => {
  STEPS.push({ hemi: h, poet: p.poet, from: p.from, passage: pi, bayt: bi, side: hi });
})));

const stage   = document.getElementById('stage');
const poemEl  = document.getElementById('poem');
const finaleEl= document.getElementById('finale');
const loveWord= document.getElementById('loveWord');
const sigEl   = document.getElementById('sig');
const canvas  = document.getElementById('gl');

/* ── DOM: the poem column ───────────────────────────────── */
function fitLine(el){
  el.style.fontSize = '';
  const box = el.parentElement.clientWidth || poemEl.clientWidth;
  let size = parseFloat(getComputedStyle(el).fontSize), guard = 0;
  while (el.scrollWidth > box + 0.5 && size > 12.5 && guard++ < 90){
    size -= 0.35; el.style.fontSize = size.toFixed(2) + 'px';
  }
}

let curBayt = null, curPassage = -1;
function pushLine(i){
  const s = STEPS[i];
  if (!curBayt || s.passage !== curPassage || String(s.bayt) !== curBayt.dataset.bayt){
    curBayt = document.createElement('div');
    curBayt.className = 'bayt';
    curBayt.dataset.bayt = s.bayt;
    curPassage = s.passage;
    poemEl.appendChild(curBayt);
  }
  const el = document.createElement('span');
  el.className = 'sh';
  el.textContent = s.hemi;
  curBayt.appendChild(el);
  fitLine(el);
  gsap.fromTo(el, {clipPath:'inset(0 0 0 100%)', opacity:0, y:12},
                  {clipPath:'inset(0 0 0 0%)', opacity:1, y:0, duration:1.05, ease:'power3.out'});

  const last = s.side === 1 && s.bayt === POEM[s.passage].bayts.length - 1;
  if (last){
    const a = document.createElement('p');
    a.className = 'attr';
    a.innerHTML = '<b></b> <span></span>';
    a.querySelector('b').textContent = s.poet;
    a.querySelector('span').textContent = '· ' + s.from;
    curBayt.appendChild(a);
    gsap.fromTo(a, {opacity:0, y:6}, {opacity:1, y:0, duration:.8, delay:.35, ease:'power2.out'});
  }
}

/* ── static fallback: no WebGL, no shaders, same words ──── */
function staticMode(showAll){
  document.body.classList.add('static', 'no-webgl');
  if (showAll || REDUCED){
    STEPS.forEach((s, i) => pushLine(i));
    loveWord.style.opacity = 1; sigEl.style.opacity = 1;
    return;
  }
  let i = 0;
  const reveal = () => {
    if (i < STEPS.length) pushLine(i++);
    else { loveWord.style.opacity = 1; sigEl.style.opacity = 1; stage.removeEventListener('pointerdown', reveal); }
  };
  stage.addEventListener('pointerdown', reveal);
  reveal();
}

if (!window.gsap || REDUCED){ staticMode(true); }
else { boot(); }

/* ── the world ──────────────────────────────────────────── */
function boot(){
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({canvas, antialias:false, alpha:false, powerPreference:'high-performance'});
  } catch(e){ staticMode(false); return; }
  if (!renderer || !renderer.getContext()){ staticMode(false); return; }

  const lowEnd = (navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 3;
  let DPR = Math.min(window.devicePixelRatio || 1, lowEnd ? 1.25 : 1.5);
  renderer.setPixelRatio(DPR);
  renderer.setSize(innerWidth, innerHeight, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.setClearColor(0x07050A, 1);

  const scene = new THREE.Scene();
  window.__scene = scene;
  scene.fog = new THREE.FogExp2(0x07050A, 0.075);

  const camera = new THREE.PerspectiveCamera(46, innerWidth/innerHeight, .1, 60);
  const camBase = new THREE.Vector3(0, 1.42, 3.55);
  camera.position.copy(camBase);
  const camLook = new THREE.Vector3(0, 0.42, -1.15);
  camera.lookAt(camLook);

  /* ── the ink pool ── */
  const RIPPLES = 6;
  const ripples = [];
  for (let i=0;i<RIPPLES;i++) ripples.push(new THREE.Vector4(0,0,-99,0));

  const poolGeo = new THREE.PlaneGeometry(40, 40, lowEnd ? 120 : 176, lowEnd ? 120 : 176);
  poolGeo.rotateX(-Math.PI/2);

  const poolMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime:    { value: 0 },
      uRipples: { value: ripples },
      uInk:     { value: new THREE.Color(0x08060C) },
      uWine:    { value: new THREE.Color(0x2A0C16) },
      uGold:    { value: new THREE.Color(0xE7B863) },
      uGlow:    { value: 0.0 },
      uLight:   { value: new THREE.Vector3(0.15, 1.0, 0.35).normalize() }
    },
    vertexShader: `
      uniform float uTime;
      uniform vec4 uRipples[${RIPPLES}];
      varying vec3 vWorld;
      varying vec3 vNormal2;
      varying float vH;
      varying float vRip;

      void main(){
        vec3 p = position;
        float h = sin(p.x*0.42 + uTime*0.55)*0.0012 + sin(p.z*0.37 - uTime*0.42)*0.0012
                + sin((p.x + p.z)*0.95 - uTime*0.70)*0.0018;
        float dhx = 0.42*cos(p.x*0.42 + uTime*0.55)*0.0012 + 0.95*cos((p.x+p.z)*0.95 - uTime*0.70)*0.0006;
        float dhz = 0.37*cos(p.z*0.37 - uTime*0.42)*0.0012 + 0.95*cos((p.x+p.z)*0.95 - uTime*0.70)*0.0006;
        for (int i = 0; i < ${RIPPLES}; i++){
          vec4 r = uRipples[i];
          float age = uTime - r.z;
          if (r.w > 0.001 && age > 0.0 && age < 7.0){
            vec2 d2 = p.xz - r.xy;
            float d = length(d2) + 0.0001;
            vec2 dir = d2 / d;
            float k = 15.0;
            float ph = d*k - age*5.2;
            float env = exp(-d*0.78) * exp(-age*0.9) * r.w;
            float w = sin(ph) * env * 0.045;
            h += w;
            float dw = (cos(ph)*k*env - sin(ph)*env*0.42) * 0.045;
            dhx += dir.x * dw;
            dhz += dir.y * dw;
          }
        }
        p.y += h;
        vH = h;
        vRip = h - (sin(p.x*0.42 + uTime*0.55)*0.0012 + sin(p.z*0.37 - uTime*0.42)*0.0012 + sin((p.x + p.z)*0.95 - uTime*0.70)*0.0018);
        vNormal2 = normalize(vec3(-dhx, 1.0, -dhz));
        vec4 wp = modelMatrix * vec4(p, 1.0);
        vWorld = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uInk, uWine, uGold;
      uniform vec3 uLight;
      uniform float uTime;
      uniform float uGlow;
      varying vec3 vWorld;
      varying vec3 vNormal2;
      varying float vH;
      varying float vRip;

      void main(){
        vec3 V = normalize(cameraPosition - vWorld);
        vec3 N = normalize(vNormal2);
        float fres = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 3.2);
        vec3 base = mix(uInk, uWine, fres * 0.62);
        vec3 L = normalize(uLight);
        vec3 H = normalize(L + V);
        float spec = pow(max(dot(N, H), 0.0), 72.0);
        float sheen = pow(max(dot(N, H), 0.0), 10.0) * 0.02;
        float crest = smoothstep(0.018, 0.038, abs(vRip));
        float crest2 = smoothstep(0.030, 0.052, abs(vRip));
        vec3 col = base + uGold * (spec * 0.45 + sheen * 0.8) + uGold * crest * 0.55 + vec3(1.0,0.94,0.80) * crest2 * 0.45;
        col += uGold * uGlow * 0.05 * (1.0 - clamp(length(vWorld.xz) / 9.0, 0.0, 1.0));
        float band = pow(max(0.0, sin(vWorld.z*0.80 + uTime*0.26 - vWorld.x*0.16)), 9.0);
        col += uGold * band * 0.012 * smoothstep(15.0, 3.0, length(vWorld.xz));
        float d = length(vWorld.xz - vec2(0.0, -1.2));
        col *= smoothstep(16.0, 2.5, d);
        // horizon haze so the far water meets the sky, not a hard edge
        float hz = smoothstep(6.0, 22.0, length(vWorld.xz));
        col = mix(col, vec3(0.035, 0.018, 0.024), hz);
        col += uGold * 0.05 * exp(-abs(vWorld.z + 13.0) * 0.35) * smoothstep(20.0, 4.0, abs(vWorld.x));
        gl_FragColor = vec4(col, 1.0);
      }
    `
  });
  const pool = new THREE.Mesh(poolGeo, poolMat);
  scene.add(pool);

  /* ── drifting motes ── */
  const PCOUNT = lowEnd ? 420 : 780;
  const pPos = new Float32Array(PCOUNT*3), pPh = new Float32Array(PCOUNT), pSp = new Float32Array(PCOUNT);
  for (let i=0;i<PCOUNT;i++){
    pPos[i*3]   = (Math.random()-0.5)*15;
    pPos[i*3+1] = Math.random()*3.2;
    pPos[i*3+2] = -9 + Math.random()*11;
    pPh[i] = Math.random()*Math.PI*2;
    pSp[i] = 0.02 + Math.random()*0.07;
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(pPos,3));
  const sprite = (() => {
    const s = 64, c = document.createElement('canvas'); c.width = c.height = s;
    const g = c.getContext('2d');
    const gr = g.createRadialGradient(s/2,s/2,0,s/2,s/2,s/2);
    gr.addColorStop(0,'rgba(255,246,222,1)');
    gr.addColorStop(.35,'rgba(240,205,140,.55)');
    gr.addColorStop(1,'rgba(240,205,140,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(s/2,s/2,s/2,0,7); g.fill();
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const moteMat = new THREE.PointsMaterial({size:.05, map:sprite, transparent:true, opacity:.55,
    blending:THREE.AdditiveBlending, depthWrite:false, color:0xFFE2AE});
  const motes = new THREE.Points(moteGeo, moteMat);
  scene.add(motes);

  /* ── the heart the poem draws ── */
  const heartCenter = new THREE.Vector3(0, 0.92, -1.55);
  const heartScale = 0.54;
  function heartPoint(t){
    const a = t * Math.PI * 2;
    const x = 16*Math.pow(Math.sin(a),3);
    const y = 13*Math.cos(a) - 5*Math.cos(2*a) - 2*Math.cos(3*a) - Math.cos(4*a) - 2.5;
    return new THREE.Vector2(x/16, y/16);
  }
  const beadPositions = [];
  for (let i=0;i<STEPS.length;i++){
    const p = heartPoint(i/STEPS.length);
    beadPositions.push(new THREE.Vector3(
      heartCenter.x + p.x*heartScale,
      heartCenter.y + p.y*heartScale,
      heartCenter.z
    ));
  }

  const beadMat = new THREE.MeshBasicMaterial({color:0xE3B96A, transparent:true, opacity:0});
  const beadGeo = new THREE.SphereGeometry(0.0135, 12, 12);
  const beads = beadPositions.map(p => {
    const m = new THREE.Mesh(beadGeo, beadMat.clone());
    m.position.copy(p); m.scale.setScalar(0.01); scene.add(m); return m;
  });
  // a column of light in the water beneath every bead
  const colGeo = new THREE.PlaneGeometry(1, 1);
  colGeo.rotateX(-Math.PI/2);
  const beadColumns = beadPositions.map(p => {
    const mat = new THREE.MeshBasicMaterial({ map: sprite, color: 0xEBC98A, transparent: true,
      opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
    const m = new THREE.Mesh(colGeo, mat);
    m.position.set(p.x, 0.014, p.z + 0.34);
    m.scale.set(0.085, 1, 0.62);
    scene.add(m); return m;
  });

  /* heart outline, drawn at the end */
  const heartCurve = new THREE.CatmullRomCurve3(
    Array.from({length:64}, (_, i) => {
      const p = heartPoint(i/64);
      return new THREE.Vector3(heartCenter.x + p.x*heartScale, heartCenter.y + p.y*heartScale, heartCenter.z);
    }), true
  );
  const heartTubeMat = new THREE.ShaderMaterial({
    uniforms: { uProg: { value: 0 }, uCol: { value: new THREE.Color(0xF6D89A) } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `
      uniform float uProg; uniform vec3 uCol; varying vec2 vUv;
      void main(){
        if (vUv.x > uProg) discard;
        float edge = smoothstep(uProg - 0.06, uProg, vUv.x);
        gl_FragColor = vec4(uCol * (0.55 + 0.9*edge), 1.0);
      }`,
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false
  });
  const heartTube = new THREE.Mesh(new THREE.TubeGeometry(heartCurve, 220, 0.0075, 6, true), heartTubeMat);
  heartTube.visible = false;
  scene.add(heartTube);

  /* ── touch effects ── */
  const ringGeo = new THREE.RingGeometry(0.94, 1.0, 96);
  ringGeo.rotateX(-Math.PI/2);
  const filamentMat = new THREE.ShaderMaterial({
    uniforms: { uProg: { value: 0 }, uFade: { value: 1 }, uCol: { value: new THREE.Color(0xFFD79A) } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `
      uniform float uProg, uFade; uniform vec3 uCol; varying vec2 vUv;
      void main(){
        if (vUv.x > uProg) discard;
        float edge = smoothstep(uProg - 0.18, uProg, vUv.x);
        float a = (0.34 + 1.15*edge) * uFade;
        gl_FragColor = vec4(uCol, a);
      }`,
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false
  });

  function rippleAt(x, z, strength){
    // shift the oldest slot out
    let idx = 0, oldest = Infinity;
    ripples.forEach((r, i) => { if (r.z < oldest){ oldest = r.z; idx = i; } });
    ripples[idx].set(x, z, clockTime, strength);
    const flash = new THREE.Sprite(new THREE.SpriteMaterial({
      map: sprite, color: 0xFFEBC4, transparent: true, opacity: .95,
      blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false
    }));
    flash.position.set(x, 0.05, z);
    flash.scale.setScalar(0.22);
    scene.add(flash);
    gsap.to(flash.scale, {x:1.2, y:1.2, z:1.2, duration:.8, ease:'power2.out'});
    gsap.to(flash.material, {opacity:0, duration:.8, ease:'power1.out',
      onComplete(){ scene.remove(flash); flash.material.dispose(); }});
    [0, 0.26].forEach((delay, i) => {
      const rm = new THREE.MeshBasicMaterial({ color: i ? 0xFFF0D2 : 0xE7B863, transparent: true,
        opacity: .42 - i*0.16, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
      const rr = new THREE.Mesh(ringGeo, rm);
      rr.position.set(x, 0.014 + i*0.002, z);
      rr.scale.setScalar(0.06);
      scene.add(rr);
      gsap.to(rr.scale, {x:0.85 + i*0.35, y:0.85 + i*0.35, z:0.85 + i*0.35, duration:1.9, delay, ease:'power2.out'});
      gsap.to(rm, {opacity:0, duration:1.9, delay, ease:'power1.in',
        onComplete(){ scene.remove(rr); rm.dispose(); }});
    });
  }

  function filamentTo(from, to){
    const dir = new THREE.Vector3().subVectors(to, from);
    const side = new THREE.Vector3(-dir.z, 0, dir.x).normalize()
      .multiplyScalar((0.12 + Math.random()*0.14) * (Math.random() < .5 ? -1 : 1));
    const mid = from.clone().lerp(to, 0.5).add(new THREE.Vector3(0, 0.24 + Math.random()*0.16, 0)).add(side);
    const curve = new THREE.CatmullRomCurve3([from.clone(), mid, to.clone()]);
    const mat = filamentMat.clone();
    const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 84, 0.0052, 6, false), mat);
    scene.add(mesh);
    gsap.to(mat.uniforms.uProg, {value:1, duration:.75, ease:'power2.out'});
    gsap.to(mat.uniforms.uFade, {value:0, duration:.9, delay:.85, ease:'power1.in',
      onComplete(){ scene.remove(mesh); mesh.geometry.dispose(); mat.dispose(); }});
    // a spark riding the curve
    const spark = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 8),
      new THREE.MeshBasicMaterial({color:0xFFF0CC, toneMapped:false}));
    scene.add(spark);
    const o = {t:0};
    gsap.to(o, {t:1, duration:.8, ease:'power2.inOut', onUpdate(){
      const p = curve.getPointAt(Math.min(o.t, 1)); spark.position.copy(p);
      spark.scale.setScalar(1 - o.t*0.45);
    }, onComplete(){ scene.remove(spark); spark.geometry.dispose(); spark.material.dispose(); }});
  }

  /* ── bloom ── */
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth*0.5, innerHeight*0.5), 0.62, 0.6, 0.74);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  composer.setSize(innerWidth, innerHeight);

  /* ── state ── */
  let clockTime = 0, step = 0, done = false, armed = false, started = false;
  const ray = new THREE.Raycaster();
  const plane = new THREE.Plane(new THREE.Vector3(0,1,0), 0);
  const hitPoint = new THREE.Vector3();
  const pointer = new THREE.Vector2();

  function onTap(e){
    if (done) return;
    pointer.x = (e.clientX / innerWidth) * 2 - 1;
    pointer.y = -(e.clientY / innerHeight) * 2 + 1;
    ray.setFromCamera(pointer, camera);
    const ok = ray.ray.intersectPlane(plane, hitPoint);
    const from = ok ? hitPoint.clone() : new THREE.Vector3(0, 0, -1.5);
    if (from.z > 6 || Math.abs(from.x) > 12) from.set(0, 0, -1.5);

    if (!started){ started = true; }

    if (armed){ finale(); return; }

    rippleAt(from.x, from.z, 1);
    const bead = beads[step];
    filamentTo(from, beadPositions[step]);
    gsap.to(bead.scale, {x:1, y:1, z:1, duration:.6, ease:'back.out(2.2)'});
    gsap.to(bead.material, {opacity:1, duration:.5});
    gsap.to(beadColumns[step].material, {opacity:.30, duration:.7});
    gsap.to(bead.material.color, {r:1, g:1, b:1, duration:.25, yoyo:true, repeat:1});
    gsap.to(bloom, {strength:.62 + Math.min(step,9)*0.03, duration:.6, ease:'power2.out'});
    gsap.to(camera.position, {z: camBase.z - Math.min(step,9)*0.055, duration:1.4, ease:'power2.out'});

    const idx = step;
    setTimeout(() => pushLine(idx), 420);
    step++;

    if (step >= STEPS.length){
      armed = true;
      setTimeout(() => { if (!done) finale(); }, 2200);
    }
  }

  function finale(){
    if (done) return;
    done = true;
    heartTube.visible = true;
    gsap.to(heartTubeMat.uniforms.uProg, {value:1, duration:2.6, ease:'power1.inOut'});
    beads.forEach((b, i) => gsap.to(beadColumns[i].material, {opacity:.22, duration:.6, delay:i*0.06}));
    beads.forEach((b, i) => gsap.to(b.scale, {x:1.55, y:1.55, z:1.55, duration:.6, delay:i*0.06, yoyo:true, repeat:1, ease:'sine.inOut'}));
    gsap.to(bloom, {strength:1.05, duration:1.6, ease:'power2.out'});
    gsap.to(camera.position, {z: camBase.z - 0.9, duration:3.4, ease:'power2.inOut'});
    rippleAt(0, -1.35, 1.5);
    gsap.to(poemEl, {opacity:.07, duration:1.6, delay:.35, ease:'power2.inOut'});
    gsap.to(loveWord, {opacity:1, duration:1.6, delay:.9, ease:'power2.out'});
    gsap.fromTo(loveWord, {filter:'blur(6px)'}, {filter:'blur(0px)', duration:1.8, delay:.9});
    gsap.to(sigEl, {opacity:1, duration:1.2, delay:2.1});
  }

  /* ── loop ── */
  const clock = new THREE.Clock();
  let frames = 0, acc = 0, adapted = false;
  const loop = () => {
    const dt = Math.min(clock.getDelta(), .05);
    clockTime += dt;

    poolMat.uniforms.uTime.value = clockTime;
    poolMat.uniforms.uGlow.value = 0.35 + Math.min(step, 10)*0.06 + (done ? 0.5 : 0);

    const pp = moteGeo.attributes.position.array;
    for (let i=0;i<PCOUNT;i++){
      pp[i*3+1] += pSp[i]*dt*0.6;
      pp[i*3]   += Math.sin(clockTime*0.35 + pPh[i])*dt*0.05;
      if (pp[i*3+1] > 3.4){ pp[i*3+1] = 0; pp[i*3] = (Math.random()-0.5)*15; }
    }
    moteGeo.attributes.position.needsUpdate = true;
    moteMat.opacity = 0.42 + Math.sin(clockTime*0.7)*0.06;

    beads.forEach((b, i) => {
      if (b.material.opacity > 0){
        b.material.opacity = 0.72 + Math.sin(clockTime*2.2 + i*0.7)*0.28;
      }
    });

    // gentle idle drift
    if (!done){
      camera.position.x = Math.sin(clockTime*0.22)*0.05;
      camera.position.y = camBase.y + Math.sin(clockTime*0.31)*0.02;
      camera.lookAt(camLook);
    } else {
      camera.lookAt(camLook);
    }

    composer.render();

    // one-shot quality adaptation
    frames++; acc += dt;
    if (!adapted && frames === 90){
      if (acc/frames > 0.024){
        DPR = Math.max(1, DPR - 0.5);
        renderer.setPixelRatio(DPR);
        composer.setSize(innerWidth, innerHeight);
        bloom.setSize(innerWidth*0.5, innerHeight*0.5);
      }
      adapted = true;
    }
  };
  renderer.setAnimationLoop(loop);

  addEventListener('resize', () => {
    camera.aspect = innerWidth/innerHeight; camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight, false);
    composer.setSize(innerWidth, innerHeight);
    bloom.setSize(innerWidth*0.5, innerHeight*0.5);
    document.querySelectorAll('.sh').forEach(fitLine);
  }, {passive:true});

  document.addEventListener('visibilitychange', () => {
    renderer.setAnimationLoop(document.hidden ? null : loop);
  });

  /* first-touch affordance: the water breathes until she touches it */
  const idlePulse = () => {
    if (started || done) return;
    rippleAt(0, -1.35, 0.35);
    gsap.delayedCall(2.6, idlePulse);
  };
  gsap.delayedCall(1.4, idlePulse);

  stage.addEventListener('pointerdown', onTap);
  window.__tap = onTap;
  window.__state = () => ({step, done, armed});
}
