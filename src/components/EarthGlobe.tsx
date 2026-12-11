import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';

export interface GlobePin {
  id: string;
  name: string;
  lat: number;
  lng: number;
  aqi?: number;
}

interface EarthGlobeProps {
  pins?: GlobePin[];
  activeLocation?: { name: string; lat: number; lng: number };
  onSelectPin?: (pin: GlobePin) => void;
}

const TEX_BASE = 'https://raw.githubusercontent.com/mrdoob/three.js/master/examples/textures/planets';

function latLngToVector3(lat: number, lng: number, radius: number): THREE.Vector3 {
  const phi = (90 - lat) * (Math.PI / 180);
  const theta = (lng + 180) * (Math.PI / 180);
  const x = -radius * Math.sin(phi) * Math.cos(theta);
  const z = radius * Math.sin(phi) * Math.sin(theta);
  const y = radius * Math.cos(phi);
  return new THREE.Vector3(x, y, z);
}

function createInstantFallbackTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#091f36');
  grad.addColorStop(0.5, '#0b3459');
  grad.addColorStop(1, '#091f36');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createEmptyBlackTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 4;
  canvas.height = 4;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, 4, 4);
  return new THREE.CanvasTexture(canvas);
}

export const EarthGlobe: React.FC<EarthGlobeProps> = ({
  pins = [],
  activeLocation,
  onSelectPin,
}) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const [webglUnsupported, setWebglUnsupported] = useState(false);
  const [hoveredPin, setHoveredPin] = useState<GlobePin | null>(null);
  const [texturesLoaded, setTexturesLoaded] = useState(false);
  const onSelectPinRef = useRef(onSelectPin);
  onSelectPinRef.current = onSelectPin;

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglUnsupported(true);
      return;
    }

    const width = container.clientWidth || 560;
    const height = container.clientHeight || 560;
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 100);
    camera.position.set(0, 0.15, 4.15);

    // Sun direction in world space (illuminates India & Asia brightly on initial load)
    const sunDir = new THREE.Vector3(0.55, 0.32, 1.0).normalize();

    // Multi-spectral Starfield
    const starCount = 900;
    const starGeom = new THREE.BufferGeometry();
    const starPositions = new Float32Array(starCount * 3);
    const starColors = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const r = 16 + Math.random() * 20;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      starPositions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPositions[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
      starPositions[i * 3 + 2] = r * Math.cos(phi);

      const tint = Math.random();
      if (tint < 0.25) {
        // Cool blue star
        starColors[i * 3] = 0.72;
        starColors[i * 3 + 1] = 0.85;
        starColors[i * 3 + 2] = 1.0;
      } else if (tint < 0.4) {
        // Warm yellow-white star
        starColors[i * 3] = 1.0;
        starColors[i * 3 + 1] = 0.93;
        starColors[i * 3 + 2] = 0.8;
      } else {
        // Crisp white star
        starColors[i * 3] = 0.95;
        starColors[i * 3 + 1] = 0.97;
        starColors[i * 3 + 2] = 1.0;
      }
    }
    starGeom.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    starGeom.setAttribute('color', new THREE.BufferAttribute(starColors, 3));
    const starMat = new THREE.PointsMaterial({
      size: 0.055,
      vertexColors: true,
      transparent: true,
      opacity: 0.85,
    });
    const stars = new THREE.Points(starGeom, starMat);
    scene.add(stars);

    // Axial tilt group (23.4°)
    const earthTiltGroup = new THREE.Group();
    earthTiltGroup.rotation.z = THREE.MathUtils.degToRad(16);
    scene.add(earthTiltGroup);

    const earthSpinGroup = new THREE.Group();
    const targetLon = activeLocation?.lng ?? 78.96;
    earthSpinGroup.rotation.y = -THREE.MathUtils.degToRad(targetLon + 90);
    earthTiltGroup.add(earthSpinGroup);

    // Fallback instant textures while 2048px NASA textures stream in
    const fallbackDay = createInstantFallbackTexture();
    const fallbackBlack = createEmptyBlackTexture();

    const earthRadius = 1.32;
    const earthGeom = new THREE.SphereGeometry(earthRadius, 96, 96);

    const earthUniforms: {
      uDayMap: { value: THREE.Texture };
      uNightMap: { value: THREE.Texture };
      uSpecularMap: { value: THREE.Texture };
      uNormalMap: { value: THREE.Texture };
      uHasNormal: { value: number };
      uSunDir: { value: THREE.Vector3 };
    } = {
      uDayMap: { value: fallbackDay },
      uNightMap: { value: fallbackBlack },
      uSpecularMap: { value: fallbackBlack },
      uNormalMap: { value: fallbackBlack },
      uHasNormal: { value: 0.0 },
      uSunDir: { value: sunDir },
    };

    const earthMat = new THREE.ShaderMaterial({
      uniforms: earthUniforms,
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vNormalWorld;
        varying vec3 vPosWorld;
        void main() {
          vUv = uv;
          vec4 worldPos = modelMatrix * vec4(position, 1.0);
          vPosWorld = worldPos.xyz;
          vNormalWorld = normalize(mat3(modelMatrix) * normal);
          gl_Position = projectionMatrix * viewMatrix * worldPos;
        }
      `,
      fragmentShader: `
        uniform sampler2D uDayMap;
        uniform sampler2D uNightMap;
        uniform sampler2D uSpecularMap;
        uniform sampler2D uNormalMap;
        uniform float uHasNormal;
        uniform vec3 uSunDir;

        varying vec2 vUv;
        varying vec3 vNormalWorld;
        varying vec3 vPosWorld;

        void main() {
          vec3 N = normalize(vNormalWorld);

          // Perturb normal slightly from normal map for terrain relief
          if (uHasNormal > 0.5) {
            vec3 mapN = texture2D(uNormalMap, vUv).xyz * 2.0 - 1.0;
            vec3 up = abs(N.y) < 0.999 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
            vec3 T = normalize(cross(up, N));
            vec3 B = cross(N, T);
            N = normalize(N + T * mapN.x * 0.22 + B * mapN.y * 0.22);
          }

          vec3 V = normalize(cameraPosition - vPosWorld);
          vec3 L = normalize(uSunDir);

          float ndl = dot(N, L);
          float dayFactor = smoothstep(-0.14, 0.22, ndl);
          float twilight = exp(-pow((ndl + 0.02) * 5.5, 2.0));

          vec3 dayColor = texture2D(uDayMap, vUv).rgb;
          vec3 nightLights = texture2D(uNightMap, vUv).rgb;
          float specMask = texture2D(uSpecularMap, vUv).r;

          // Brighter ambient earthshine so continents/oceans stay visible + rich sun illumination
          float diffuse = max(ndl, 0.0);
          vec3 litDay = dayColor * (0.24 + diffuse * 1.25);

          // Ocean Sun Specular Glint
          vec3 H = normalize(L + V);
          float spec = pow(max(dot(N, H), 0.0), 36.0) * specMask * dayFactor;
          litDay += vec3(0.85, 0.94, 1.0) * spec * 0.55;

          // Warm golden-orange Rayleigh scattering along the day/night terminator
          litDay += vec3(0.95, 0.48, 0.20) * twilight * 0.14;

          // City lights on the night hemisphere
          float nightMask = 1.0 - smoothstep(-0.18, 0.08, ndl);
          vec3 litNight = nightLights * nightMask * 1.35;

          // Atmospheric limb Fresnel scattering (blue-cyan orbital horizon)
          float fresnel = pow(1.0 - max(dot(normalize(vNormalWorld), V), 0.0), 3.4);
          float sunLimb = smoothstep(-0.45, 0.6, ndl);
          vec3 limbGlow = vec3(0.26, 0.68, 1.0) * fresnel * (0.26 + 0.74 * sunLimb) * 0.85;

          vec3 finalColor = mix(dayColor * 0.20, litDay, dayFactor) + litNight + limbGlow;
          gl_FragColor = vec4(finalColor, 1.0);
        }
      `,
    });

    const earthMesh = new THREE.Mesh(earthGeom, earthMat);
    earthSpinGroup.add(earthMesh);

    // Real Cloud Layer Sphere
    const cloudsGeom = new THREE.SphereGeometry(earthRadius * 1.013, 64, 64);
    const cloudsMat = new THREE.MeshPhongMaterial({
      map: fallbackBlack,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
      blending: THREE.NormalBlending,
    });
    const cloudsMesh = new THREE.Mesh(cloudsGeom, cloudsMat);
    earthSpinGroup.add(cloudsMesh);

    // Directional Sunlight for Clouds
    const cloudSun = new THREE.DirectionalLight(0xffffff, 1.5);
    cloudSun.position.copy(sunDir).multiplyScalar(8);
    scene.add(cloudSun);
    const cloudAmbient = new THREE.AmbientLight(0x284058, 0.4);
    scene.add(cloudAmbient);

    // Outer Rayleigh Atmospheric Halo
    const atmosGeom = new THREE.SphereGeometry(earthRadius * 1.085, 64, 64);
    const atmosMat = new THREE.ShaderMaterial({
      transparent: true,
      side: THREE.BackSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      uniforms: {
        uSunDir: { value: sunDir },
      },
      vertexShader: `
        varying vec3 vNormalWorld;
        varying vec3 vPosWorld;
        void main() {
          vec4 worldPos = modelMatrix * vec4(position, 1.0);
          vPosWorld = worldPos.xyz;
          vNormalWorld = normalize(mat3(modelMatrix) * normal);
          gl_Position = projectionMatrix * viewMatrix * worldPos;
        }
      `,
      fragmentShader: `
        uniform vec3 uSunDir;
        varying vec3 vNormalWorld;
        varying vec3 vPosWorld;
        void main() {
          vec3 V = normalize(cameraPosition - vPosWorld);
          float viewDot = dot(normalize(vNormalWorld), V);
          float rim = pow(clamp(0.62 - viewDot, 0.0, 1.0), 3.4);
          float sunSide = smoothstep(-0.4, 0.7, dot(normalize(vNormalWorld), normalize(uSunDir)));
          vec3 atmosColor = mix(vec3(0.08, 0.28, 0.55), vec3(0.28, 0.72, 1.0), sunSide);
          gl_FragColor = vec4(atmosColor, rim * (0.28 + 0.72 * sunSide));
        }
      `,
    });
    const atmosMesh = new THREE.Mesh(atmosGeom, atmosMat);
    earthTiltGroup.add(atmosMesh);

    // Orbiting Sentinel-5P Satellite Ring + Satellite Node
    const orbitGroup = new THREE.Group();
    orbitGroup.rotation.x = THREE.MathUtils.degToRad(68);
    orbitGroup.rotation.y = THREE.MathUtils.degToRad(24);
    scene.add(orbitGroup);

    const orbitRingGeom = new THREE.RingGeometry(1.58, 1.588, 128);
    const orbitRingMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.25,
    });
    const orbitRing = new THREE.Mesh(orbitRingGeom, orbitRingMat);
    orbitGroup.add(orbitRing);

    const satGeom = new THREE.SphereGeometry(0.03, 16, 16);
    const satMat = new THREE.MeshBasicMaterial({ color: 0x7dd3fc });
    const satMesh = new THREE.Mesh(satGeom, satMat);
    satMesh.position.set(1.584, 0, 0);
    orbitGroup.add(satMesh);

    // City / Airshed Telemetry Pins on Globe
    const pinMeshes: Array<{ mesh: THREE.Mesh; pin: GlobePin }> = [];
    const pinGeom = new THREE.SphereGeometry(0.026, 16, 16);
    const ringGeom = new THREE.RingGeometry(0.036, 0.052, 24);

    pins.forEach((pin) => {
      const isSelected =
        activeLocation &&
        Math.abs(pin.lat - activeLocation.lat) < 0.8 &&
        Math.abs(pin.lng - activeLocation.lng) < 0.8;
      const pinColor = isSelected ? 0xfbbf24 : 0x38bdf8;
      const mat = new THREE.MeshBasicMaterial({ color: pinColor });
      const mesh = new THREE.Mesh(pinGeom, mat);
      const pos = latLngToVector3(pin.lat, pin.lng, earthRadius * 1.018);
      mesh.position.copy(pos);
      earthSpinGroup.add(mesh);

      const ringMat = new THREE.MeshBasicMaterial({
        color: pinColor,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.7,
      });
      const ring = new THREE.Mesh(ringGeom, ringMat);
      ring.position.copy(pos.clone().multiplyScalar(1.003));
      ring.lookAt(pos.clone().multiplyScalar(2));
      earthSpinGroup.add(ring);

      pinMeshes.push({ mesh, pin });
    });

    // Load 2048px NASA Blue Marble + Night Lights + Specular + Normal + Clouds
    const loader = new THREE.TextureLoader();
    loader.setCrossOrigin('anonymous');
    const loadedTextures: THREE.Texture[] = [];
    let isDisposed = false;

    const loadTex = (file: string, isSRGB: boolean, onLoad: (t: THREE.Texture) => void) => {
      loader.load(
        `${TEX_BASE}/${file}`,
        (tex) => {
          if (isDisposed) {
            tex.dispose();
            return;
          }
          if (isSRGB) tex.colorSpace = THREE.SRGBColorSpace;
          tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
          loadedTextures.push(tex);
          onLoad(tex);
        },
        undefined,
        () => {
          // Keep fallback if a texture fails
        }
      );
    };

    loadTex('earth_atmos_2048.jpg', true, (t) => {
      earthUniforms.uDayMap.value = t;
      setTexturesLoaded(true);
    });
    loadTex('earth_lights_2048.png', true, (t) => {
      earthUniforms.uNightMap.value = t;
    });
    loadTex('earth_specular_2048.jpg', false, (t) => {
      earthUniforms.uSpecularMap.value = t;
    });
    loadTex('earth_normal_2048.jpg', false, (t) => {
      earthUniforms.uNormalMap.value = t;
      earthUniforms.uHasNormal.value = 1.0;
    });
    loadTex('earth_clouds_1024.png', true, (t) => {
      cloudsMat.map = t;
      cloudsMat.opacity = 0.42;
      cloudsMat.needsUpdate = true;
    });

    // Pointer drag with smooth inertial momentum + pin click
    let isDragging = false;
    let dragDistance = 0;
    let prevX = 0;
    let prevY = 0;
    let velX = 0;
    let velY = 0;
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();

    const domEl = renderer.domElement;
    domEl.style.cursor = 'grab';

    const onPointerDown = (e: PointerEvent) => {
      isDragging = true;
      dragDistance = 0;
      prevX = e.clientX;
      prevY = e.clientY;
      velX = 0;
      velY = 0;
      domEl.style.cursor = 'grabbing';
    };

    const onPointerMove = (e: PointerEvent) => {
      const rect = domEl.getBoundingClientRect();
      pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      if (isDragging) {
        const dx = e.clientX - prevX;
        const dy = e.clientY - prevY;
        dragDistance += Math.abs(dx) + Math.abs(dy);
        velX = dx * 0.0055;
        velY = dy * 0.004;
        earthSpinGroup.rotation.y += velX;
        earthTiltGroup.rotation.x = THREE.MathUtils.clamp(
          earthTiltGroup.rotation.x + velY,
          -0.65,
          0.65
        );
        prevX = e.clientX;
        prevY = e.clientY;
        return;
      }

      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(pinMeshes.map((p) => p.mesh));
      if (hits.length > 0) {
        const found = pinMeshes.find((p) => p.mesh === hits[0].object);
        setHoveredPin(found ? found.pin : null);
        domEl.style.cursor = 'pointer';
      } else {
        setHoveredPin(null);
        domEl.style.cursor = 'grab';
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      if (isDragging && dragDistance < 6) {
        const rect = domEl.getBoundingClientRect();
        pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(pointerNdc, camera);
        const hits = raycaster.intersectObjects(pinMeshes.map((p) => p.mesh));
        if (hits.length > 0) {
          const found = pinMeshes.find((p) => p.mesh === hits[0].object);
          if (found && onSelectPinRef.current) {
            onSelectPinRef.current(found.pin);
          }
        }
      }
      isDragging = false;
      domEl.style.cursor = 'grab';
    };

    domEl.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || 560;
      const h = container.clientHeight || 560;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(container);

    const prefersReducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    let animId = 0;
    let satAngle = 0;

    const animate = () => {
      animId = requestAnimationFrame(animate);
      if (!isDragging) {
        if (Math.abs(velX) > 0.0001 || Math.abs(velY) > 0.0001) {
          earthSpinGroup.rotation.y += velX;
          earthTiltGroup.rotation.x = THREE.MathUtils.clamp(
            earthTiltGroup.rotation.x + velY,
            -0.65,
            0.65
          );
          velX *= 0.94;
          velY *= 0.94;
        } else if (!prefersReducedMotion) {
          earthSpinGroup.rotation.y += 0.0018;
        }
      }
      if (!prefersReducedMotion) {
        cloudsMesh.rotation.y += 0.00045;
        stars.rotation.y -= 0.00018;
        satAngle += 0.011;
        satMesh.position.set(Math.cos(satAngle) * 1.584, Math.sin(satAngle) * 1.584, 0);
      }
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      isDisposed = true;
      cancelAnimationFrame(animId);
      resizeObserver.disconnect();
      domEl.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);

      fallbackDay.dispose();
      fallbackBlack.dispose();
      loadedTextures.forEach((t) => t.dispose());
      earthGeom.dispose();
      earthMat.dispose();
      cloudsGeom.dispose();
      cloudsMat.dispose();
      atmosGeom.dispose();
      atmosMat.dispose();
      orbitRingGeom.dispose();
      orbitRingMat.dispose();
      satGeom.dispose();
      satMat.dispose();
      pinGeom.dispose();
      ringGeom.dispose();
      pinMeshes.forEach((p) => (p.mesh.material as THREE.Material).dispose());
      starGeom.dispose();
      starMat.dispose();
      renderer.dispose();
      if (domEl.parentNode === container) {
        container.removeChild(domEl);
      }
    };
  }, [pins, activeLocation]);

  if (webglUnsupported) {
    return (
      <div className="w-full h-[380px] sm:h-[460px] rounded-3xl bg-[#0e1712] border border-[#24372c] flex items-center justify-center text-center p-6">
        <p className="text-sm text-graphite-300">
          3D Earth Globe requires WebGL support in your browser.
        </p>
      </div>
    );
  }

  return (
    <div className="relative w-full h-[380px] sm:h-[480px] lg:h-[560px] select-none">
      <div ref={mountRef} className="w-full h-full" aria-label="Interactive photorealistic 3D Earth globe" />

      {!texturesLoaded && (
        <div className="pointer-events-none absolute top-4 right-4 px-3 py-1 rounded-full bg-[#0e1612]/80 border border-[#26372d] text-[11px] font-mono text-emerald-300">
          Streaming NASA 2K Earth Imagery...
        </div>
      )}

      {hoveredPin && (
        <div className="pointer-events-none absolute top-4 left-1/2 -translate-x-1/2 px-3.5 py-1.5 rounded-full bg-slate-950/90 border border-sky-500/50 text-white text-xs font-mono shadow-elevation">
          {hoveredPin.name}
        </div>
      )}
    </div>
  );
};
